import { DEFAULT_SETTINGS, LIMITS, SettingsSchema, type Settings } from "@dtg/protocol";
import { prepareText, uniqueName } from "../../lib/text/sanitize.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { token } from "../../shared/rng.js";
import type { PlayerState, RoomState } from "../../shared/types.js";
import { connsOf, findPlayer, isHost, phaseMessage, playingPlayers, roomUpdate, setPhase, snapshot } from "../../shared/view.js";

/** How long a disconnected host keeps the role before it passes on. */
export const HOST_GRACE_MS = 12_000;

/** Joining, reconnecting, settings, kicking, leaving and host hand-off. */
export const lobby: Feature = {
  name: "lobby",
  messages: {
    join(ctx, from, msg) {
      const s = ctx.state;
      if (from.player || from.isDisplay) return ctx.error(from.conn, "notAllowed", "Already joined");

      if (msg.role === "display") {
        s.conns[from.conn] = null;
        ctx.send(from.conn, { type: "welcome", you: null, token: null, room: snapshot(s), serverNow: ctx.now });
        ctx.send(from.conn, phaseMessage(s, null));
        return;
      }

      if (msg.token) {
        if (s.banned.includes(msg.token)) return ctx.close(from.conn, "kicked", "You were removed from this room");
        const existing = s.players.find((p) => p.token === msg.token);
        if (existing && existing.status !== "left") {
          for (const c of connsOf(s, existing.id)) {
            delete s.conns[c];
            ctx.close(c, "notAllowed", "Opened on another tab or device");
          }
          s.conns[from.conn] = existing.id;
          const wasConnected = existing.connected;
          existing.connected = true;
          existing.missed = 0;
          ctx.send(from.conn, { type: "welcome", you: existing.id, token: existing.token, room: snapshot(s), serverNow: ctx.now });
          ctx.send(from.conn, phaseMessage(s, existing.id));
          if (!wasConnected) ctx.emit({ type: "playerConnected", player: existing.id });
          ctx.emit({ type: "playerResumed", player: existing.id, conn: from.conn });
          return;
        }
        // Unknown token (room was reset, or the player left): fall through and join fresh.
      }

      if (!msg.name) return ctx.error(from.conn, "badMessage", "A name is required");
      const present = s.players.filter((p) => p.status !== "left");
      if (present.length >= LIMITS.maxPlayers) return ctx.close(from.conn, "roomFull", "This room is full");
      const name = uniqueName(prepareText(msg.name, LIMITS.nameMax, s.settings.familyMode) || "Player", present.map((p) => p.name));
      const midGame = s.phase !== "lobby";
      const player: PlayerState = {
        id: ctx.nextId("p"),
        token: token(ctx.rng, 32),
        name,
        avatar: msg.avatar ?? { kind: "none" },
        order: s.seq,
        connected: true,
        status: midGame ? "waiting" : "playing",
        missed: 0,
        lastCommentAt: 0,
        lastReactionAt: 0,
      };
      s.players.push(player);
      s.conns[from.conn] = player.id;
      const host = findPlayer(s, s.hostId);
      if (!host || host.status === "left" || host.bot) s.hostId = player.id;
      ctx.send(from.conn, { type: "welcome", you: player.id, token: player.token, room: snapshot(s), serverNow: ctx.now });
      ctx.send(from.conn, phaseMessage(s, player.id));
      ctx.broadcast(roomUpdate(s));
      ctx.emit({ type: "playerJoined", player: player.id, midGame });
    },

    updateSettings(ctx, from, msg) {
      const s = ctx.state;
      if (!isHost(s, from.player)) return ctx.error(from.conn, "notHost", "Only the host can change settings");
      if (s.phase !== "lobby") return ctx.error(from.conn, "wrongPhase", "Settings can only change in the lobby");
      const merged = SettingsSchema.safeParse({ ...s.settings, ...stripUndefined(msg.settings) });
      if (!merged.success) return ctx.error(from.conn, "badMessage", "Invalid settings");
      s.settings = merged.data;
      ctx.broadcast(roomUpdate(s));
    },

    startGame(ctx, from) {
      const s = ctx.state;
      if (!isHost(s, from.player)) return ctx.error(from.conn, "notHost", "Only the host can start");
      if (s.phase !== "lobby") return ctx.error(from.conn, "wrongPhase", "The game has already started");
      if (playingPlayers(s).length < LIMITS.minPlayers) return ctx.error(from.conn, "tooFewPlayers", `At least ${LIMITS.minPlayers} players are needed`);
      ctx.emit({ type: "gameStarting" });
    },

    kick(ctx, from, msg) {
      const s = ctx.state;
      if (!isHost(s, from.player)) return ctx.error(from.conn, "notHost", "Only the host can remove players");
      const target = findPlayer(s, msg.player);
      if (!target || target.id === from.player?.id || target.status === "left") return ctx.error(from.conn, "notAllowed", "Cannot remove that player");
      s.banned.push(target.token);
      for (const c of connsOf(s, target.id)) {
        delete s.conns[c];
        ctx.close(c, "kicked", "The host removed you from the room");
      }
      ctx.emit({ type: "playerRemoved", player: target.id, reason: "kicked" });
    },

    leave(ctx, from) {
      if (!from.player) return;
      const id = from.player.id;
      for (const c of connsOf(ctx.state, id)) delete ctx.state.conns[c];
      ctx.emit({ type: "playerRemoved", player: id, reason: "left" });
    },

    addBot(ctx, from) {
      const s = ctx.state;
      if (!isHost(s, from.player)) return ctx.error(from.conn, "notHost", "Only the host can add bots");
      if (s.phase !== "lobby") return ctx.error(from.conn, "wrongPhase", "Bots can only join in the lobby");
      const present = s.players.filter((p) => p.status !== "left");
      if (present.length >= LIMITS.maxPlayers) return ctx.error(from.conn, "roomFull", "This room is full");
      const taken = present.map((p) => p.name);
      const free = BOT_NAMES.filter((n) => !taken.includes(n));
      const name = uniqueName(free[ctx.rng.int(free.length)] ?? "Bot", taken);
      s.players.push({
        id: ctx.nextId("p"),
        token: token(ctx.rng, 32),
        name,
        avatar: { kind: "none" },
        order: s.seq,
        connected: true,
        status: "playing",
        missed: 0,
        lastCommentAt: 0,
        lastReactionAt: 0,
        bot: true,
      });
      ctx.broadcast(roomUpdate(s));
    },

    removeBots(ctx, from) {
      const s = ctx.state;
      if (!isHost(s, from.player)) return ctx.error(from.conn, "notHost", "Only the host can remove bots");
      if (s.phase !== "lobby") return ctx.error(from.conn, "wrongPhase", "Bots can only leave in the lobby");
      s.players = s.players.filter((p) => !p.bot);
      ctx.broadcast(roomUpdate(s));
    },

    playAgain(ctx, from) {
      if (!isHost(ctx.state, from.player)) return ctx.error(from.conn, "notHost", "Only the host can start a new game");
      if (ctx.state.phase !== "results") return ctx.error(from.conn, "wrongPhase", "The game is not over yet");
      ctx.emit({ type: "backToLobby" });
    },
  },

  events: {
    playerConnected(ctx) {
      ctx.broadcast(roomUpdate(ctx.state));
      const host = findPlayer(ctx.state, ctx.state.hostId);
      if (host?.connected) ctx.state.hostHandoffAt = null;
    },

    playerDisconnected(ctx, e) {
      const s = ctx.state;
      const p = findPlayer(s, e.player);
      if (p) p.connected = false;
      if (s.hostId === e.player) s.hostHandoffAt = ctx.now + HOST_GRACE_MS;
      ctx.broadcast(roomUpdate(s));
    },

    hostTimeout(ctx) {
      const s = ctx.state;
      const host = findPlayer(s, s.hostId);
      if (host?.connected) return;
      passHost(ctx);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const p = findPlayer(s, e.player);
      if (!p) return;
      p.connected = false;
      if (s.phase === "lobby") s.players = s.players.filter((x) => x.id !== e.player);
      else p.status = "left";
      if (s.hostId === e.player) passHost(ctx);
      ctx.broadcast(roomUpdate(s));
    },

    backToLobby(ctx) {
      const s = ctx.state;
      s.players = s.players.filter((p) => p.status !== "left");
      for (const p of s.players) {
        p.status = "playing";
        p.missed = 0;
        // Selfies are for one game only.
        if (p.avatar.kind === "selfie") p.avatar = { kind: "none" };
      }
      s.game = null;
      setPhase(ctx, "lobby", null);
      ctx.broadcast(roomUpdate(s));
    },
  },
};

