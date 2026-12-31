/**
 * Browser check for taking turns and for the host, on Letter Probe: two phones and a big screen. The big
 * screen puts whoever is up in the spotlight, their phone buzzes (or dings, where it can't), the letter
 * keys are laid out as on a keyboard, and the big screen can hand the host crown on in the lobby and mid-game.
 *
 *   pnpm client:build && pnpm --filter @dtg/client exec tsx e2e/turns.e2e.ts
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type Page } from "playwright";
import { startBackend } from "./backend.js";

const shots = join(dirname(fileURLToPath(import.meta.url)), "shots");
mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const eventually = async (fn: () => Promise<boolean>, ms = 5000): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(60);
  }
  return false;
};

const CODE = "TRNS";
const { origin, rooms, wire, close } = await startBackend({ codes: [CODE] });
const browser = await chromium.launch();
const errors: string[] = [];
const open = async (opts: Parameters<typeof browser.newContext>[0], url: string): Promise<Page> => {
  const ctx = await browser.newContext(opts);
  await wire(ctx);
  // Count the buzzes: a browser on a computer has nothing to shake.
  await ctx.addInitScript("window.buzzes = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => window.buzzes.push(p) > 0 });");
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  return page;
};
const buzzes = (p: Page): Promise<number> => p.evaluate(() => (window as unknown as { buzzes: unknown[] }).buzzes.length);

try {
  await fetch(`${origin}/api/host/rooms`, { method: "POST" });
  const state = () => rooms.get(CODE)!.room.state;
  const idOf = (name: string): string => state().players.find((p) => p.name === name)!.id;
  const screen = await open({ viewport: { width: 1600, height: 900 } }, `${origin}/screen/${CODE}`);
  const phones = new Map<string, Page>();
  for (const name of ["Ann", "Ben"]) {
    const p = await open({ ...devices["Pixel 7"] }, `${origin}/${CODE}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join room" }).click();
    await p.getByText("Players ·").waitFor();
    phones.set(name, p);
  }
  const ann = phones.get("Ann")!;
  const ben = phones.get("Ben")!;

  /* ------------------------------------------------------------ the host, in the lobby */
  const names = await screen.locator(".pick.big .pick-name").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  check(names.length === 0, `no game's name is cut short on the big screen ${names.join()}`);
  await screen.getByRole("button", { name: "Host: Ann. Choose another host" }).click();
  await screen.getByRole("radio", { name: "Ben" }).click();
  check(await eventually(async () => state().hostId === idOf("Ben")), "the big screen's menu makes Ben the host");
  check(await eventually(async () => (await ann.getByRole("button", { name: "Next: game options" }).count()) === 0), "...and Ann's phone loses the host's buttons");
  await ben.getByRole("button", { name: "Play Letter Probe next" }).click();
  check(await eventually(async () => (await screen.locator('.pick.big [data-game="probe"] .pick-card.on').count()) === 1), "the new host's pick shows on the big screen");
  await screen.screenshot({ path: join(shots, "110-turns-lobby.png") });

  /* ------------------------------------------------------------ turns */
  await screen.getByRole("button", { name: "Next: game options" }).click();
  await screen.getByRole("button", { name: "Start game" }).click();
  await eventually(async () => state().phase === "probeWords");
  for (const [name, word] of [["Ann", "PLANET"], ["Ben", "GARDEN"]] as const) {
    const p = phones.get(name)!;
    await p.locator("input.pr-word").fill(word);
    await p.locator("form button[type=submit]").click();
  }
  check(await eventually(async () => state().phase === "probe"), "the words are in and the turns begin");
  const up = () => state().players.find((p) => p.id === state().probe!.turn)!.name;
  const first = up();
  const second = first === "Ann" ? "Ben" : "Ann";
  check(await eventually(async () => (await screen.locator(".turn-pill").innerText()).includes(`${first}'s turn`)), "the big screen puts the player who is up in the spotlight");
  check(await eventually(async () => (await buzzes(phones.get(first)!)) === 1), "their phone buzzes once");
  check((await buzzes(phones.get(second)!)) === 0, "...and nobody else's does");
  const overlap = await screen.evaluate(`(() => { const a = document.querySelector(".sound-ctl").getBoundingClientRect(), b = document.querySelector(".big-head .ring").getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; })()`);
  check(overlap === false, "the corner controls don't cover the countdown");
  await sleep(300);
  await screen.screenshot({ path: join(shots, "111-turns-announce.png") });
  await phones.get(first)!.screenshot({ path: join(shots, "112-turns-phone-flash.png"), animations: "allow" });

  const rows = await phones.get(first)!.locator(".pr-key-row").evaluateAll((els) => els.map((e) => e.textContent));
  check(rows.join() === "QWERTYUIOP,ASDFGHJKL,ZXCVBNM", "the letter keys are laid out QWERTY");
  const keys = await phones.get(first)!.locator(".pr-key-row .pr-key").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).every((r) => r.left >= 0 && r.right <= window.innerWidth && r.width >= 28 && r.height >= 44));
  check(keys, "...and each is on screen and big enough to tap");
  await sleep(1500);
  await phones.get(first)!.screenshot({ path: join(shots, "113-turns-phone-keys.png") });
  await screen.screenshot({ path: join(shots, "114-turns-settled.png") });

  await phones.get(first)!.getByRole("button", { name: "Ask for Q" }).click();
  check(await eventually(async () => up() === second && (await screen.locator(".turn-pill").innerText()).includes(`${second}'s turn`)), "a miss passes the turn, and the spotlight moves with it");
  check(await eventually(async () => (await buzzes(phones.get(second)!)) === 1), "the next player's phone buzzes");
  check((await buzzes(phones.get(first)!)) === 1, "...and the last player's stays quiet");

  /* ------------------------------------------------------------ the host, mid-game */
  await screen.getByRole("button", { name: "Host: Ben. Choose another host" }).click();
  await screen.getByRole("radio", { name: "Ann" }).click();
  check(await eventually(async () => state().hostId === idOf("Ann") && state().phase === "probe"), "the big screen changes the host in the middle of a game");
  check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
} catch (e) {
  check(false, `stopped: ${String(e)}`);
} finally {
  await browser.close();
  close();
}
process.exit(failed ? 1 : 0);
