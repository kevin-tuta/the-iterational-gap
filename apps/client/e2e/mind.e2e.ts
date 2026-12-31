/**
 * Browser check for In Sync: two phones and a big screen play a level with hands set by the test, so the
 * things that depend on who holds what can be looked at: a card landing on the big screen's pile, a
 * mistake called out with who was caught holding what, a life gone, and a throwing star.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:mind
 *
 * Runs against the real room logic (see backend.ts). Screenshots land in apps/client/e2e/shots/.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type Page } from "playwright";
import { MIND } from "@dtg/protocol";
import { startBackend } from "./backend.js";

const shots = join(dirname(fileURLToPath(import.meta.url)), "shots");
mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const eventually = async (fn: () => Promise<boolean>, ms = 6000): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await sleep(60);
  }
  return false;
};

const CODE = "MNDA";
const backend = await startBackend({ codes: [CODE] });
const { origin, rooms, wire } = backend;
const browser = await chromium.launch();
const errors: string[] = [];

async function open(opts: Parameters<typeof browser.newContext>[0], url: string): Promise<Page> {
  const ctx = await browser.newContext(opts);
  await wire(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(m.text());
  });
  await page.goto(url);
  return page;
}
const text = (p: Page, selector = "body"): Promise<string> => p.locator(selector).first().innerText();

try {
  await fetch(`${origin}/api/host/rooms`, { method: "POST" });
  const state = () => rooms.get(CODE)!.room.state;
  const screen = await open({ viewport: { width: 1600, height: 900 } }, `${origin}/screen/${CODE}`);
  const seat = async (name: string): Promise<Page> => {
    const p = await open({ ...devices["iPhone 13"] }, `${origin}/${CODE}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join room" }).click();
    return p;
  };
  const ann = await seat("Ann");
  const ben = await seat("Ben");
  await ann.getByRole("button", { name: "Play In Sync next" }).click();
  check((await ben.getByRole("button", { name: "Play In Sync next" }).count()) === 0, "only the host's phone can pick a game");
  check(await eventually(async () => (await text(screen)).includes("Next up: In Sync")), "the host's phone picks In Sync and the big screen says it is next");
  await screen.screenshot({ path: join(shots, "40-mind-lobby.png") });
  check(!(await screen.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)), "the big-screen lobby still fits with nine games in the menu");
  await screen.getByRole("button", { name: "Next: game options" }).click();
  await screen.getByRole("button", { name: "Start game" }).click();
  check(await eventually(async () => state().phase === "mind"), "the game starts");
  check(await eventually(async () => (await text(screen)).includes("Play opens in")), "the big screen counts down to play opening");
  check((await ann.locator(".md-card.play").count()) === 1 && (await ann.locator(".md-card.play").isDisabled()), "a phone shows its card, not yet playable");

  // Hands for the test: Ann 20 and 80, Ben 50 and 90. A refresh brings each phone the hand the room now has.
  const g = () => state().mind!;
  const id = (name: string): string => state().players.find((p) => p.name === name)!.id;
  g().level = 2;
  g().hands = { [id("Ann")]: [20, 80], [id("Ben")]: [50, 90] };
  g().pausedUntil = 0;
  await Promise.all([ann.reload(), ben.reload(), screen.reload()]);
  check(await eventually(async () => (await ann.locator(".md-card").allInnerTexts()).filter((t) => /^\d+$/.test(t)).join() === "20,80"), "Ann's phone shows 20 and 80");
  check(await eventually(async () => (await ben.locator(".md-card.play").innerText()) === "50"), "Ben's phone offers his lowest card, 50");
  check(await eventually(async () => (await screen.locator(".md-backs i").count()) === 4), "the big screen shows two card backs each, and no numbers");
  check(!/\b(20|50|80|90)\b/.test(await text(screen, ".md-big")), "...nothing on the big screen gives a hand away");
  await ann.screenshot({ path: join(shots, "41-mind-phone-hand.png") });

  // A right play: the lowest card out there goes straight onto the pile.
  await ann.getByRole("button", { name: "Play 20" }).click();
  check(await eventually(async () => (await screen.locator(".md-thrown.newest .md-card").innerText()) === "20"), "Ann plays 20 and it lands on the big screen's pile");
  check((await text(screen, ".md-thrown.newest")).includes("Ann"), "...with her name under it");
  check(await eventually(async () => (await ann.locator(".md-card.play").innerText()) === "80"), "...and her phone moves on to 80");
  check(await eventually(async () => (await text(ben, ".md-top")).includes("20")), "Ben's phone shows 20 on the pile");
  check(g().lives === 2, "no life is lost");

  // A wrong play: Ann's 80 while Ben still holds 50.
  await ann.getByRole("button", { name: "Play 80" }).click();
  check(await eventually(async () => (await screen.locator(".md-oops").count()) === 1), "Ann plays 80 too soon and the big screen calls it");
  const oops = await text(screen, ".md-oops");
  check((MIND.maxLives > 0 && ["Caught holding!", "Not so fast!", "Somebody blinked!", "Sitting on it!", "Hands up!", "Busted!"].some((c) => oops.includes(c))), "...with a headline");
  check(oops.includes("Ann played 80 too soon"), "...saying who jumped the gun");
  check(/Ben\s+50/.test(oops), "...and pointing out Ben, with the 50 he was holding");
  check(oops.includes("A life is lost"), "...and that a life is gone");
  await sleep(900); // let the pointing-out animation land
  await screen.screenshot({ path: join(shots, "42-mind-screen-mistake.png") });
  check(g().lives === 1 && (await screen.locator(".md-stock .md-life:not(.gone)").count()) === 1, "one life card is left on the big screen");
  check(await eventually(async () => (await text(ben)).includes("You were still holding 50")), "Ben's phone says he was still holding 50");
  check(await eventually(async () => (await ben.locator(".md-card.play").innerText()) === "90"), "...and his hand is down to 90");
  await ben.screenshot({ path: join(shots, "43-mind-phone-mistake.png") });
  check(await ben.locator(".md-card.play").isDisabled(), "nobody can play during the pause after a mistake");
  check(await eventually(async () => (await screen.locator(".md-oops").count()) === 0, MIND.pauseMs + 2500), "the callout clears and play carries on");
  check((await screen.locator(".md-thrown.newest .md-card").innerText()) === "80", "the pile carries on from 80");

  // A throwing star, with both agreeing: Ben's last card goes out and the level is over.
  await ben.getByRole("button", { name: /Ask to use a throwing star/ }).click();
  check(await eventually(async () => (await text(screen)).includes("1 of 1 want")) || state().phase === "mindLevel", "Ben, the only one holding a card, uses the throwing star");
  check(await eventually(async () => state().phase === "mindLevel"), "every hand is empty, so the level is complete");
  check(await eventually(async () => (await text(screen)).includes("Level 2 complete")), "the big screen says so");
  check((await text(screen)).includes("You earned a throwing star"), "...with the level's reward");
  await screen.screenshot({ path: join(shots, "44-mind-screen-level.png") });
  await screen.getByRole("button", { name: "Deal level 3" }).click();
  check(await eventually(async () => state().phase === "mind" && g().level === 3), "the big screen deals level 3");
  check(await eventually(async () => (await ann.locator(".md-card").allInnerTexts()).filter((t) => /^\d+$/.test(t)).length === 3), "each phone gets three cards");

  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