/** Testing bots' names (each gets a different one while there are enough). */
export const BOT_NAMES = ["Robo Rita", "Bot Benny", "Pixel Pat", "Doodle Dan", "Sketchy Sam", "Crayon Cleo", "Scribble Sue", "Inky Ivan", "Glitch Gus", "Beep Bea"];

/**
 * Gives the host role to the longest-present connected person (or anyone left). Bots are never host:
 * when only bots remain, a host who is merely offline keeps the role so they get it back on return.
 */
function passHost(ctx: Ctx): void {
  const s: RoomState = ctx.state;
  const candidates = s.players.filter((p) => p.status !== "left" && !p.bot && p.id !== s.hostId).sort((a, b) => a.order - b.order);
  const next = candidates.find((p) => p.connected) ?? candidates[0] ?? null;
  const current = findPlayer(s, s.hostId);
  s.hostId = next?.id ?? (current && current.status !== "left" && !current.bot ? current.id : null);
  s.hostHandoffAt = null;
  ctx.broadcast(roomUpdate(s));
}

function stripUndefined(o: Partial<Settings>): Partial<Settings> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<Settings>;
}

export function initialRoomState(seed: number, settings: Settings = DEFAULT_SETTINGS): RoomState {
  return {
    sv: 1,
    rng: seed >>> 0,
    seq: 0,
    phase: "lobby",
    players: [],
    hostId: null,
    settings,
    conns: {},
    deadline: null,
    closeAt: null,
    hostHandoffAt: null,
    game: null,
    banned: [],
  };
}
