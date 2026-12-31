/**
 * Browser check for Then & Now: three phones and a big screen play a card of the years game with bets (the
 * guesses, the bets laid out lowest first, the answer with what everyone scored), then one phone plays a
 * card of the placing game: tap a spot on the timeline, place it, and see it land.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:timeline
 *
 * Runs against the real room logic (see backend.ts). Screenshots land in apps/client/e2e/shots/.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type Page } from "playwright";
import { TIMELINE, timelineSlots, yearLabel } from "@dtg/protocol";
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

const CODE = "TLNA";
const SOLO = "TLNB";
const backend = await startBackend({ codes: [CODE, SOLO] });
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
  const seat = async (name: string, code = CODE): Promise<Page> => {
    const p = await open({ ...devices["iPhone 13"] }, `${origin}/${code}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join room" }).click();
    // The first to join a room is its host, who picks the game.
    if (name === "Ann" || code !== CODE) await p.getByRole("button", { name: "Play Then & Now next" }).click();
    else await p.getByText("Players ·").waitFor();
    return p;
  };
  const ann = await seat("Ann");
  const ben = await seat("Ben");
  const cal = await seat("Cal");
  check(await eventually(async () => (await text(screen)).includes("Next up: Then & Now")), "the host picks Then & Now and the big screen says it is next");
  check(!(await screen.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)), "the big-screen lobby still fits with eleven games in the menu");
  await screen.getByRole("button", { name: "Next: game options" }).click();
  await screen.getByRole("radio", { name: "Guess the year" }).click();
  check(await eventually(async () => state().settings.timelineGuess === "year"), "the big screen sets the years game");
  await screen.getByRole("switch").first().click();
  check(await eventually(async () => state().settings.timelineBets), "...and turns bets on");
  await screen.getByRole("button", { name: "Start game" }).click();
  check(await eventually(async () => state().phase === "timelineGuess"), "the game starts");
  const g = () => state().timeline!;
  const card = g().cards[0]!;
  check(await eventually(async () => (await text(screen)).includes(card.title)), "the big screen shows the card");
  check(!(await text(screen, ".big-game")).includes(card.date) || g().line.some((c) => c.date === card.date), "...without its date");
  await screen.screenshot({ path: join(shots, "50-timeline-screen-guess.png") });

  // Years either side of the answer, so the bets have three to choose between.
  const guess = async (p: Page, year: number): Promise<void> => {
    if (year < 0) await p.getByRole("radio", { name: "BC" }).click();
    await p.getByLabel("Year", { exact: true }).fill(String(Math.abs(year)));
    await p.getByRole("button", { name: "Send my year" }).click();
  };
  const near = Math.min(card.year + 3, TIMELINE.maxYear);
  const far = Math.max(card.year - 40, TIMELINE.minYear);
  await ann.screenshot({ path: join(shots, "51-timeline-phone-year.png") });
  await guess(ann, card.year);
  check(await eventually(async () => (await text(ann)).includes(`You said ${yearLabel(card.year)}`)), "Ann sends the exact year and her phone says so");
  await guess(ben, near);
  await guess(cal, far);
  check(await eventually(async () => state().phase === "timelineBet"), "with everyone's year in, the bets open");
  check(await eventually(async () => (await screen.locator(".tl-bet").count()) === 3), "the big screen lays out the three years");
  const years = await screen.locator(".tl-bet .tl-option-year").allInnerTexts();
  check(years.join() === [far, card.year, near].map(yearLabel).join(), "...lowest first");
  check((await text(screen, ".tl-bets")).includes("Ann"), "...with who guessed each");
  await screen.screenshot({ path: join(shots, "52-timeline-screen-bets.png") });
  await ann.getByRole("button", { name: `Back ${yearLabel(card.year)}` }).click();
  await ben.getByRole("button", { name: `Back ${yearLabel(card.year)}` }).click();
  check(await eventually(async () => /your bet/i.test(await text(ben))), "Ben's phone marks his bet");
  await cal.getByRole("button", { name: `Back ${yearLabel(far)}` }).click();
  check(await eventually(async () => state().phase === "timelineReveal"), "with every bet in, the answer is shown");
  check(await eventually(async () => (await text(screen, ".tl-answer")).includes(card.date)), "the big screen shows the date");
  const scores = Object.fromEntries(state().players.map((p) => [p.name, g().scores[p.id]]));
  const P = TIMELINE.points;
  check(scores.Ann === P.closest + P.exact + P.bet, `Ann scores the closest, the exact year and her bet (${scores.Ann})`);
  check(scores.Ben === P.second + P.bet, `Ben scores the next closest and his bet (${scores.Ben})`);
  check(scores.Cal === 0, `Cal scores nothing (${scores.Cal})`);
  check((await text(screen, ".tl-guesses")).includes("Exactly right"), "the big screen says Ann was exactly right");
  check((await screen.locator(".tl-line .tl-card.fresh").innerText()).includes(card.title), "...and shows the card in place on the timeline");
  await screen.screenshot({ path: join(shots, "53-timeline-screen-answer.png") });
  await ann.screenshot({ path: join(shots, "54-timeline-phone-answer.png") });
  await screen.getByRole("button", { name: "Next card" }).click();
  check(await eventually(async () => state().phase === "timelineGuess" && g().round === 1), "the big screen moves on to the next card");
  check(await eventually(async () => (await ann.locator(".tl-card").count()) === 2), "Ann's phone shows the timeline two cards long");

  // The placing game, on one phone with no big screen.
  await fetch(`${origin}/api/host/rooms`, { method: "POST" });
  const solo = () => rooms.get(SOLO)!.room.state;
  const dee = await seat("Dee", SOLO);
  await dee.getByRole("button", { name: "Next: game options" }).click();
  await dee.getByRole("button", { name: "Start game" }).click();
  check(await eventually(async () => solo().phase === "timelineGuess"), "a game of placing starts on one phone");
  const t = () => solo().timeline!;
  const right = timelineSlots(t().line, t().cards[0]!.year)[0]!;
  const spots = dee.locator(".tl-spot");
  check(await eventually(async () => (await spots.count()) === t().line.length + 1), "there is a spot before, between and after the cards");
  check(await dee.getByRole("button", { name: "Place it" }).isDisabled(), "Place it waits for a spot");
  await spots.nth(right).click();
  check((await spots.nth(right).innerText()) === "It goes here", "the tapped spot says it goes here");
  await dee.screenshot({ path: join(shots, "55-timeline-phone-place.png") });
  await dee.getByRole("button", { name: "Place it" }).click();
  check(await eventually(async () => solo().phase === "timelineReveal"), "the only player has placed it, so the answer is shown");
  check(await eventually(async () => (await text(dee, ".tl-guesses")).includes("Right")), "Dee's phone says she placed it right");
  check(t().scores[solo().players[0]!.id] === TIMELINE.points.slot, "...and she scores for it");
  check((await dee.locator(".tl-card.fresh").count()) === 1, "the card is in place on the timeline");
  await dee.screenshot({ path: join(shots, "56-timeline-phone-answer.png") });

  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
