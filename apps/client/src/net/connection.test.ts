import { describe, expect, it } from "vitest";
import { PROTOCOL_VERSION, closeCodeFor, serverMsg, DEFAULT_SETTINGS, type ErrorCode, type ServerMessage } from "@dtg/protocol";
import { RoomConnection, type ConnectionStatus, type SocketLike } from "./connection.js";

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: Array<Record<string, unknown>> = [];
  closed: { code?: number | undefined; reason?: string | undefined } | null = null;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.closed = { code, reason };
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(message: ServerMessage): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  serverClose(code: number): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

function setup(opts: { token?: string | null; name?: string } = {}) {
  const sockets: FakeSocket[] = [];
  const statuses: ConnectionStatus[] = [];
  const messages: ServerMessage[] = [];
  const fatals: Array<{ code: ErrorCode; message: string }> = [];
  let token: string | null = opts.token ?? null;
  const conn = new RoomConnection({
    url: "ws://test/api/rooms/ABCD/ws",
    role: "player",
    ...(opts.name !== undefined ? { name: opts.name } : {}),
    loadToken: () => token,
    saveToken: (t) => {
      token = t;
    },
    onMessage: (m) => messages.push(m),
    onStatus: (s) => statuses.push(s),
    onFatal: (code, message) => fatals.push({ code, message }),
    createSocket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
    backoffMs: () => 0,
    timeSyncRounds: 1,
  });
  return { conn, sockets, statuses, messages, fatals, token: () => token };
}

const welcome = (token: string): ServerMessage =>
  serverMsg({
    type: "welcome",
    you: "p1",
    screen: null,
    token,
    room: { phase: "lobby", game: null, players: [], hostId: "p1", hostScreen: null, pick: "telephone", settings: DEFAULT_SETTINGS, modeVotes: [], round: 0, totalRounds: 0, deadline: null },
    serverNow: 5000,
  });

describe("RoomConnection", () => {
  it("joins with the name, keeps the token from welcome, then syncs the clock", () => {
    const t = setup({ name: "Ann" });
    t.conn.start();
    const s = t.sockets[0]!;
    s.open();
    expect(s.sent[0]).toEqual({ v: PROTOCOL_VERSION, type: "join", role: "player", name: "Ann" });
    s.receive(welcome("t".repeat(32)));
    expect(t.token()).toBe("t".repeat(32));
    expect(t.statuses.at(-1)).toBe("open");
    expect(s.sent[1]?.["type"]).toBe("timeSync");
  });

  it("a returning device sends its token and its name, so a forgotten seat falls back to a fresh join", () => {
    const t = setup({ name: "Ann", token: "x".repeat(32) });
    t.conn.start();
    t.sockets[0]!.open();
    expect(t.sockets[0]!.sent[0]).toEqual({ v: PROTOCOL_VERSION, type: "join", role: "player", name: "Ann", token: "x".repeat(32) });
  });

  it("a big screen joins as a display with no name or token", () => {
    const sockets: FakeSocket[] = [];
    const conn = new RoomConnection({
      url: "ws://test",
      role: "display",
      loadToken: () => null,
      saveToken: () => undefined,
      onMessage: () => undefined,
      onStatus: () => undefined,
      onFatal: () => undefined,
      createSocket: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
    });
    conn.start();
    sockets[0]!.open();
    expect(sockets[0]!.sent[0]).toEqual({ v: PROTOCOL_VERSION, type: "join", role: "display" });
  });

  it("reconnects after an ordinary drop and rejoins with the saved token", () => {
    const t = setup({ name: "Ann" });
    t.conn.start();
    t.sockets[0]!.open();
    t.sockets[0]!.receive(welcome("t".repeat(32)));
    t.sockets[0]!.serverClose(1006);
    expect(t.statuses.at(-1)).toBe("reconnecting");
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        expect(t.sockets).toHaveLength(2);
        t.sockets[1]!.open();
        expect(t.sockets[1]!.sent[0]).toEqual({ v: PROTOCOL_VERSION, type: "join", role: "player", name: "Ann", token: "t".repeat(32) });
        resolve();
      }, 5),
    );
  });

  it("being kicked is final and does not retry", () => {
    const t = setup({ name: "Ann" });
    t.conn.start();
    t.sockets[0]!.open();
    t.sockets[0]!.serverClose(closeCodeFor("kicked"));
    expect(t.fatals.map((f) => f.code)).toEqual(["kicked"]);
    expect(t.statuses.at(-1)).toBe("closed");
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        expect(t.sockets).toHaveLength(1);
        resolve();
      }, 5),
    );
  });

  it("losing the seat to another tab is final, so two tabs don't fight over it", () => {
    const t = setup({ name: "Ann" });
    t.conn.start();
    t.sockets[0]!.open();
    t.sockets[0]!.receive(welcome("t".repeat(32)));
    t.sockets[0]!.serverClose(closeCodeFor("notAllowed"));
    expect(t.fatals.map((f) => f.code)).toEqual(["notAllowed"]);
    // The token is kept, so "play here instead" can take the seat back.
    expect(t.token()).toBe("t".repeat(32));
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        expect(t.sockets).toHaveLength(1);
        resolve();
      }, 5),
    );
  });

  it("an error message with notAllowed (not a close) is not fatal", () => {
    const t = setup({ name: "Ann" });
    t.conn.start();
    t.sockets[0]!.open();
    t.sockets[0]!.receive(serverMsg({ type: "error", code: "notAllowed", message: "Cannot remove that player" }));
    expect(t.fatals).toHaveLength(0);
    expect(t.messages.at(-1)?.type).toBe("error");
  });

  it("disconnect closes the socket but keeps the token; close forgets it", () => {
    const t = setup({ name: "Ann" });
    t.conn.start();
    t.sockets[0]!.open();
    t.sockets[0]!.receive(welcome("t".repeat(32)));
    t.conn.disconnect();
    expect(t.sockets[0]!.closed?.code).toBe(1000);
    expect(t.token()).toBe("t".repeat(32));
    expect(t.statuses.at(-1)).toBe("closed");
    const t2 = setup({ name: "Ann" });
    t2.conn.start();
    t2.sockets[0]!.open();
    t2.sockets[0]!.receive(welcome("u".repeat(32)));
    t2.conn.close();
    expect(t2.token()).toBeNull();
  });
});
