import { type ClientMessageBody, PROTOCOL_VERSION, REVEAL_MIN_SHOW_MS, type ServerMessage, type ServerMessageType } from "@dtg/protocol";
import { Room, type RoomOutput } from "../room/room.js";

/** A hand-driven room for unit tests: named connections, a controllable clock and an inbox per connection. */
export class Harness {
  room: Room;
  now = 1_700_000_000_000;
  inbox = new Map<string, ServerMessage[]>();
  closed = new Set<string>();
  ids = new Map<string, string>();
  tokens = new Map<string, string>();

  constructor(seed = 1) {
    this.room = Room.create({ seed });
  }

  get state() {
    return this.room.state;
  }

  private take(outs: RoomOutput[]): void {
    for (const o of outs) {
      if (o.type === "close") {
        this.closed.add(o.conn);
        continue;
      }
      const list = this.inbox.get(o.conn) ?? [];
      list.push(o.message);
      this.inbox.set(o.conn, list);
      if (o.message.type === "welcome" && o.message.you) {
        this.ids.set(o.conn, o.message.you);
        if (o.message.token) this.tokens.set(o.conn, o.message.token);
      }
    }
  }

  send(conn: string, body: ClientMessageBody): void {
    this.take(this.room.handle({ type: "message", conn, data: JSON.stringify({ v: PROTOCOL_VERSION, ...body }) }, this.now));
  }

  raw(conn: string, data: string): void {
    this.take(this.room.handle({ type: "message", conn, data }, this.now));
  }

  close(conn: string): void {
    this.take(this.room.handle({ type: "close", conn }, this.now));
  }

  join(conn: string, name = conn): string {
    this.send(conn, { type: "join", role: "player", name, avatar: { kind: "none" } });
    return this.ids.get(conn)!;
  }

  /** Goes on with the picked game as `conn` and, if it can be played, starts it with the settings as they stand. */
  start(conn: string): void {
    this.send(conn, { type: "startGame" });
    if (this.state.phase === "setup") this.send(conn, { type: "beginGame" });
  }

  /** Advances the clock and fires the alarm if due. */
  tick(ms: number): void {
    this.now += ms;
    const a = this.room.nextAlarm();
    if (a !== null && this.now >= a) this.take(this.room.handle({ type: "alarm" }, this.now));
  }

  /** Moves the reveal on as `conn`, after the minimum time each step must show (as a real host would wait; the lead before a story starts included). */
  advance(conn: string): void {
    this.tick(REVEAL_MIN_SHOW_MS + 1600);
    this.send(conn, { type: "advanceReveal" });
  }

  /** Runs the clock forward until the next alarm fires. */
  runToAlarm(): void {
    const a = this.room.nextAlarm();
    if (a === null) throw new Error("no alarm pending");
    this.now = Math.max(this.now, a);
    this.take(this.room.handle({ type: "alarm" }, this.now));
  }

  messages<T extends ServerMessageType>(conn: string, type: T): Extract<ServerMessage, { type: T }>[] {
    return (this.inbox.get(conn) ?? []).filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  }

  last<T extends ServerMessageType>(conn: string, type: T): Extract<ServerMessage, { type: T }> | undefined {
    return this.messages(conn, type).at(-1);
  }

  clear(): void {
    this.inbox.clear();
  }
}
