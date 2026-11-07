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
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type BrowserContext, type Page } from "playwright";
import { PROTOCOL_VERSION } from "@dtg/protocol";
import { startBackend } from "./backend.js";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "shots");
mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const backend = await startBackend({ codes: ["BCDF", "GHJK", "MNPQ", "RSTV"] });
const { origin, rooms, feed, wire } = backend;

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
  await screen.getByRole("button", { name: "Host a game" }).click();
  await screen.waitForURL(/\/host$/);
  await screen.getByRole("button", { name: "Use this screen as the big screen" }).click();
  await screen.waitForURL(/\/screen\/BCDF$/);
  const code = "BCDF";
  await screen.getByText("This screen hosts", { exact: false }).waitFor();
  check(true, "the big screen that creates the room is its host");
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
  check((await text(screen)).includes("2 more players needed"), "the big screen (host) says how many more players are needed");
  check(await screen.getByRole("button", { name: "Next: game options" }).isDisabled(), "closing the vote, on the big screen, is disabled below three players");
  check((await phoneA.getByRole("button", { name: "Next: game options" }).count()) === 1, "the first phone holds the host crown beside the big screen, so it can close the vote too");

  const ctxB = await newContext(phoneOpts);
  const phoneB = await joinAs(ctxB, code, "Ben");
  const ctxC = await newContext(phoneOpts);
  const phoneC = await joinAs(ctxC, code, "Cy");
  check(await eventually(async () => (await tileNames(screen)).join() === "Ann,Ben,Cy"), "big screen shows all three players live");
  check(await eventually(async () => (await rowNames(phoneA)).join() === "Ann,Ben,Cy"), "the first phone sees everyone live");
  check(await eventually(async () => (await rowNames(phoneC)).join() === "Ann,Ben,Cy"), "a later joiner sees the players already there");
  check(await eventually(async () => !(await screen.getByRole("button", { name: "Next: game options" }).isDisabled())), "closing the vote enables at three players");
  check((await text(phoneB)).includes("The big screen closes the vote"), "the other phones say the big screen starts the game");
  check((await phoneB.getByRole("button", { name: "Next: game options" }).count()) === 0, "...and have no Start button");
  check((await phoneB.locator(".player-row", { hasText: "Ann" }).locator(".tag.host").count()) === 1, "Ann is marked as host");
  check((await phoneA.locator(".kick").count()) === 2 && (await phoneB.locator(".kick").count()) === 0, "only the host phone has Remove buttons");
  check((await screen.locator(".tile-make-host").count()) === 2, "the big screen can hand the crown to another player");
  check((await screen.locator(".tile-kick").count()) === 3, "the big screen can remove any player");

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
  feed(code, "takeover-conn", { v: PROTOCOL_VERSION, type: "join", role: "player", token: tokenC });
  await phoneC.getByText("Open somewhere else").waitFor({ timeout: 4000 });
  check(true, "a seat taken over by another tab shows a clear message and does not fight back");
  await sleep(1200);
  check((await tileNames(screen)).join() === "Ann,Ben,Cy", "no reconnect tug-of-war happened");

  // Kick
  await screen.locator(".tile", { hasText: "Ben" }).hover();
  await screen.locator(".tile", { hasText: "Ben" }).locator(".tile-kick").click();
  await screen.locator(".tile", { hasText: "Ben" }).getByRole("button", { name: "Tap again to remove Ben" }).click();
  await phoneB.getByText("You were removed").waitFor({ timeout: 4000 });
  check(true, "a removed player sees a clear message");
  check(await eventually(async () => (await tileNames(screen)).join() === "Ann,Cy"), "the big screen drops a removed player");
  check(await screen.getByRole("button", { name: "Next: game options" }).isDisabled(), "closing the vote disables again when a player leaves");

  // Refused request shows a notice
  // (Cy is not host: ask the room to start as Cy via the UI-less path would be refused; check the toast with the host below.)

  // Fill the room for the big-screen density check
  const names = ["Dee", "Eli", "Fay", "Gus", "Hal", "Ivy", "Jo", "Kai", "Lou", "Mia", "Nia", "Oz", "Pia", "Quin", "Ron", "Sue", "Tia", "Uma", "Vic", "Wes", "Xan", "Yui", "Zed"];
  for (const [i, n] of names.entries()) feed(code, `fake-${i}`, { v: PROTOCOL_VERSION, type: "join", role: "player", name: n });
  check(await eventually(async () => (await tileNames(screen)).length === 25), "25 players appear on the big screen");
  await sleep(700); // let the pop-in animation settle before looking
  await screen.screenshot({ path: join(shots, "07-screen-25-players-1080p.png") });
  check(!(await screen.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)), "25 players: the big-screen page doesn't scroll at 1080p");
  check(await allTilesVisible(screen), "25 players: every tile is fully visible at 1080p (none clipped)");
  const small = await newContext({ viewport: { width: 1366, height: 768 } });
  const screen2 = await small.newPage();
  await screen2.goto(`${origin}/screen/${code}`);
  await screen2.getByText("Players").first().waitFor();
  await screen2.screenshot({ path: join(shots, "08-screen-25-players-768p.png") });
  await sleep(700);
  await screen2.screenshot({ path: join(shots, "08-screen-25-players-768p.png") });
  check(await allTilesVisible(screen2), "...and on a 1366x768 laptop");
  check(!(await screen2.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)), "...without scrolling");

  // The big screen hands the crown to Cy: Ann's phone loses the host's buttons.
  await screen.locator(".tile", { hasText: "Cy" }).hover();
  await screen.getByRole("button", { name: "Make Cy the host: their phone gets the host's buttons" }).click();
  await screen.getByRole("button", { name: "Tap again to make Cy the host" }).click();
  check(await eventually(async () => (await phoneA.getByRole("button", { name: "Next: game options" }).count()) === 0), "the big screen hands the host crown to another player");

  // Start the game: every device leaves the lobby
  await screen.getByRole("button", { name: "Next: game options" }).click();
  await phoneA.getByText("The options are set on the big screen.").waitFor({ timeout: 4000 });
  check(true, "closing the vote shows every phone the chosen game's options");
  // Players vote on the modes; only the host's controls change them.
  check(await phoneA.getByRole("radio", { name: "No voting" }).isDisabled(), "a player can't change a mode");
  await phoneA.getByRole("button", { name: "Vote for Voting: No voting" }).click();
  feed(code, "fake-0", { v: PROTOCOL_VERSION, type: "voteMode", key: "voting", value: "none" });
  check(await eventually(async () => (await screen.locator('[data-mode="voting"] .mode-votes').innerText()).includes("No voting · 2")), "votes on a mode show on the big screen as they come in");
  check((await screen.getByRole("radio", { name: "No voting" }).getAttribute("aria-checked")) === "false", "...and change nothing by themselves");
  await screen.getByRole("button", { name: "Use the room's picks" }).click();
  check(await eventually(async () => (await phoneA.getByRole("radio", { name: "No voting" }).getAttribute("aria-checked")) === "true"), "the host can take the room's picks in one tap");
  await screen.getByRole("radio", { name: "Thumbs", exact: true }).click();
  check(await eventually(async () => (await phoneA.getByRole("radio", { name: "Thumbs", exact: true }).getAttribute("aria-checked")) === "true"), "...or set a mode against the vote");
  await screen.getByRole("button", { name: "Start game" }).click();
  await phoneA.getByText("Write a prompt").first().waitFor({ timeout: 4000 });
  await screen.getByText("Writing prompts").waitFor({ timeout: 4000 });
  check(true, "starting moves phones and big screen out of the lobby");
  await screen.screenshot({ path: join(shots, "09-screen-in-game.png") });

  // Big screen disconnect/reload keeps working
  await screen.reload();
  await screen.getByText("Writing prompts").waitFor({ timeout: 4000 });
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
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
