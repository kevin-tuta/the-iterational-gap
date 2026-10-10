/**
 * Browser check for the lobby and big screen (milestone 3 client gate): several devices join one room
 * and see each other appear live.
 *
 *   pnpm client:build && pnpm client:e2e
 *
 * Real Chromium pages (one big screen, several phones) talk to the REAL room logic from @dtg/core.
 * Only the transport is stood in for: HTTP /api is a tiny Node server, and each page's WebSocket is
 * intercepted by Playwright and wired straight into `Room.handle`. (The Cloudflare adapter itself is
 * covered by `pnpm server:smoke`.) Screenshots land in apps/client/e2e/shots/.
 */
import { createServer } from "node:http";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type BrowserContext, type Page, type WebSocketRoute } from "playwright";
import { Room, type RoomOutput } from "@dtg/core";
import { closeCodeFor } from "@dtg/protocol";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "dist");
const shots = join(here, "shots");
mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ fake backend over the real Room */

const rooms = new Map<string, { room: Room; sockets: Map<string, WebSocketRoute> }>();
let nextCode = 0;
const CODES = ["BCDF", "GHJK", "MNPQ", "RSTV"];
let connSeq = 0;

function deliver(code: string, outputs: RoomOutput[]): void {
  const entry = rooms.get(code);
  if (!entry) return;
  for (const o of outputs) {
    const ws = entry.sockets.get(o.conn);
    if (!ws) continue;
    if (o.type === "send") ws.send(JSON.stringify(o.message));
    else {
      entry.sockets.delete(o.conn);
      ws.close({ code: closeCodeFor(o.code), reason: o.reason });
    }
  }
}
const feed = (code: string, conn: string, data: unknown): void => {
  const entry = rooms.get(code);
  if (entry) deliver(code, entry.room.handle({ type: "message", conn, data: JSON.stringify(data) }, Date.now()));
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const json = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === "/api/rooms" && req.method === "POST") {
    const code = CODES[nextCode++]!;
    rooms.set(code, { room: Room.create({ seed: 7 + nextCode }), sockets: new Map() });
    return json(200, { code });
  }
  const m = /^\/api\/rooms\/([A-Z]{4})$/.exec(url.pathname);
  if (m) return json(200, { exists: rooms.has(m[1]!) });
  // Static files, with the single-page fallback the Worker's asset config provides.
  let file = join(dist, url.pathname);
  if (!existsSync(file) || extname(file) === "") file = join(dist, "index.html");
  const type = { ".js": "text/javascript", ".html": "text/html" }[extname(file)] ?? "application/octet-stream";
  res.writeHead(200, { "content-type": type });
  res.end(readFileSync(file));
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

async function wire(ctx: BrowserContext): Promise<void> {
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.routeWebSocket(/\/api\/rooms\/[A-Z]{4}\/ws/, (ws) => {
    const code = /\/rooms\/([A-Z]{4})\/ws/.exec(ws.url())![1]!;
    const conn = `c${++connSeq}`;
    const entry = rooms.get(code);
    if (!entry) return void ws.close({ code: 1006 });
    entry.sockets.set(conn, ws);
    ws.onMessage((data) => feed(code, conn, JSON.parse(String(data))));
    ws.onClose(() => {
      if (entry.sockets.delete(conn)) deliver(code, entry.room.handle({ type: "close", conn }, Date.now()));
    });
  });
}

/* ------------------------------------------------------------------ helpers */

const browser = await chromium.launch();
const newContext = async (opts: Parameters<typeof browser.newContext>[0]) => {
  const ctx = await browser.newContext(opts);
  await wire(ctx);
  return ctx;
};
const text = (p: Page) => p.locator("body").innerText();
const phoneOpts = { ...devices["iPhone 13"] };

