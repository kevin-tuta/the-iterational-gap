import { type ClientMessageBody, PROTOCOL_VERSION, type ServerMessage, closeCodeFor } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { memoryRows } from "./memory-rows.js";
import { EMPTY_ROOM_TTL_MS, RoomHost, type SocketKind } from "./room-host.js";
import { ChunkedStore } from "./store.js";

/** A host wired to fakes: a controllable clock, in-memory rows, and recorded sockets. */
class Rig {
  now = 1_700_000_000_000;
  rows: ReturnType<typeof memoryRows>;
  open = new Set<string>();
  inbox = new Map<string, ServerMessage[]>();
  closed: { conn: string; code: number; reason: string }[] = [];
  alarmAt: number | null = null;
  host: RoomHost;

  constructor(rows = memoryRows()) {
    this.rows = rows;
    this.host = new RoomHost({
      store: new ChunkedStore(this.rows),
      sockets: {
        send: (conn, data) => {
          const list = this.inbox.get(conn) ?? [];
          list.push(JSON.parse(data) as ServerMessage);
          this.inbox.set(conn, list);
        },
        close: (conn, code, reason) => this.closed.push({ conn, code, reason }),
        live: () => [...this.open],
      },
      alarm: {
        set: (at) => (this.alarmAt = at),
        clear: () => (this.alarmAt = null),
      },
      now: () => this.now,
      seed: () => 7,
    });
  }

  connect(conn: string): void {
    this.open.add(conn);
  }

  send(conn: string, body: ClientMessageBody, socket: SocketKind = "player"): void {
    this.host.message(conn, JSON.stringify({ v: PROTOCOL_VERSION, ...body }), socket);
  }

  join(conn: string, name: string): { id: string; token: string } {
    this.connect(conn);
    this.send(conn, { type: "join", role: "player", name });
    const w = this.inbox.get(conn)?.find((m) => m.type === "welcome");
    if (!w || w.type !== "welcome" || !w.you || !w.token) throw new Error(`no welcome for ${conn}`);
    return { id: w.you, token: w.token };
  }

  last<T extends ServerMessage["type"]>(conn: string, type: T): Extract<ServerMessage, { type: T }> | undefined {
    const list = (this.inbox.get(conn) ?? []).filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
    return list[list.length - 1];
  }
}

