#!/usr/bin/env node
import { readFileSync } from "node:fs";
// Smoke test for a running server (`pnpm server:dev`, or a deployed URL).
//   node apps/server/scripts/smoke.mjs [baseUrl]      default http://localhost:8787
// Creates a room, joins two players over WebSocket, checks they see each other, then checks that
// a dropped player can come back with their token. Needs Node 22 (built-in WebSocket and fetch).

const base = process.argv[2] ?? "http://localhost:8787";
const wsBase = base.replace(/^http/, "ws");
// The protocol version, read from the source so this script never falls behind it.
const V = Number(
  /PROTOCOL_VERSION = (\d+)/.exec(readFileSync(new URL("../../../packages/protocol/src/messages.ts", import.meta.url), "utf8"))?.[1] ?? NaN,
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};

const res = await fetch(`${base}/api/host/rooms`, { method: "POST" });
const { code } = await res.json();
check(res.ok && typeof code === "string" && code.length === 4, `created room ${code}`);

function connect(join, { role = "player", path = `/api/rooms/${code}/ws` } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsBase}${path}`);
    ws.closedWith = null;
    ws.onclose = (e) => (ws.closedWith = e.code);
    const inbox = [];
    ws.onmessage = (e) => {
      // Keep-alive pings are answered with plain text ("pong") by the WebSocket auto-response.
      if (e.data === "pong") return;
      inbox.push(JSON.parse(e.data));
    };
    ws.onerror = () => reject(new Error("WebSocket error"));
    ws.onopen = () => {
      ws.send(JSON.stringify({ v: V, type: "join", role, ...join }));
      resolve({ ws, inbox });
    };
  });
}
const last = (c, type) => c.inbox.filter((m) => m.type === type).at(-1);

const exists = await (await fetch(`${base}/api/rooms/${code}`)).json();
check(exists.exists === true, "room lookup says it exists");

const ann = await connect({ name: "Ann" });
const ben = await connect({ name: "Ben" });
await sleep(500);
const welcomeBen = last(ben, "welcome");
check(Boolean(last(ann, "welcome")?.token), "Ann got a welcome with a reconnect token");
check(last(ann, "roomUpdate")?.players.map((p) => p.name).join() === "Ann,Ben", "Ann sees Ann and Ben");
check(last(ann, "roomUpdate")?.hostId === last(ann, "welcome")?.you, "the first player is host");

ben.ws.send("ping");
ben.ws.send(JSON.stringify({ v: V, type: "timeSync", clientSent: 1 }));
await sleep(300);
check(last(ben, "timeSync")?.clientSent === 1, "clock sync answered");

ben.ws.close();
await sleep(500);
check(last(ann, "roomUpdate")?.players.find((p) => p.name === "Ben")?.connected === false, "Ann sees Ben drop");

const ben2 = await connect({ token: welcomeBen.token });
await sleep(500);
check(last(ben2, "welcome")?.you === welcomeBen.you, "Ben rejoins as the same player with his token");
check(last(ann, "roomUpdate")?.players.find((p) => p.name === "Ben")?.connected === true, "Ann sees Ben back");

// A big screen hosts, so it must come in on the host-only socket (behind Cloudflare Access when deployed).
const sneaky = await connect({}, { role: "display" });
await sleep(500);
check(sneaky.ws.closedWith !== null && !last(sneaky, "welcome"), "a big screen on the players' socket is turned away");
const screen = await connect({}, { role: "display", path: `/api/host/rooms/${code}/ws` });
await sleep(500);
check(Boolean(last(screen, "welcome")?.screen), "a big screen on the host-only socket is welcomed");
screen.ws.close();

const missing = await fetch(`${base}/api/rooms/BBBB`).then((r) => r.json());
console.log(`(lookup of a made-up code answers exists=${missing.exists}; it may be taken by a real room)`);

ann.ws.close();
ben2.ws.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
