/**
 * Browser check for Tile Towns: two phones (one an iPhone SE, 375 wide) and a big screen play three short games, one in
 * each art theme. The phone whose turn it is turns its tile, taps a place it fits on the map, picks a follower
 * or none and lays it; the other phone and the big screen follow the map. A finished city scores with a
 * banner on the big screen, and running the tiles out shows the final scores.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:towns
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

const CODE = "TOWN";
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
const fitsWidth = (p: Page): Promise<boolean> => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

try {
  await fetch(`${origin}/api/host/rooms`, { method: "POST" });
  const state = () => rooms.get(CODE)!.room.state;
  const g = () => state().towns!;
  const screen = await open({ viewport: { width: 1600, height: 900 } }, `${origin}/screen/${CODE}`);
  const phones = new Map<string, Page>();
  for (const [name, device] of [["Ann", devices["iPhone 13"]], ["Ben", devices["iPhone SE (3rd gen)"]]] as const) {
    const p = await open({ ...device }, `${origin}/${CODE}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join room" }).click();
    phones.set(name, p);
  }
  const idOf = (name: string): string => state().players.find((p) => p.name === name)!.id;
  const turnPhone = (): Page => [...phones.entries()].find(([n]) => idOf(n) === g().order[g().seat])![1];
  const otherPhone = (): Page => [...phones.entries()].find(([n]) => idOf(n) !== g().order[g().seat])![1];

  /** Votes, sets the options on the big screen and starts a game. */
  const startGame = async (setup: (s: Page) => Promise<void>): Promise<void> => {
    // Back from a game the lobby is still settling, so a tap can miss: tap until the room has the vote.
    for (const [name, p] of phones)
      await eventually(async () => {
        if (state().votes?.[idOf(name)] === "towns") return true;
        await p.getByRole("button", { name: "Vote for Tile Towns" }).click({ timeout: 1500 });
        return false;
      }, 10_000);
    check(await eventually(async () => (await text(screen)).includes("Next up: Tile Towns")), "both phones vote for Tile Towns");
    await screen.getByRole("button", { name: "Next: game options" }).click();
    await setup(screen);
    await screen.getByRole("button", { name: "Start game" }).click();
    check(await eventually(async () => state().phase === "townsTurn"), "the game starts");
  };

  /** The phone whose turn it is lays its tile in the first place it fits, with a follower if asked and there is one. */
  const playTurn = async (opts: { follower?: boolean; shot?: string } = {}): Promise<void> => {
    const p = turnPhone();
    const turn = g().turn;
    check(await eventually(async () => (await text(p, ".game-title")).includes("Your turn")), `turn ${turn}: the phone says it's your turn`);
    const on = p.locator('[aria-label^="Lay the tile here"]');
    if ((await on.count()) > 0) await on.first().click();
    else await p.locator('[aria-label^="Fits here turned another way"]').first().click();
    check(await eventually(async () => (await p.locator(".tt-ghost").count()) === 1), `turn ${turn}: tapping a place shows the tile there`);
    if (opts.shot) await p.screenshot({ path: join(shots, `${opts.shot}-place.png`) });
    await p.getByRole("button", { name: "Next: a follower" }).click();
    const follower = p.getByRole("radio", { name: /^Follower on/ });
    if (opts.follower && (await follower.count()) > 0) await follower.first().click();
    else await p.getByRole("radio", { name: "No follower" }).click();
    if (opts.shot) await p.screenshot({ path: join(shots, `${opts.shot}-piece.png`) });
    await p.getByRole("button", { name: "Lay the tile" }).click();
    check(await eventually(async () => g().turn === turn + 1 || state().phase === "results"), `turn ${turn}: the tile is laid`);
  };

  /* ---------------------------------------------------------------- game 1: classic, with the river */
  await startGame(async (s) => {
    check(await eventually(async () => (await s.getByRole("switch", { name: /The river/ }).isChecked())), "the river is on by default");
    check((await s.getByRole("radio", { name: "Classic" }).getAttribute("aria-checked")) === "true", "...and the classic art");
    await s.screenshot({ path: join(shots, "90-towns-screen-options.png") });
  });
  check(g().tiles[0]!.kind === "r1", "the river's spring starts the map");
  check(await eventually(async () => (await screen.locator(".tt-big-map image").count()) >= 1), "the big screen shows the map");
  const first = turnPhone();
  check(await eventually(async () => (await first.locator(".tt-spot.on").count()) + (await first.locator(".tt-spot").count()) > 0), "the phone whose turn it is shows where the tile fits");
  const img = first.locator(".tt-drawn .tt-card img");
  const before = await img.getAttribute("style");
  await first.getByRole("button", { name: "Turn the tile" }).click();
  check(await eventually(async () => (await img.getAttribute("style")) !== before), "the tile turns");
  check(await eventually(async () => (await text(otherPhone(), ".game-title")).includes("'s turn")), "the other phone says whose turn it is");
  await playTurn({ follower: true, shot: "91-towns-phone-classic" });
  check(g().pieces.length === 1 || g().last !== null, "the follower went down (or scored at once)");
  check(await eventually(async () => (await screen.locator(".tt-big-map image").count()) >= 3), "the big screen shows the new tile and the follower");
  await playTurn();
  await playTurn({ follower: true });
  await otherPhone().screenshot({ path: join(shots, "92-towns-phone-classic-watch.png"), fullPage: true });
  check(await fitsWidth(phones.get("Ben")!), "the iPhone SE screen fits its width");
  await screen.screenshot({ path: join(shots, "93-towns-screen-classic.png") });
  // Run the tiles out: the next tile laid is the last.
  g().stack = [];
  await playTurn();
  check(await eventually(async () => state().phase === "results"), "with the tiles gone the game is over");
  check(await eventually(async () => (await text(screen)).includes("Play again")), "the big screen shows the final scores");
  check(await eventually(async () => (await text(phones.get("Ann")!)).toLowerCase().includes("the tiles are all laid")), "...and so do the phones");
  await screen.screenshot({ path: join(shots, "94-towns-screen-results.png") });
  await phones.get("Ben")!.screenshot({ path: join(shots, "95-towns-phone-results.png"), fullPage: true });
  await screen.getByRole("button", { name: "Play again" }).click();
  check(await eventually(async () => state().phase === "lobby"), "back to the lobby");

  /* ---------------------------------------------------------------- game 2: scribbles, no river, a city scored */
  await startGame(async (s) => {
    await s.getByRole("radio", { name: "Children's scribbles" }).click();
    await s.getByRole("switch", { name: /The river/ }).click();
    check(await eventually(async () => state().settings.townsTheme === "scribble" && !state().settings.townsRiver), "the host picks the scribbles and turns the river off");
  });
  check(g().tiles[0]!.kind === "D", "the start tile starts the map");
  // Deal the first player a city edge, and bring their phone up to date: it finishes the start tile's city.
  g().tile = "E";
  const scorer = turnPhone();
  await scorer.reload();
  check(await eventually(async () => (await scorer.locator('[aria-label="Lay the tile here (0, -1)"], [aria-label="Fits here turned another way (0, -1)"]').count()) === 1), "the city edge fits above the start tile");
  await scorer.locator('[aria-label="Lay the tile here (0, -1)"], [aria-label="Fits here turned another way (0, -1)"]').click();
  await scorer.getByRole("button", { name: "Next: a follower" }).click();
  await scorer.getByRole("radio", { name: "Follower on the city" }).click();
  await scorer.screenshot({ path: join(shots, "96-towns-phone-scribble-piece.png") });
  await scorer.getByRole("button", { name: "Lay the tile" }).click();
  check(await eventually(async () => (await screen.locator(".event-flash").count()) > 0 && (await text(screen, ".event-flash")).includes("4 for a finished city")), "the big screen calls out the finished city");
  const scorerName = state().players.find((p) => p.id === g().order[(g().seat + 1) % 2])!.name;
  check(g().scores[idOf(scorerName)] === 4, `the city scores 4 (${g().scores[idOf(scorerName)]})`);
  await screen.screenshot({ path: join(shots, "97-towns-screen-scribble.png") });
  await playTurn({ follower: true, shot: "98-towns-phone-scribble" });
  await playTurn();
  g().stack = [];
  await playTurn();
  check(await eventually(async () => state().phase === "results"), "the second game ends");
  await screen.getByRole("button", { name: "Play again" }).click();
  check(await eventually(async () => state().phase === "lobby"), "back to the lobby again");

  /* ---------------------------------------------------------------- game 3: the Da Vinci sketchbook */
  await startGame(async (s) => {
    await s.getByRole("radio", { name: "Da Vinci sketchbook" }).click();
    check(await eventually(async () => state().settings.townsTheme === "davinci"), "the host picks the sketchbook");
  });
  for (let i = 0; i < 4; i++) await playTurn({ follower: i % 2 === 0, shot: i === 2 ? "99-towns-phone-davinci" : undefined });
  await otherPhone().screenshot({ path: join(shots, "99-towns-phone-davinci-watch.png"), fullPage: true });
  check(await fitsWidth(phones.get("Ben")!), "the iPhone SE screen still fits its width");
  await screen.screenshot({ path: join(shots, "99-towns-screen-davinci.png") });

  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
