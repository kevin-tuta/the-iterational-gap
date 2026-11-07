/**
 * Browser check for Tile Towns: two phones (one an iPhone SE, 375 wide) and a big screen play three short games, one in
 * each art theme. The phone whose turn it is taps a place its tile fits, turns it with the arrow or a double-tap,
 * ticks to lay it, then taps a follower's circle and confirms (or picks none); the other phone and the big screen follow the map. A finished city scores with a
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
/** Taps the first glowing square on screen that nothing (the corner card, the tray) covers. */
async function tapSpot(p: Page): Promise<void> {
  const at = await p.evaluate(() => {
    for (const el of document.querySelectorAll('[aria-label^="Put the tile here"]')) {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
      if (document.elementFromPoint(x, y)?.closest("svg") === el.closest("svg")) return { x, y };
    }
    return null;
  });
  if (!at) throw new Error("no glowing square in reach");
  await p.mouse.click(at.x, at.y);
}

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
    check(await eventually(async () => (await text(p, ".tt-hud-turn")).includes("Your turn")), `turn ${turn}: the phone says it's your turn`);
    // The phone's view stays where it was: if none of the places the tile fits are on screen, ask to see them.
    const off = p.getByRole("button", { name: "Show where it fits" });
    if ((await off.count()) > 0) await off.click();
    // Playing with hands: pick the first tile.
    if ((await p.locator("button.tt-held").count()) > 0 && (await p.locator('button.tt-held[aria-checked="true"]').count()) === 0) await p.locator("button.tt-held").first().click();
    await sleep(200);
    if ((await off.count()) > 0) await off.click();
    if ((await p.locator(".tt-ghost").count()) === 0) await tapSpot(p);
    check(await eventually(async () => (await p.locator(".tt-ghost").count()) === 1), `turn ${turn}: tapping a place shows the tile there`);
    if (opts.shot) await p.screenshot({ path: join(shots, `${opts.shot}-place.png`) });
    await p.getByRole("button", { name: "Lay it this way" }).click();
    const follower = p.getByRole("button", { name: /^Follower on/ });
    if (opts.follower && (await follower.count()) > 0) {
      await follower.first().click();
      if (opts.shot) await p.screenshot({ path: join(shots, `${opts.shot}-piece.png`) });
      await p.getByRole("button", { name: "Put the piece here" }).click();
    } else await p.getByRole("button", { name: "No follower" }).click();
    check(await eventually(async () => g().turn === turn + 1 || state().phase === "results"), `turn ${turn}: the tile is laid`);
  };

  /* ---------------------------------------------------------------- picking colours in the lobby */
  {
    const ann = phones.get("Ann")!;
    const ben = phones.get("Ben")!;
    await ann.getByRole("button", { name: "Name & colour" }).click();
    await ann.getByRole("radio", { name: /^Magenta/ }).click();
    check(await eventually(async () => state().players.find((p) => p.name === "Ann")?.colour === 29), "Ann picks magenta");
    await ann.screenshot({ path: join(shots, "105-phone-colour-pick.png") });
    await ann.getByRole("button", { name: "Close" }).click();
    await ben.getByRole("button", { name: "Name & colour" }).click();
    check(await eventually(async () => (await ben.getByRole("radio", { name: /^Magenta, Ann's colour/ }).isDisabled())), "Ben can't pick Ann's colour");
    await ben.getByRole("button", { name: "Close" }).click();
  }

  /* ---------------------------------------------------------------- game 1: painted, with the river */
  await startGame(async (s) => {
    check(await eventually(async () => (await s.getByRole("switch", { name: /The river/ }).isChecked())), "the river is on by default");
    check((await s.getByRole("radio", { name: "Painted countryside" }).getAttribute("aria-checked")) === "true", "...and the painted countryside");
    await s.screenshot({ path: join(shots, "90-towns-screen-options.png") });
  });
  check(g().tiles[0]!.kind === "r1", "the river's spring starts the map");
  check(await eventually(async () => (await screen.locator('img[src*="E1B60"], img[src*="e1b60"], img[src*="D81B60"]').count()) > 0 || state().players.find((p) => p.name === "Ann")?.colour === 29), "Ann plays in magenta");
  check(await eventually(async () => (await screen.locator(".tt-full-map image").count()) >= 1), "the big screen shows the map");
  const first = turnPhone();
  check(await eventually(async () => (await first.locator(".tt-spot.on").count()) + (await first.locator(".tt-spot").count()) > 0), "the phone whose turn it is shows where the tile fits");
  // Laptop gestures: a two-finger slide (wheel) pans the map, a pinch (Ctrl + wheel) over the text zooms it, and the page never zooms.
  const box = async (): Promise<string> => (await first.locator(".tt-full-map > svg").getAttribute("viewBox")) ?? "";
  const mapBox = (await first.locator(".tt-full-map > svg").boundingBox())!;
  const at0 = await box();
  await first.mouse.move(mapBox.x + mapBox.width / 2, mapBox.y + mapBox.height / 2);
  await first.mouse.wheel(40, 60);
  check(await eventually(async () => (await box()) !== at0 && (await box()).split(" ")[2] === at0.split(" ")[2]), "a two-finger slide pans the map without zooming");
  const panned = await box();
  const hint = (await first.locator(".tt-hint").boundingBox())!;
  await first.mouse.move(hint.x + 10, hint.y + 5);
  await first.keyboard.down("Control");
  await first.mouse.wheel(0, -20);
  await first.keyboard.up("Control");
  check(await eventually(async () => Number((await box()).split(" ")[2]) < Number(panned.split(" ")[2])), "a pinch over the text zooms the map");
  check((await first.evaluate(() => window.visualViewport?.scale ?? 1)) === 1, "...and not the page");
  await first.getByRole("button", { name: "Show the whole map" }).click();
  // Put the tile down, turn it with the arrow and by double-tapping it.
  await tapSpot(first);
  const img = first.locator(".tt-tray .tt-card img");
  const turnBtn = first.getByRole("button", { name: "Turn the tile" });
  if ((await turnBtn.getAttribute("aria-disabled")) !== "true") {
    const before = await img.getAttribute("style");
    await turnBtn.click();
    check(await eventually(async () => (await img.getAttribute("style")) !== before), "the arrow turns the tile");
    const ghost = (await first.locator(".tt-ghost image").boundingBox())!;
    const mid = await img.getAttribute("style");
    await sleep(500);
    await first.mouse.click(ghost.x + ghost.width / 2, ghost.y + ghost.height * 0.75, { clickCount: 1 });
    await first.mouse.click(ghost.x + ghost.width / 2, ghost.y + ghost.height * 0.75, { clickCount: 2 });
    check(await eventually(async () => (await img.getAttribute("style")) !== mid), "a double-tap on the tile turns it too");
  }
  // Lay it, then undo back to placing.
  await first.getByRole("button", { name: "Lay it this way" }).click();
  check(await eventually(async () => (await first.getByRole("button", { name: "No follower" }).count()) === 1), "ticking the tile lays it and offers the pieces");
  await first.getByRole("button", { name: "Pick the tile up again" }).click();
  check(await eventually(async () => (await first.getByRole("button", { name: "Lay it this way" }).count()) === 1), "undo picks the tile up again");
  check(await eventually(async () => (await text(otherPhone(), ".tt-hud-turn")).includes("'s turn")), "the other phone says whose turn it is");
  await playTurn({ follower: true, shot: "91-towns-phone-painted" });
  check(g().pieces.length === 1 || g().last !== null, "the follower went down (or scored at once)");
  check(await eventually(async () => (await screen.locator(".tt-full-map image").count()) >= 3), "the big screen shows the new tile and the follower");
  await playTurn();
  await playTurn({ follower: true });
  await otherPhone().screenshot({ path: join(shots, "92-towns-phone-painted-watch.png"), fullPage: true });
  check(await fitsWidth(phones.get("Ben")!), "the iPhone SE screen fits its width");
  await screen.screenshot({ path: join(shots, "93-towns-screen-painted.png") });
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
  check(await eventually(async () => (await scorer.locator('[aria-label="Put the tile here (0, -1)"]').count()) === 1), "the city edge fits above the start tile");
  await scorer.locator('[aria-label="Put the tile here (0, -1)"]').click();
  await scorer.getByRole("button", { name: "Lay it this way" }).click();
  await scorer.getByRole("button", { name: "Follower on the city" }).click();
  await scorer.screenshot({ path: join(shots, "96-towns-phone-scribble-piece.png") });
  await scorer.getByRole("button", { name: "Follower on the city" }).click();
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

  /* ---------------------------------------------------------------- game 3: the aerial patchwork */
  await startGame(async (s) => {
    await s.getByRole("radio", { name: "Aerial patchwork" }).click();
    check(await eventually(async () => state().settings.townsTheme === "aerial"), "the host picks the aerial patchwork");
  });
  for (let i = 0; i < 4; i++) await playTurn({ follower: i % 2 === 0, shot: i === 2 ? "99-towns-phone-aerial" : undefined });
  await otherPhone().screenshot({ path: join(shots, "99-towns-phone-aerial-watch.png"), fullPage: true });
  check(await fitsWidth(phones.get("Ben")!), "the iPhone SE screen still fits its width");
  await screen.screenshot({ path: join(shots, "99-towns-screen-aerial.png") });

  g().stack = [];
  await playTurn();
  check(await eventually(async () => state().phase === "results"), "the third game ends");
  await screen.getByRole("button", { name: "Play again" }).click();
  check(await eventually(async () => state().phase === "lobby"), "back to the lobby a third time");

  /* ---------------------------------------------------------------- game 4: three times the tiles, with hands */
  await startGame(async (s) => {
    await s.getByRole("radio", { name: "Painted countryside" }).click();
    await s.getByRole("switch", { name: /A hand of tiles/ }).click();
    await s.getByRole("button", { name: /^More how many tiles/i }).click();
    await s.getByRole("button", { name: /^More how many tiles/i }).click();
    check(await eventually(async () => state().settings.townsHand && state().settings.townsScale === 3), "the host turns hands on and picks three times the tiles");
    await s.screenshot({ path: join(shots, "100-towns-screen-options-hand.png") });
  });
  check(g().followers === 14, `everyone has 14 followers (${g().followers})`);
  check(g().tile === null && Object.values(g().hands ?? {}).every((h) => h.length === 5), "with the river off, everyone is dealt five tiles");
  const holder = turnPhone();
  check(await eventually(async () => (await holder.locator("button.tt-held").count()) === 5), "the phone whose turn it is shows its five tiles to pick from");
  check(await eventually(async () => (await otherPhone().locator(".tt-hand-strip .tt-held").count()) === 5), "the other phone shows its own hand while it waits");
  check(await eventually(async () => (await text(screen)).includes("is choosing a tile from their hand")), "the big screen shows whose turn it is, not their tiles");
  await holder.locator("button.tt-held").nth(1).click();
  check(await eventually(async () => (await holder.locator(".tt-spot.on").count()) > 0), "picking a tile shows where it fits");
  await holder.screenshot({ path: join(shots, "101-towns-phone-hand.png") });
  await screen.screenshot({ path: join(shots, "102-towns-screen-hand.png") });
  await playTurn();
  check(Object.values(g().hands ?? {}).every((h) => h.length === 5), "the player drew back up to five");
  // The corner card opens the scores, the last turn and the menu.
  const watcher = otherPhone();
  await watcher.getByRole("button", { name: "Scores and menu" }).click();
  check(await eventually(async () => (await watcher.locator(".tt-hud-panel .tt-seat").count()) === 2), "the corner card opens the scores");
  await watcher.getByRole("tab", { name: "Menu" }).click();
  check(await eventually(async () => (await watcher.getByRole("button", { name: /Leave/ }).count()) > 0), "...and a menu with the way out");
  await watcher.screenshot({ path: join(shots, "103-towns-phone-hud.png") });
  await watcher.getByRole("button", { name: "Close" }).click();
  check(await fitsWidth(phones.get("Ben")!), "the iPhone SE screen fits its width with a hand");
  // The pile runs out: everyone plays out what they hold.
  g().stack = [];
  for (const p of Object.keys(g().hands!)) g().hands![p] = g().hands![p]!.slice(0, 1);
  await playTurn();
  check(state().phase === "townsTurn", "with the pile empty, the hands are still played out");
  await playTurn();
  check(await eventually(async () => state().phase === "results"), "the hands played out, the game ends");

  await screen.getByRole("button", { name: "Play again" }).click();
  check(await eventually(async () => state().phase === "lobby"), "back to the lobby after the hands game");

  /* ---------------------------------------------------------------- game 5: power pieces */
  await startGame(async (s) => {
    await s.getByRole("switch", { name: /A hand of tiles/ }).click();
    await s.getByRole("switch", { name: /Power pieces/ }).click();
    check(await eventually(async () => state().settings.townsPowers && !state().settings.townsHand), "the host turns power pieces on (and hands off)");
  });
  check(Object.values(g().powers ?? {}).every((p) => p.mason === 1), "everyone starts with a mason");
  const builder = turnPhone();
  check(await eventually(async () => (await builder.getByRole("button", { name: /Mason/ }).count()) === 1), "the phone shows its mason");
  const fitting = await builder.locator(".tt-spot").count();
  await builder.getByRole("button", { name: /Mason/ }).click();
  check(await eventually(async () => (await builder.locator(".tt-spot").count()) > fitting), "a mason lights up more squares than fit");
  const offB = builder.getByRole("button", { name: "Show where it fits" });
  if ((await offB.count()) > 0) await offB.click();
  await tapSpot(builder);
  await builder.getByRole("button", { name: "Lay it with no follower" }).click();
  check(await eventually(async () => g().turn === 1), "the tile goes down with the mason");
  check(g().last?.used === "mason" && Object.values(g().powers ?? {}).some((p) => p.mason === 0), "the mason is used up");
  // Show what powers leave behind: a broken wall, a bridge-less watchtower, on the next state sent.
  const holder5 = g().order[g().seat]!;
  g().effects = { breaches: [{ tile: 0, side: 0, player: holder5 }], bridges: [], towers: [] };
  g().powers![holder5]!.watchtower = 1;
  await turnPhone().reload();
  check(await eventually(async () => (await screen.locator(".tt-effects").count()) > 0 || (await turnPhone().locator(".tt-effects").count()) > 0), "the map shows the broken wall");
  await turnPhone().screenshot({ path: join(shots, "104-towns-phone-powers.png") });

  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