async function joinAs(ctx: BrowserContext, code: string, name: string): Promise<Page> {
  const page = await ctx.newPage();
  await page.goto(`${origin}/${code}`);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Join room" }).click();
  await page.getByText("Players ·").waitFor();
  return page;
}
const eventually = async (fn: () => Promise<boolean>, ms = 4000): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(60);
  }
  return false;
};
/** Every roster tile lies fully inside the roster panel: nobody is cut off or pushed out of view. */
const allTilesVisible = (p: Page) =>
  p.evaluate(() => {
    const panel = document.querySelector(".screen-roster")!.getBoundingClientRect();
    const foot = document.querySelector(".screen-foot")!.getBoundingClientRect();
    return [...document.querySelectorAll(".tile")].every((t) => {
      const r = t.getBoundingClientRect();
      return r.top >= panel.top && r.bottom <= foot.top + 1 && r.left >= panel.left && r.right <= panel.right + 1 && r.height > 30;
    });
  });
const tileNames = (p: Page) => p.locator(".tile-name").allInnerTexts();
const rowNames = (p: Page) => p.locator(".player-name").allInnerTexts();

/* ------------------------------------------------------------------ scenario */

try {
  // Home
  const screenCtx = await newContext({ viewport: { width: 1920, height: 1080 } });
  const screen = await screenCtx.newPage();
  await screen.goto(origin);
  await screen.screenshot({ path: join(shots, "01-home-desktop.png") });
  check((await text(screen)).includes("Join a game") && (await text(screen)).includes("Start a new room"), "home page shows join and host options");
  check(await screen.getByRole("button", { name: "Join" }).isDisabled(), "Join is disabled until four letters are typed");
  await screen.getByLabel("Room code").fill("a-b");
  check((await screen.getByLabel("Room code").inputValue()) === "AB", "room code field upper-cases and strips non-letters");

  // Big screen creates the room
  await screen.getByRole("button", { name: "Use this screen as the big screen" }).click();
  await screen.waitForURL(/\/BCDF\/screen$/);
  const code = "BCDF";
  await screen.getByText("Waiting for a host to join…").waitFor();
  check((await text(screen)).includes("localhost") || (await text(screen)).includes("Phones can't open"), "on a loopback address the big screen asks for the network address");
  await screen.screenshot({ path: join(shots, "02-screen-needs-address.png") });
  await screen.getByLabel("Address for phones").fill("localhost:8787");
  await screen.getByRole("button", { name: "Use this address" }).click();
  check(await screen.getByText("That doesn't look like an address phones can reach.").isVisible(), "a localhost address is refused");
  await screen.getByLabel("Address for phones").fill("192.168.1.20:8787");
  await screen.getByRole("button", { name: "Use this address" }).click();
  await screen.getByText("192.168.1.20:8787").first().waitFor();
  check(!(await text(screen)).includes("Phones can't open"), "the address notice goes away once set");

  // QR code: screenshot the SVG and decode it with OpenCV afterwards (see decode step in the runner)
  await screen.locator("svg.screen-qr").screenshot({ path: join(shots, "qr-screen.png") });

  // Phones join
  const phoneA = await joinAs(await newContext(phoneOpts), code, "Ann");
  check(await eventually(async () => (await tileNames(screen)).join() === "Ann"), "big screen shows Ann the moment she joins");
  check(await screen.getByText("Waiting for Ann to start the game").isVisible() || (await text(screen)).includes("more players needed"), "big screen status line follows the host");
  check((await text(phoneA)).includes("Need 2 more players to start"), "host is told how many more players are needed");
  check(await phoneA.getByRole("button", { name: "Start game" }).isDisabled(), "Start is disabled below three players");

  const ctxB = await newContext(phoneOpts);
  const phoneB = await joinAs(ctxB, code, "Ben");
  const ctxC = await newContext(phoneOpts);
  const phoneC = await joinAs(ctxC, code, "Cy");
  check(await eventually(async () => (await tileNames(screen)).join() === "Ann,Ben,Cy"), "big screen shows all three players live");
  check(await eventually(async () => (await rowNames(phoneA)).join() === "Ann,Ben,Cy"), "the host's phone sees everyone live");
  check(await eventually(async () => (await rowNames(phoneC)).join() === "Ann,Ben,Cy"), "a later joiner sees the players already there");
  check(await eventually(async () => !(await phoneA.getByRole("button", { name: "Start game" }).isDisabled())), "Start enables at three players");
  check((await text(phoneB)).includes("Waiting for Ann to start the game"), "non-hosts see who they are waiting for");
  check((await phoneA.locator(".tag.host").count()) === 1 && (await phoneB.locator(".player-row", { hasText: "Ann" }).locator(".tag.host").count()) === 1, "the host is marked with a Host label (not colour alone)");
  check((await phoneB.locator(".kick").count()) === 0, "only the host sees Remove buttons");
  check((await phoneA.locator(".kick").count()) === 2, "the host can remove the two others, not themself");

  // Names: duplicates get a number
  const phoneAnn2 = await joinAs(await newContext(phoneOpts), code, "Ann");
  check(await eventually(async () => (await rowNames(phoneAnn2)).includes("Ann 2")), "a duplicate name is made unique by the server and shown that way");
  await phoneAnn2.getByRole("button", { name: "Leave room" }).click();
  await phoneAnn2.getByRole("button", { name: "Tap again to leave" }).click();
  await phoneAnn2.waitForURL(`${origin}/`);
  check(await eventually(async () => (await tileNames(screen)).join() === "Ann,Ben,Cy"), "leaving removes the player from every screen");

  // Invite sheet + QR on a phone
  await phoneB.getByRole("button", { name: "Invite" }).click();
  await phoneB.getByRole("dialog").waitFor();
  check(await phoneB.getByRole("img", { name: `QR code to join room ${code}` }).isVisible(), "the invite sheet shows a QR code");
  await phoneB.screenshot({ path: join(shots, "05-phone-invite.png") });
  await phoneB.keyboard.press("Escape");
  check(await phoneB.getByRole("dialog").count() === 0, "Escape closes the invite sheet");

  // Screenshots of the lobby
  await phoneA.screenshot({ path: join(shots, "03-phone-host-lobby.png") });
  await phoneB.screenshot({ path: join(shots, "04-phone-player-lobby.png") });
  await sleep(600);
  await screen.screenshot({ path: join(shots, "06-screen-lobby-1080p.png") });

  // Refresh keeps the seat
  await phoneB.reload();
  await phoneB.getByText("Players ·").waitFor();
  check((await rowNames(phoneB)).join() === "Ann,Ben,Cy", "refreshing returns Ben to his seat (no duplicate player)");
  check((await phoneB.locator(".player-row", { hasText: "Ben" }).locator(".tag.you").count()) === 1, "...and he is still marked as You");

  // Drop and reconnect
  const sockets = rooms.get(code)!.sockets;
  const cSocket = [...sockets.entries()].find(([conn]) => rooms.get(code)!.room.state.conns[conn] === rooms.get(code)!.room.state.players.find((p) => p.name === "Cy")!.id)![1];
  cSocket.close({ code: 1006 });
  check(await eventually(async () => (await screen.locator(".tile.offline").count()) === 1), "a dropped phone shows as Offline on the big screen");
  check(await eventually(async () => (await phoneA.locator(".tag.off").count()) === 1), "...and on the other phones, with a text label");
  check(await eventually(async () => (await screen.locator(".tile.offline").count()) === 0, 6000), "the phone reconnects by itself and comes back online");
  check((await tileNames(screen)).join() === "Ann,Ben,Cy", "...in the same seat");

  // Takeover: the same token joins elsewhere
  const tokenC = await phoneC.evaluate((c) => sessionStorage.getItem(`dtg:token:${c}`), code);
  check(typeof tokenC === "string" && tokenC.length >= 16, "the reconnect token is kept in sessionStorage");
  feed(code, "takeover-conn", { v: 1, type: "join", role: "player", token: tokenC });
  await phoneC.getByText("Open somewhere else").waitFor({ timeout: 4000 });
  check(true, "a seat taken over by another tab shows a clear message and does not fight back");
  await sleep(1200);
  check((await tileNames(screen)).join() === "Ann,Ben,Cy", "no reconnect tug-of-war happened");

  // Kick
  await phoneA.locator(".player-row", { hasText: "Ben" }).locator(".kick").click();
  await phoneA.locator(".player-row", { hasText: "Ben" }).getByRole("button", { name: "Tap again to remove Ben" }).click();
  await phoneB.getByText("You were removed").waitFor({ timeout: 4000 });
  check(true, "a removed player sees a clear message");
  check(await eventually(async () => (await tileNames(screen)).join() === "Ann,Cy"), "the big screen drops a removed player");
  check(await phoneA.getByRole("button", { name: "Start game" }).isDisabled(), "Start disables again when a player leaves");

  // Refused request shows a notice
  // (Cy is not host: ask the room to start as Cy via the UI-less path would be refused; check the toast with the host below.)

  // Fill the room for the big-screen density check
  const names = ["Dee", "Eli", "Fay", "Gus", "Hal", "Ivy", "Jo", "Kai", "Lou", "Mia", "Nia", "Oz", "Pia", "Quin", "Ron", "Sue", "Tia", "Uma", "Vic", "Wes", "Xan", "Yui", "Zed"];
  for (const [i, n] of names.entries()) feed(code, `fake-${i}`, { v: 1, type: "join", role: "player", name: n });
  check(await eventually(async () => (await tileNames(screen)).length === 25), "25 players appear on the big screen");
  await sleep(700); // let the pop-in animation settle before looking
  await screen.screenshot({ path: join(shots, "07-screen-25-players-1080p.png") });
  check(!(await screen.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)), "25 players: the big-screen page doesn't scroll at 1080p");
  check(await allTilesVisible(screen), "25 players: every tile is fully visible at 1080p (none clipped)");
  const small = await newContext({ viewport: { width: 1366, height: 768 } });
  const screen2 = await small.newPage();
  await screen2.goto(`${origin}/${code}/screen`);
  await screen2.getByText("Players").first().waitFor();
  await screen2.screenshot({ path: join(shots, "08-screen-25-players-768p.png") });
  await sleep(700);
  await screen2.screenshot({ path: join(shots, "08-screen-25-players-768p.png") });
  check(await allTilesVisible(screen2), "...and on a 1366x768 laptop");
  check(!(await screen2.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)), "...without scrolling");

  // Start the game: every device leaves the lobby
  await phoneA.getByRole("button", { name: "Start game" }).click();
  await phoneA.getByText("Game in progress").waitFor({ timeout: 4000 });
  await screen.getByText("Game in progress").waitFor({ timeout: 4000 });
  check(true, "starting moves phones and big screen out of the lobby");
  await screen.screenshot({ path: join(shots, "09-screen-in-game.png") });

  // Big screen disconnect/reload keeps working
  await screen.reload();
  await screen.getByText("Game in progress").waitFor({ timeout: 4000 });
  check(true, "a reloaded big screen picks up the game in progress");

  // Unknown room and bad path
  const lost = await (await newContext(phoneOpts)).newPage();
  await lost.goto(`${origin}/ZZZZ`);
  await lost.getByText("Room not found").waitFor();
  check(true, "a code with no room says so");
  await lost.screenshot({ path: join(shots, "10-phone-room-not-found.png") });
  await lost.goto(`${origin}/nope/nope`);
  await lost.getByText("Page not found").waitFor();
  check(true, "an unknown path shows a not-found page");
} catch (e) {
  failed++;
  console.log("FAIL unexpected error:", e instanceof Error ? e.message : e);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