describe("RoomHost", () => {
  it("creates a room once", () => {
    const rig = new Rig();
    expect(rig.host.exists()).toBe(false);
    expect(rig.host.init()).toBe(true);
    expect(rig.host.exists()).toBe(true);
    expect(rig.host.init()).toBe(false);
  });

  it("welcomes a joining player with an id and a reconnect token, and makes the first player host", () => {
    const rig = new Rig();
    rig.host.init();
    const ann = rig.join("a", "Ann");
    expect(ann.token.length).toBeGreaterThanOrEqual(16);
    expect(rig.last("a", "roomUpdate")?.hostId).toBe(ann.id);
  });

  it("tells everyone when another player joins", () => {
    const rig = new Rig();
    rig.host.init();
    rig.join("a", "Ann");
    rig.join("b", "Ben");
    expect(rig.last("a", "roomUpdate")?.players.map((p) => p.name)).toEqual(["Ann", "Ben"]);
  });

  it("lets a big screen join only on the host-only socket, and a player only on the open one", () => {
    const rig = new Rig();
    rig.host.init();
    rig.connect("s1");
    rig.send("s1", { type: "join", role: "display" });
    expect(rig.closed).toEqual([{ conn: "s1", code: closeCodeFor("notAllowed"), reason: expect.any(String) }]);
    expect(rig.last("s1", "welcome")).toBeUndefined();

    rig.connect("p1");
    rig.send("p1", { type: "join", role: "player", name: "Ann" }, "screen");
    expect(rig.closed.map((c) => c.conn)).toEqual(["s1", "p1"]);

    rig.connect("s2");
    rig.send("s2", { type: "join", role: "display" }, "screen");
    expect(rig.last("s2", "welcome")?.screen).toBeTruthy();
  });

  it("answers clock-sync pings", () => {
    const rig = new Rig();
    rig.host.init();
    rig.connect("a");
    rig.send("a", { type: "timeSync", clientSent: 42 });
    expect(rig.last("a", "timeSync")).toMatchObject({ clientSent: 42, serverNow: rig.now });
  });

  it("rejects binary messages and malformed text with an error, not a crash", () => {
    const rig = new Rig();
    rig.host.init();
    rig.connect("a");
    rig.host.message("a", new ArrayBuffer(4));
    expect(rig.last("a", "error")?.code).toBe("badMessage");
    rig.host.message("a", "not json");
    expect(rig.inbox.get("a")?.filter((m) => m.type === "error")).toHaveLength(2);
  });

  it("rate-limits a flood from one connection", () => {
    const rig = new Rig();
    rig.host.init();
    rig.connect("a");
    for (let i = 0; i < 200; i++) rig.send("a", { type: "timeSync", clientSent: i });
    expect(rig.last("a", "error")?.code).toBe("rateLimited");
    const answered = rig.inbox.get("a")?.filter((m) => m.type === "timeSync").length ?? 0;
    expect(answered).toBeLessThan(200);
    expect(answered).toBeGreaterThanOrEqual(40);
  });

  it("closes a connection with the application close code for the reason", () => {
    const rig = new Rig();
    rig.host.init();
    const ann = rig.join("a", "Ann");
    rig.join("b", "Ben");
    rig.join("c", "Cy");
    rig.send("a", { type: "kick", player: rig.last("b", "welcome")?.you ?? "" });
    expect(ann.id).toBeTruthy();
    expect(rig.closed).toContainEqual({ conn: "b", code: closeCodeFor("kicked"), reason: expect.any(String) });
  });

  it("saves the room and restores it after the Durable Object wakes up", () => {
    const a = new Rig();
    a.host.init();
    const ann = a.join("a", "Ann");

    // A new instance over the same rows: the socket is gone, so Ann shows as disconnected.
    const b = new Rig(a.rows);
    b.host.load();
    expect(b.host.exists()).toBe(true);

    // She can come back with her token on a new connection and is the same player.
    b.connect("a2");
    b.send("a2", { type: "join", role: "player", token: ann.token });
    expect(b.last("a2", "welcome")).toMatchObject({ you: ann.id, token: ann.token });
  });

  it("keeps players whose sockets survived hibernation connected", () => {
    const a = new Rig();
    a.host.init();
    a.join("a", "Ann");
    a.join("b", "Ben");

    const b = new Rig(a.rows);
    b.open = new Set(["a", "b"]);
    b.host.load();
    b.send("a", { type: "updateSettings", settings: {} });
    expect(b.last("a", "error")).toBeUndefined(); // still known to the room, so the host can act
  });

  it("passes the host role on if the host stays away", () => {
    const rig = new Rig();
    rig.host.init();
    const ann = rig.join("a", "Ann");
    const ben = rig.join("b", "Ben");
    rig.join("c", "Cy");
    const at = rig.now;
    rig.open.delete("a");
    rig.host.close("a");
    expect(rig.alarmAt).toBe(at + 12_000);

    rig.now = rig.alarmAt!;
    rig.host.alarm();
    const update = rig.last("b", "roomUpdate");
    expect(update?.hostId).not.toBe(ann.id);
    expect(update?.hostId).toBe(ben.id);
  });

  it("deletes a room that stays empty past the timeout", () => {
    const rig = new Rig();
    rig.host.init();
    rig.join("a", "Ann");
    const closedAt = rig.now;
    rig.open.delete("a");
    rig.host.close("a");

    for (let i = 0; i < 6 && rig.host.exists(); i++) {
      expect(rig.alarmAt).not.toBeNull();
      rig.now = Math.max(rig.now, rig.alarmAt!);
      rig.host.alarm();
    }
    expect(rig.host.exists()).toBe(false);
    expect(rig.now - closedAt).toBeGreaterThanOrEqual(EMPTY_ROOM_TTL_MS);
    expect(rig.alarmAt).toBeNull();
    expect(Object.keys(rig.rows.data)).toHaveLength(0);
  });

  it("does not delete a room someone is still in", () => {
    const rig = new Rig();
    rig.host.init();
    rig.join("a", "Ann");
    rig.now += EMPTY_ROOM_TTL_MS * 2;
    rig.host.alarm();
    expect(rig.host.exists()).toBe(true);
  });

  it("does not save for clock-sync pings", () => {
    const rig = new Rig();
    rig.host.init();
    rig.connect("a");
    const before = rig.rows.writes;
    for (let i = 0; i < 10; i++) rig.send("a", { type: "timeSync", clientSent: i });
    expect(rig.rows.writes).toBe(before);
  });
});
