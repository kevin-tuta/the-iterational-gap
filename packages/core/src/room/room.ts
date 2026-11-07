import {
  type ClientMessage,
  type ErrorCode,
  type PlayerId,
  type ServerMessage,
  type ServerMessageBody,
  type Settings,
  PROTOCOL_VERSION,
  TOWNS,
  freeColour,
  parseClientMessage,
} from "@dtg/protocol";
import { bluff } from "../features/bluff/bluff.js";
import { codes } from "../features/codes/codes.js";
import { comments } from "../features/comments/comments.js";
import { imposter } from "../features/imposter/imposter.js";
import { lateJoin } from "../features/late-join/late-join.js";
import { map } from "../features/map/map.js";
import { mind } from "../features/mind/mind.js";
import { timeline } from "../features/timeline/timeline.js";
import { dial } from "../features/dial/dial.js";
import { shade } from "../features/shade/shade.js";
import { harvest } from "../features/harvest/harvest.js";
import { towns } from "../features/towns/towns.js";
import { patch } from "../features/patch/patch.js";
import { probe } from "../features/probe/probe.js";
import { initialRoomState, lobby } from "../features/lobby/lobby.js";
import { reveal } from "../features/reveal/reveal.js";
import { rounds } from "../features/rounds/rounds.js";
import { scoring } from "../features/scoring/scoring.js";
import { things } from "../features/things/things.js";
import { tiles } from "../features/tiles/tiles.js";
import { voting } from "../features/voting/voting.js";
import type { Ctx, EventHandlers, Feature, MessageHandlers, RoomEvent, Sender } from "../shared/context.js";
import { createRng } from "../shared/rng.js";
import type { RoomState } from "../shared/types.js";
import { connsOf, findPlayer } from "../shared/view.js";
import { BOT_CONN, botMessage, nextBotAt, planBots, takeDueBot } from "./bots.js";

/**
 * Feature order matters only for events several features handle: late-join must add joiners
 * before rounds opens the round.
 */
export const FEATURES: readonly Feature[] = [lobby, lateJoin, rounds, reveal, voting, scoring, comments, tiles, imposter, probe, bluff, things, patch, map, mind, codes, timeline, dial, shade, harvest, towns];

/** What an adapter feeds the room. Connection ids are opaque strings chosen by the adapter. */
export type RoomInput =
  | { type: "message"; conn: string; data: string | unknown }
  | { type: "close"; conn: string }
  | { type: "alarm" };

/** What the room asks the adapter to do. */
export type RoomOutput =
  | { type: "send"; conn: string; message: ServerMessage }
  | { type: "close"; conn: string; code: ErrorCode; reason: string };

/**
 * The room: a state machine owned by core. Pure logic, no I/O and no platform APIs — an adapter
 * (Cloudflare Durable Object, Node server, or a test) delivers inputs with the current time and
 * carries out the outputs. The adapter persists `state` and schedules one alarm at `nextAlarm()`.
 */
export class Room {
  private constructor(public state: RoomState) {}

  static create(opts: { seed: number; settings?: Settings }): Room {
    return new Room(initialRoomState(opts.seed, opts.settings));
  }

  static restore(state: RoomState): Room {
    const copy = JSON.parse(JSON.stringify(state)) as RoomState;
    // Tile art that has been retired: rooms saved with it get the first theme.
    for (const st of [copy.settings, copy.hostSettings])
      if (st && !(TOWNS.themes as readonly string[]).includes(st.townsTheme)) st.townsTheme = TOWNS.themes[0];
    // Rooms saved before players had colours: everyone still here gets one, in the order they joined.
    const taken = new Set(copy.players.filter((p) => p.status !== "left" && p.colour !== undefined).map((p) => p.colour!));
    for (const p of copy.players)
      if (p.status !== "left" && p.colour === undefined) {
        p.colour = freeColour(taken);
        taken.add(p.colour);
      }
    return new Room(copy);
  }

  /** Earliest time the adapter should call `handle({type: "alarm"})`, or null. */
  nextAlarm(): number | null {
    const times = [this.state.closeAt, this.state.hostHandoffAt, this.state.tickAt ?? null, nextBotAt(this.state)].filter((t): t is number => t !== null);
    return times.length ? Math.min(...times) : null;
  }

  /** True when nobody is connected and the room can be deleted after a while. */
  isEmpty(): boolean {
    return Object.keys(this.state.conns).length === 0;
  }

