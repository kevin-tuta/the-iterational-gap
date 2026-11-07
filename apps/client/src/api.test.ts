import { describe, expect, it } from "vitest";
import { createRoom, hostLogin, hostSession, lookupRoom, roomSocketUrl } from "./api.js";

const reply = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as typeof fetch;
const failing: typeof fetch = (async () => {
  throw new TypeError("network down");
}) as typeof fetch;

describe("host passcode API", () => {
  it("says whether this device may host, needs the passcode, is turned away, or can't reach the server", async () => {
    expect(await hostSession(reply(200, { ok: true, passcode: false }))).toBe("ok");
    expect(await hostSession(reply(200, { ok: false, passcode: true }))).toBe("passcode");
    expect(await hostSession(reply(403, { error: "forbidden" }))).toBe("forbidden");
    expect(await hostSession(reply(500, {}))).toBe("unreachable");
    expect(await hostSession(failing)).toBe("unreachable");
  });
  it("signs in with the passcode, and tells a wrong one and too many tries apart", async () => {
    expect(await hostLogin("x", reply(200, { ok: true }))).toBe("ok");
    expect(await hostLogin("x", reply(401, { error: "wrongPasscode" }))).toBe("wrong");
    expect(await hostLogin("x", reply(429, { error: "rateLimited" }))).toBe("rateLimited");
    expect(await hostLogin("x", failing)).toBe("failed");
  });
});

describe("room API", () => {
  it("creates a room and returns its code", async () => {
    expect(await createRoom(reply(200, { code: "BCDF" }))).toEqual({ ok: true, code: "BCDF" });
  });
  it("maps failures to reasons the home page can explain", async () => {
    expect(await createRoom(reply(429, { error: "rateLimited" }))).toEqual({ ok: false, reason: "rateLimited" });
    expect(await createRoom(reply(503, { error: "no free room code" }))).toEqual({ ok: false, reason: "failed" });
    expect(await createRoom(reply(200, { nope: 1 }))).toEqual({ ok: false, reason: "failed" });
    expect(await createRoom(failing)).toEqual({ ok: false, reason: "failed" });
  });
  it("looks a room up", async () => {
    expect(await lookupRoom("BCDF", reply(200, { exists: true }))).toBe("exists");
    expect(await lookupRoom("BCDF", reply(200, { exists: false }))).toBe("missing");
    expect(await lookupRoom("AEIO", reply(400, { error: "badCode" }))).toBe("missing");
    expect(await lookupRoom("BCDF", reply(429, { error: "rateLimited" }))).toBe("unreachable");
    expect(await lookupRoom("BCDF", failing)).toBe("unreachable");
  });
  it("builds the socket address on the page's own host", () => {
    expect(roomSocketUrl("BCDF", { protocol: "http:", host: "192.168.1.20:8787" })).toBe("ws://192.168.1.20:8787/api/rooms/BCDF/ws");
    expect(roomSocketUrl("BCDF", { protocol: "https:", host: "game.example.workers.dev" })).toBe("wss://game.example.workers.dev/api/rooms/BCDF/ws");
    // A big screen's socket is on the host-only path.
    expect(roomSocketUrl("BCDF", { protocol: "https:", host: "game.example.com" }, "display")).toBe("wss://game.example.com/api/host/rooms/BCDF/ws");
  });
});
