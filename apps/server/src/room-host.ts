import { Room, type RoomInput, type RoomOutput } from "@dtg/core";
import { type ErrorCode, PROTOCOL_VERSION, closeCodeFor } from "@dtg/protocol";
import { RateLimiter } from "./rate-limit.js";
import type { StateStore } from "./store.js";

/** An empty room (nobody connected) is deleted after this long, so players can still come back from a locked phone. */
export const EMPTY_ROOM_TTL_MS = 30 * 60 * 1000;

/** The sockets of one room. The Durable Object backs this with its hibernatable WebSockets. */
export interface Sockets {
  send(conn: string, data: string): void;
  close(conn: string, code: number, reason: string): void;
  /** Connection ids of the sockets that are open right now. */
  live(): string[];
}

/** Which path a socket came in on: a big screen's (behind Cloudflare Access) or a player's (open to all). */
export type SocketKind = "player" | "screen";

/** The single alarm a Durable Object has. */
export interface AlarmClock {
  set(at: number): void;
  clear(): void;
}

export interface HostDeps {
  store: StateStore;
  sockets: Sockets;
  alarm: AlarmClock;
  now: () => number;
  /** A fresh 32-bit seed for a new room's random numbers. */
  seed: () => number;
}

/**
 * Everything the room's Durable Object does apart from the Cloudflare API calls themselves:
 * feeds inputs to `Room`, carries out its outputs, saves the state, and keeps the one alarm
 * pointed at the next deadline. It talks to its surroundings only through `HostDeps`, so tests
 * can run it with fakes.
 */
export class RoomHost {
  private room: Room | null = null;
  private idleSince: number | null = null;
  private readonly limiter: RateLimiter;

  constructor(private readonly deps: HostDeps) {
    // A burst of 40 messages, then 20 per second, per connection.
    this.limiter = new RateLimiter({ capacity: 40, refillPerSec: 20 }, deps.now);
  }

  exists(): boolean {
    return this.room !== null;
  }

  /** Creates the room. False if it already exists (the Worker then tries another code). */
  init(): boolean {
    if (this.room) return false;
    this.room = Room.create({ seed: this.deps.seed() });
    this.idleSince = this.deps.now();
    this.persist();
    this.reschedule();
    return true;
  }

  /**
   * Rebuilds the room from storage after the Durable Object wakes up. Connections the room still
   * lists but whose sockets are gone are closed in the room's books, so those players show as
   * disconnected and can rejoin with their token.
   */
  load(): void {
    const saved = this.deps.store.load();
    if (!saved) return;
    this.room = Room.restore(saved.state);
    this.idleSince = saved.idleSince;
    const live = new Set(this.deps.sockets.live());
    for (const conn of Object.keys(this.room.state.conns)) {
      if (!live.has(conn)) this.run({ type: "close", conn }, false);
    }
    this.persist();
    this.reschedule();
  }

  message(conn: string, data: string | ArrayBuffer, socket: SocketKind = "player"): void {
    if (!this.room) return;
    if (typeof data !== "string") {
      this.deps.sockets.send(conn, errorJson("badMessage", "Text messages only"));
      return;
    }
    // A big screen hosts, so it may only join on the host-only socket; that socket is for big screens alone.
    if (!joinFitsSocket(data, socket)) {
      this.deps.sockets.close(conn, closeCodeFor("notAllowed"), socket === "player" ? "Big screens join from the host page" : "Players join from their own page");
      return;
    }
    if (!this.limiter.take(conn)) {
      this.deps.sockets.send(conn, errorJson("rateLimited", "Slow down"));
      return;
    }
    // Clock-sync pings are the most frequent message and never change the room: skip saving for them.
    const readOnly = data.length < 200 && data.includes('"type":"timeSync"');
    this.run({ type: "message", conn, data }, !readOnly);
  }

  close(conn: string): void {
    this.limiter.forget(conn);
    if (this.room) this.run({ type: "close", conn }, true);
  }

  alarm(): void {
    const room = this.room;
    if (!room) return;
    this.run({ type: "alarm" }, true);
    const idleFor = this.idleSince === null ? 0 : this.deps.now() - this.idleSince;
    if (room.isEmpty() && room.nextAlarm() === null && idleFor >= EMPTY_ROOM_TTL_MS) this.expire();
  }

  private run(input: RoomInput, save: boolean): void {
    const room = this.room;
    if (!room) return;
    const now = this.deps.now();
    for (const out of room.handle(input, now)) this.apply(out);
    if (room.isEmpty()) this.idleSince ??= now;
    else this.idleSince = null;
    if (save) {
      this.persist();
      this.reschedule();
    }
  }

  private apply(out: RoomOutput): void {
    if (out.type === "send") this.deps.sockets.send(out.conn, JSON.stringify(out.message));
    else this.deps.sockets.close(out.conn, closeCodeFor(out.code), out.reason);
  }

  private persist(): void {
    if (this.room) this.deps.store.save(this.room.state, this.idleSince);
  }

  /** One alarm: the room's next deadline, or (only when it has none) the end of the empty-room timeout. */
  private reschedule(): void {
    const room = this.room;
    if (!room) return;
    const next = room.nextAlarm();
    const at = next ?? (this.idleSince !== null ? this.idleSince + EMPTY_ROOM_TTL_MS : null);
    if (at === null) this.deps.alarm.clear();
    else this.deps.alarm.set(at);
  }

  private expire(): void {
    this.deps.store.clear();
    this.deps.alarm.clear();
    this.room = null;
    this.idleSince = null;
  }
}

/** False for a `join` whose role does not match the socket it came on. Anything else is left to the room. */
function joinFitsSocket(data: string, socket: SocketKind): boolean {
  if (!data.includes('"join"')) return true;
  let msg: unknown;
  try {
    msg = JSON.parse(data);
  } catch {
    return true;
  }
  if (typeof msg !== "object" || msg === null || (msg as { type?: unknown }).type !== "join") return true;
  return ((msg as { role?: unknown }).role === "display") === (socket === "screen");
}

function errorJson(code: ErrorCode, message: string): string {
  return JSON.stringify({ v: PROTOCOL_VERSION, type: "error", code, message });
}
