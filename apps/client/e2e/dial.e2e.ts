/**
 * Browser check for On the Dial: three phones and a big screen play a round. The reader's phone shows the
 * target and takes a clue, the big screen shows the clue and no target, the other two phones turn their
 * dials (one by dragging, one by the slider), and the answer shows the target with every dial.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:dial
 *
 * Runs against the real room logic (see backend.ts). Screenshots land in apps/client/e2e/shots/.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type Page } from "playwright";
import { DIAL, dialPoints } from "@dtg/protocol";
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

const CODE = "DLNA";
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
  await screen.getByRole("button", { name: "Play On the Dial next" }).click();
  check(await eventually(async () => (await text(screen)).includes("Next up: On the Dial")), "the big screen picks On the Dial");
  await screen.getByRole("button", { name: "Next: game options" }).click();
  await screen.getByRole("button", { name: "Start game" }).click();
  check(await eventually(async () => state().phase === "dialClue"), "the game starts with the reader's clue");
  const g = () => state().dial!;
  const nameOf = (id: string): string => state().players.find((p) => p.id === id)!.name;
  const readerName = nameOf(g().reader);
  const reader = phones.get(readerName)!;
  const [x, y] = [...phones.keys()].filter((n) => n !== readerName).map((n) => phones.get(n)!);
  check(await eventually(async () => (await reader.locator(".dl-band").count()) === DIAL.bands.length), "the reader's phone shows the target on the dial");
  check(await eventually(async () => (await x!.locator(".dl-gauge").count()) === 1 && (await screen.locator(".dl-gauge").count()) === 1), "every phone and the big screen show the dial");
  check((await x!.locator(".dl-band").count()) === 0 && (await screen.locator(".dl-band").count()) === 0, "...without the target on anyone else's, the big screen included");
  check(await eventually(async () => (await text(screen)).includes(`${readerName} is thinking of a clue`)), "the big screen says who is reading");
  await reader.screenshot({ path: join(shots, "60-dial-phone-reader.png") });
  await reader.getByLabel("Your clue").fill("Lukewarm tea");
  await reader.getByRole("button", { name: "Send my clue" }).click();
  check(await eventually(async () => state().phase === "dialGuess"), "the clue opens the dials");
  check(await eventually(async () => (await text(screen, ".dl-clue")).includes("Lukewarm tea")), "the big screen shows the clue");
  await screen.screenshot({ path: join(shots, "61-dial-screen-clue.png") });

  // One phone drags the dial to the right end; the other sets the slider on the target.
  const box = (await x!.locator(".dl-gauge svg").boundingBox())!;
  await x!.mouse.move(box.x + box.width / 2, box.y + box.height * 0.5);
  await x!.mouse.down();
  await x!.mouse.move(box.x + box.width * 0.98, box.y + box.height * 0.88, { steps: 6 });
  await x!.mouse.up();
  const dragged = Number(await x!.getByRole("slider").inputValue());
  check(dragged >= 90, `dragging across the dial turns it towards the right end (${dragged})`);
  await x!.screenshot({ path: join(shots, "62-dial-phone-turn.png") });
  await x!.getByRole("button", { name: "Lock it in" }).click();
  check(await eventually(async () => (await text(x!)).includes("Your dial is set")), "the first phone locks its dial in");
  const target = g().target;
  await y!.getByRole("slider").fill(String(target));
  await y!.getByRole("button", { name: "Lock it in" }).click();
  check(await eventually(async () => state().phase === "dialReveal"), "with both dials in, the target is shown");
  check(await eventually(async () => (await screen.locator(".dl-band").count()) === DIAL.bands.length), "the big screen shows the target");
  check((await screen.locator(".dl-needle.other").count()) === 2, "...with both dials on it");
  const scores = Object.fromEntries(state().players.map((p) => [p.name, g().scores[p.id]]));
  const xName = nameOf(Object.keys(g().dials).find((p) => g().dials[p] === dragged)!);
  const yName = [...phones.keys()].find((n) => n !== readerName && n !== xName)!;
  const xPoints = dialPoints(Math.abs(dragged - target));
  check(scores[yName] === 4, `the dial set on the target scores 4 (${scores[yName]})`);
  check(scores[xName] === xPoints, `the dragged dial scores for how close it is (${scores[xName]})`);
  check(scores[readerName] === Math.round((4 + xPoints) / 2), `the reader scores the average (${scores[readerName]})`);
  check((await text(screen)).includes("Dead on"), "the big screen says who was dead on");
  await screen.screenshot({ path: join(shots, "63-dial-screen-answer.png") });
  await screen.getByRole("button", { name: "Next round" }).click();
  check(await eventually(async () => state().phase === "dialClue" && g().round === 1), "the big screen moves on");
  check(g().reader !== state().players.find((p) => p.name === readerName)!.id, "...and someone else reads");

  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
