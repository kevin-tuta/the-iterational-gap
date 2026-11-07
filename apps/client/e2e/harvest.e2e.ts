/**
 * Browser check for Hex Harvest: three phones the width of an iPhone SE and a big screen. Everyone sets up
 * by tapping glowing corners and edges, the first player rolls, posts an offer that another phone accepts,
 * builds a road from the build menu and ends the turn. The big screen shows the board, the dice and the
 * players' public numbers, and no one's hand.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:harvest
 *
 * Runs against the real room logic (see backend.ts). Screenshots land in apps/client/e2e/shots/.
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
const eventually = async (fn: () => Promise<boolean>, ms = 6000): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await sleep(60);
  }
  return false;
};

const CODE = "HVST";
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
const fits = (p: Page): Promise<boolean> => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

try {
  await fetch(`${origin}/api/host/rooms`, { method: "POST" });
  const state = () => rooms.get(CODE)!.room.state;
  const g = () => state().harvest!;
  const screen = await open({ viewport: { width: 1600, height: 900 } }, `${origin}/screen/${CODE}`);
  const phones = new Map<string, Page>();
  for (const name of ["Ann", "Ben", "Cal"]) {
    const p = await open({ ...devices["iPhone SE"] }, `${origin}/${CODE}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join room" }).click();
    const vote = p.getByRole("button", { name: "Vote for Hex Harvest" });
    await vote.waitFor();
    // The last game in the list sits under the lobby's sticky footer on a screen this short, so it is tapped directly.
    await vote.dispatchEvent("click");
    phones.set(name, p);
  }
  check(await eventually(async () => (await text(screen)).includes("Next up: Hex Harvest")), "all three vote for Hex Harvest");
  await screen.getByRole("button", { name: "Next: game options" }).click();
  check(await eventually(async () => (await text(screen)).includes("Beginner's layout")), "the options offer the board layout");
  await screen.getByRole("button", { name: "Start game" }).click();
  check(await eventually(async () => state().phase === "harvest"), "the game starts");
  const idOf = (name: string): string => state().players.find((p) => p.name === name)!.id;
  const nameOf = (id: string): string => state().players.find((p) => p.id === id)!.name;
  const active = (): string => nameOf(g().stage.startsWith("setup") ? g().setup[g().setupAt]! : g().order[g().turn]!);

  // Setting up: each phone in turn taps a glowing corner, then a glowing edge.
  check(await eventually(async () => (await screen.locator(".hv-hex").count()) === 19), "the big screen shows the 19-hex board");
  check((await screen.locator(".hv-hand").count()) === 0, "...and nobody's hand");
  let shot = false;
  for (let step = 0; step < 6; step++) {
    const name = active();
    const p = phones.get(name)!;
    check(await eventually(async () => (await p.locator("[data-vertex]").count()) > 0), `${name}'s phone lights up the corners they can settle`);
    for (const other of phones.keys()) if (other !== name) check((await phones.get(other)!.locator("[data-vertex]").count()) === 0, `...and ${other}'s phone doesn't`);
    if (!shot) {
      await p.screenshot({ path: join(shots, "80-harvest-phone-setup.png") });
      shot = true;
    }
    const before = g().vertices.filter((v) => v !== null).length;
    await p.locator("[data-vertex]").nth(step * 2).click();
    await p.getByRole("button", { name: "Place the settlement here" }).click();
    check(await eventually(async () => g().vertices.filter((v) => v !== null).length === before + 1 && g().stage === "setupRoad"), `${name} places a settlement`);
    // A real tap at the middle of the edge (the glow pulses, so Playwright never calls it "stable").
    await p.locator("[data-edge]").first().click({ force: true });
    await p.getByRole("button", { name: "Place the road here" }).click();
    check(await eventually(async () => g().stage !== "setupRoad"), `${name} places a road beside it`);
  }
  check(g().stage === "roll" && g().turnNo === 1, "after the snake of placements, the first turn starts");
  check(g().order.every((p) => Object.values(g().hands[p]!).reduce((a, b) => a + b, 0) > 0), "the second settlements paid out");
  await screen.screenshot({ path: join(shots, "81-harvest-screen-setup.png") });

  // The first player gets something to trade and to build with; the next one some ore.
  const me = active();
  const mine = phones.get(me)!;
  const partner = [...phones.keys()].find((n) => n !== me)!;
  const hand = g().hands[idOf(me)]!;
  hand.wood += 3;
  hand.brick += 2;
  g().hands[idOf(partner)]!.ore += 2;
  g().bank.wood -= 3;
  g().bank.brick -= 2;
  g().bank.ore -= 2;
  await mine.getByRole("button", { name: "Roll the dice" }).click();
  check(await eventually(async () => g().dice !== null), "the dice are rolled");
  const sum = g().dice![0] + g().dice![1];
  check(await eventually(async () => (await text(screen, ".big-head")).includes(String(g().dice![0]))), `the big screen shows the dice (${sum})`);
  if (sum === 7) {
    // Nobody holds more than 7, so straight to the robber: any hex, and a card from whoever is there.
    check(await eventually(async () => g().stage === "robber"), "a 7 sends the robber off");
    await mine.locator("[data-hex]").first().click();
    const take = mine.getByRole("button", { name: /^Take a card from|^Move the robber here/ }).first();
    await take.click();
    check(await eventually(async () => g().stage === "main"), "the robber moves");
  }
  check(await eventually(async () => g().stage === "main"), "the turn moves on to trading and building");
  await mine.screenshot({ path: join(shots, "82-harvest-phone-turn.png") });
  check(await fits(mine), "the phone's turn fits an iPhone SE without sideways scrolling");

  // An offer to the table: a wood for an ore; the partner accepts and the active player takes it.
  const wood = () => g().hands[idOf(me)]!.wood;
  const ore = () => g().hands[idOf(me)]!.ore;
  const [woodBefore, oreBefore] = [wood(), ore()];
  await mine.getByRole("tab", { name: "Trade" }).click();
  await mine.getByRole("button", { name: "You give: One more wood" }).click();
  await mine.getByRole("button", { name: "You get: One more ore" }).click();
  await mine.getByRole("button", { name: "Post the offer" }).click();
  check(await eventually(async () => g().offer !== null), "the offer is posted");
  const other = phones.get(partner)!;
  check(await eventually(async () => (await text(other)).toLowerCase().includes(`${me} offers a trade`.toLowerCase())), "the other phones see it");
  check(await eventually(async () => (await text(screen)).toLowerCase().includes(`${me} offers`.toLowerCase())), "...and so does the big screen");
  await other.screenshot({ path: join(shots, "83-harvest-phone-offer.png") });
  check(await fits(other), "the offer fits an iPhone SE");
  await other.getByRole("button", { name: "Accept", exact: true }).click();
  check(await eventually(async () => g().offer?.answers.some((a) => a.answer === "accept") ?? false), `${partner} accepts`);
  await mine.getByRole("button", { name: `Trade with ${partner}` }).click();
  check(await eventually(async () => wood() === woodBefore - 1 && ore() === oreBefore + 1), "the trade goes through: a wood for an ore");
  check(g().offer === null, "...and the offer closes");

  // Building: a road from the build menu, on a glowing edge.
  const roads = () => g().edges.filter((e) => e === idOf(me)).length;
  const roadsBefore = roads();
  await mine.getByRole("tab", { name: "Build" }).click();
  await mine.locator(".hv-build-btn", { hasText: "Road" }).click();
  check(await eventually(async () => (await mine.locator("[data-edge]").count()) > 0), "the build menu lights up where a road can go");
  await mine.locator("[data-edge]").first().click({ force: true });
  await mine.getByRole("button", { name: "Build the road here" }).click();
  check(await eventually(async () => roads() === roadsBefore + 1), "the road is built");
  check(await eventually(async () => (await screen.locator(".event-flash").count()) > 0), "the big screen flashes the news");
  await screen.screenshot({ path: join(shots, "84-harvest-screen-turn.png") });
  await mine.screenshot({ path: join(shots, "85-harvest-phone-built.png"), fullPage: true });
  check(await eventually(async () => (await text(screen, ".hv-players")).includes("road")), "the big screen lists the players' numbers");
  await mine.getByRole("button", { name: "End turn" }).click();
  check(await eventually(async () => active() !== me && g().stage === "roll"), "ending the turn passes it on");

  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
