/**
 * Browser check for Shade Hunt: three phones and a big screen play a round with both clues. The cue giver's
 * phone shows the colour and turns down a colour's name, the big screen shows the grid and the clues and no
 * target, the other phones pick by tapping a square, and the answer frames the target with every pick.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:shade
 *
 * Runs against the real room logic (see backend.ts). Screenshots land in apps/client/e2e/shots/.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type Page } from "playwright";
import { SHADE, shadeName, type ShadeSquare } from "@dtg/protocol";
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

const CODE = "SHNA";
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
  const phones = new Map<string, Page>();
  for (const name of ["Ann", "Ben", "Cal"]) {
    const p = await open({ ...devices["iPhone 13"] }, `${origin}/${CODE}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join room" }).click();
    phones.set(name, p);
  }
  await screen.getByRole("button", { name: "Play Shade Hunt next" }).click();
  check(await eventually(async () => (await text(screen)).includes("Next up: Shade Hunt")), "the big screen picks Shade Hunt");
  check(!(await screen.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)), "the big-screen lobby still fits with thirteen games in the menu");
  await screen.getByRole("button", { name: "Next: game options" }).click();
  await screen.getByRole("button", { name: "Start game" }).click();
  check(await eventually(async () => state().phase === "shadeClue"), "the game starts with the cue giver's clue");
  const g = () => state().shade!;
  const nameOf = (id: string): string => state().players.find((p) => p.id === id)!.name;
  const cueName = nameOf(g().cue);
  const cue = phones.get(cueName)!;
  const [x, y] = [...phones.keys()].filter((n) => n !== cueName).map((n) => phones.get(n)!);
  const target = g().target;
  check(await eventually(async () => (await text(cue, ".sh-swatch")).includes(shadeName(target))), "the cue giver's phone shows their colour");
  check(await eventually(async () => (await screen.locator(".sh-cell").count()) === SHADE.cols * SHADE.rows), "the big screen shows the whole grid");
  check((await screen.locator(".sh-cell.d0").count()) === 0 && (await x!.locator(".sh-cell.d0").count()) === 0, "...without the target, and so does everyone else's phone");
  await cue.screenshot({ path: join(shots, "70-shade-phone-cue.png") });
  await cue.getByLabel("Your clue, one word").fill("Blue");
  await cue.getByRole("button", { name: "Send my clue" }).click();
  check(await eventually(async () => (await text(cue)).includes(`"blue" isn't allowed`)), "a colour's name is turned down, and the phone says why");
  check(state().phase === "shadeClue" && g().clues.length === 0, "...and the round waits for a proper clue");
  await cue.getByLabel("Your clue, one word").fill("Avocado");
  await cue.getByRole("button", { name: "Send my clue" }).click();
  check(await eventually(async () => state().phase === "shadePick"), "the clue opens the picking");
  check(await eventually(async () => (await text(screen, ".sh-clues")).includes("Avocado")), "the big screen shows the clue");

  // Ann-or-Ben picks the target itself; the other picks two squares away, then both pick again.
  const near: ShadeSquare = { col: target.col + 2 < SHADE.cols ? target.col + 2 : target.col - 2, row: target.row };
  const tap = async (p: Page, sq: ShadeSquare): Promise<void> => {
    await p.getByRole("radio", { name: shadeName(sq), exact: true }).click();
    await p.getByRole("button", { name: `Pick ${shadeName(sq)}` }).click();
  };
  await x!.screenshot({ path: join(shots, "71-shade-phone-pick.png") });
  await tap(x!, target);
  check(await eventually(async () => (await text(x!)).includes("Your pick is in")), "the first phone's pick is in");
  await tap(y!, near);
  check(await eventually(async () => state().phase === "shadeClue" && g().stage === 2), "with both picks in, the cue giver gives a second clue");
  await cue.getByLabel("Your clue, up to 2 words").fill("Ripe avocado");
  await cue.getByRole("button", { name: "Send my clue" }).click();
  check(await eventually(async () => state().phase === "shadePick" && g().stage === 2), "the second clue opens the picking again");
  check(await eventually(async () => (await x!.locator(".sh-mark.mine").count()) === 1), "a phone ticks its first pick");
  await screen.screenshot({ path: join(shots, "72-shade-screen-pick.png") });
  await tap(x!, target);
  await tap(y!, target);
  check(await eventually(async () => state().phase === "shadeReveal"), "with the second picks in, the colour is shown");
  check(await eventually(async () => (await screen.locator(".sh-cell.d0").count()) === 1), "the big screen frames the target");
  check((await screen.locator(".sh-mark").count()) >= 2, "...with the picks on the grid");
  const scores = Object.fromEntries(state().players.map((p) => [p.name, g().scores[p.id]]));
  const [xName, yName] = [...phones.keys()].filter((n) => n !== cueName);
  check(scores[xName!] === 6, `two picks on the colour score 6 (${scores[xName!]})`);
  check(scores[yName!] === 1 + 3, `a pick two away and one on it score 4 (${scores[yName!]})`);
  check(scores[cueName] === 3, `the cue giver scores for the three picks on or next to it (${scores[cueName]})`);
  await screen.screenshot({ path: join(shots, "73-shade-screen-answer.png") });
  await x!.screenshot({ path: join(shots, "74-shade-phone-answer.png") });
  await screen.getByRole("button", { name: "Next round" }).click();
  check(await eventually(async () => state().phase === "shadeClue" && g().round === 1), "the big screen moves on");
  check(nameOf(g().cue) !== cueName, "...and someone else gives the clues");

  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