  handle(input: RoomInput, now: number): RoomOutput[] {
    const out: RoomOutput[] = [];
    const queue: RoomEvent[] = [];
    const rng = createRng(this.state.rng);
    const state = this.state;
    const send = (conn: string, m: ServerMessageBody) => out.push({ type: "send", conn, message: { v: PROTOCOL_VERSION, ...m } as ServerMessage });
    const ctx: Ctx = {
      state,
      now,
      rng,
      emit: (e) => queue.push(e),
      send,
      toPlayer: (player: PlayerId, m) => connsOf(state, player).forEach((c) => send(c, m)),
      broadcast: (m) => Object.keys(state.conns).forEach((c) => send(c, m)),
      error: (conn, code, message) => send(conn, { type: "error", code, message }),
      close: (conn, code, reason) => {
        send(conn, { type: "error", code, message: reason });
        out.push({ type: "close", conn, code, reason });
      },
      nextId: (prefix) => `${prefix}${(++state.seq).toString(36)}`,
    };

    switch (input.type) {
      case "message": {
        const parsed = parseClientMessage(input.data);
        if (!parsed.ok) {
          ctx.error(input.conn, parsed.code, parsed.message);
          break;
        }
        this.dispatch(ctx, input.conn, parsed.value, now);
        break;
      }
      case "close": {
        const player = state.conns[input.conn];
        delete state.conns[input.conn];
        const screen = state.screenConns?.[input.conn];
        if (screen !== undefined) {
          delete state.screenConns![input.conn];
          queue.push({ type: "screenDisconnected", screen });
        }
        if (player && connsOf(state, player).length === 0 && findPlayer(state, player)?.connected) {
          queue.push({ type: "playerDisconnected", player });
        }
        break;
      }
      case "alarm": {
        if (state.closeAt !== null && now >= state.closeAt) {
          state.closeAt = null;
          queue.push({ type: "deadline" });
        }
        if (state.tickAt != null && now >= state.tickAt) {
          state.tickAt = null;
          queue.push({ type: "tick" });
        }
        if (state.hostHandoffAt !== null && now >= state.hostHandoffAt) {
          state.hostHandoffAt = null;
          queue.push({ type: "hostTimeout" });
        }
        break;
      }
    }

    // Drain events in order; handlers may emit more.
    let handled = 0;
    const drain = (): void => {
      while (queue.length) {
        if (++handled > 10_000) throw new Error("event loop runaway");
        const e = queue.shift()!;
        for (const f of FEATURES) {
          const h = (f.events as EventHandlers | undefined)?.[e.type] as ((c: Ctx, ev: RoomEvent) => void) | undefined;
          h?.(ctx, e);
        }
      }
    };
    drain();

    // Testing bots act on the alarm, one at a time, each through the same handlers as a person.
    if (input.type === "alarm") {
      for (let bot = takeDueBot(state, now); bot; bot = takeDueBot(state, now)) {
        const msg = botMessage(state, bot, rng);
        if (!msg) continue;
        this.dispatchAs(ctx, { conn: BOT_CONN + bot.id, player: bot, isDisplay: false, screen: null }, { v: PROTOCOL_VERSION, ...msg } as ClientMessage);
        drain();
      }
    }
    planBots(state, now, rng);
    state.rng = rng.state();
    return out.filter((o) => !o.conn.startsWith(BOT_CONN));
  }

  private dispatch(ctx: Ctx, conn: string, msg: ClientMessage, now: number): void {
    if (msg.type === "timeSync") {
      ctx.send(conn, { type: "timeSync", clientSent: msg.clientSent, serverNow: now });
      return;
    }
    const known = conn in ctx.state.conns;
    if (!known && msg.type !== "join") {
      ctx.error(conn, "notAllowed", "Join the room first");
      return;
    }
    const playerId = ctx.state.conns[conn] ?? null;
    const screenId = ctx.state.screenConns?.[conn];
    const screen = (screenId && (ctx.state.screens ?? []).find((x) => x.id === screenId)) || null;
    const sender: Sender = { conn, player: findPlayer(ctx.state, playerId) ?? null, isDisplay: known && playerId === null, screen };
    this.dispatchAs(ctx, sender, msg);
  }

  private dispatchAs(ctx: Ctx, sender: Sender, msg: ClientMessage): void {
    for (const f of FEATURES) {
      const h = (f.messages as MessageHandlers | undefined)?.[msg.type] as ((c: Ctx, s: Sender, m: ClientMessage) => void) | undefined;
      if (h) {
        h(ctx, sender, msg);
        return;
      }
    }
  }
}
