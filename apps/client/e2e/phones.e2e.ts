/**
 * Browser check on phones: a game of Patchwork against three bots on each phone below, from the home page
 * to the first sheet's score, then a round of Pinpoint, looking at what goes wrong on small screens (things
 * off the edge, buttons too small to tap, a drawing screen that doesn't draw, a map that doesn't open).
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:phones
 *
 * iPhones run in WebKit, the engine behind Safari on iOS; Android runs in Chromium. Each has the phone's
 * screen size, pixel density and user agent. These are not real phones: the on-screen keyboard, the notch
 * and home bar, and Safari putting a tab to sleep are not covered. Strokes are drawn with mouse events.
 *
 * Runs against the real room logic (see backend.ts). Screenshots land in apps/client/e2e/shots/phones/.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, webkit, type Browser, type Page } from "playwright";
import { startBackend } from "./backend.js";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "shots", "phones");
mkdirSync(shots, { recursive: true });

/** The phones to check: a current iPhone upright and sideways, the smallest iPhone still around, and an Android. */
const PHONES = [
  { id: "iphone-15", device: "iPhone 15" },
  { id: "iphone-15-landscape", device: "iPhone 15 landscape" },
  { id: "iphone-se", device: "iPhone SE" },
  { id: "pixel-7", device: "Pixel 7" },
] as const;
/** The smallest side a tap target should have (Apple's guideline; Android's is 48dp, close enough). */
const MIN_TAP = 44;

let failed = 0;
const check = (who: string, ok: boolean, what: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} [${who}] ${what}`);
  if (!ok) failed++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const eventually = async (fn: () => Promise<boolean>, ms = 8000): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await sleep(80);
  }
  return false;
};

const backend = await startBackend({ codes: ["PHAA", "PHAB", "PHAC", "PHAD", "PHAE", "PHAF", "PHAG", "PHAH"] });
const { origin, rooms, wire } = backend;
const browsers: Record<string, Browser> = { webkit: await webkit.launch(), chromium: await chromium.launch() };

/** True when nothing makes the page wider than the screen. */
const fitsWidth = (p: Page): Promise<boolean> => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

/** True when every match of `selector` that is showing lies wholly on screen. */
const onScreen = (p: Page, selector: string): Promise<boolean> =>
  p.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel)].filter((e) => (e as HTMLElement).offsetParent !== null);
    return els.length > 0 && els.every((e) => {
      const r = e.getBoundingClientRect();
      return r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1;
    });
  }, selector);

/** The smaller side, in CSS pixels, of the smallest showing match of `selector`. */
const smallestSide = (p: Page, selector: string): Promise<number> =>
  p.evaluate((sel) => {
    const sides = [...document.querySelectorAll(sel)].filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height));
    return sides.length ? Math.min(...sides) : 0;
  }, selector);

/** A few strokes across the paper, corner to corner so they reach the square's edges. */
async function scribble(p: Page): Promise<void> {
  const box = await p.locator(".dw .dtg-paper").boundingBox();
  if (!box) throw new Error("no paper");
  const strokes: [number, number][][] = [
    [[0.03, 0.2], [0.5, 0.45], [0.97, 0.3]],
    [[0.4, 0.03], [0.55, 0.5], [0.45, 0.97]],
    [[0.3, 0.6], [0.5, 0.75], [0.7, 0.6]],
  ];
  for (const s of strokes) {
    await p.mouse.move(box.x + box.width * s[0]![0], box.y + box.height * s[0]![1]);
    await p.mouse.down();
    for (const [fx, fy] of s.slice(1)) await p.mouse.move(box.x + box.width * fx, box.y + box.height * fy, { steps: 6 });
    await p.mouse.up();
  }
}

async function play(phone: (typeof PHONES)[number], errors: string[]): Promise<void> {
  const who = phone.id;
  const device = devices[phone.device]!;
  const ctx = await browsers[device.defaultBrowserType]!.newContext({ ...device });
  await wire(ctx);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`[${who}] ${e.message}`));
  p.on("console", (m) => {
    // Fonts are blocked on purpose in these checks.
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(`[${who}] ${m.text()}`);
  });
  const shot = (name: string): Promise<unknown> => p.screenshot({ path: join(shots, `${who}-${name}.png`) });
  // The phones start their rooms at the same time, so which code each gets is only known from its address.
  let code = "";
  const state = () => rooms.get(code)!.room.state;

  /* ------------------------------------------------------------ home and lobby */
  await p.goto(origin);
  await p.getByRole("button", { name: "Join" }).waitFor();
  check(who, await fitsWidth(p), "the home page is no wider than the screen");
  await p.getByRole("button", { name: "Host a game" }).click();
  await p.getByRole("button", { name: "Try Patchwork with bots" }).waitFor();
  check(who, await fitsWidth(p), "the host page is no wider than the screen");
  await shot("1-home");
  await p.getByRole("button", { name: "Try Patchwork with bots" }).click();
  await p.waitForURL(/\/[A-Z]{4}\?game=patch&bots=3$/);
  code = new URL(p.url()).pathname.slice(1);
  await p.getByLabel("Your name").fill("Kevin");
  await p.getByRole("button", { name: "Join room" }).click();
  check(who, await eventually(async () => (await p.locator(".tag.bot").count()) === 3), "three bots join the lobby");
  check(who, await fitsWidth(p), "the lobby is no wider than the screen");
  check(who, (await p.getByRole("button", { name: "Next: game options" }).boundingBox())!.height >= MIN_TAP, `The button to the options is at least ${MIN_TAP}px to tap`);
  // Four squares a sheet keeps this check short; the default is six.
  state().settings.patchGrid = "2x2";
  await p.getByRole("button", { name: "Next: game options" }).click();
  await p.getByRole("button", { name: "Start game" }).click();

  /* ------------------------------------------------------------ the prompt */
  await p.getByRole("button", { name: "Give me one" }).waitFor();
  check(who, await fitsWidth(p), "the prompt screen is no wider than the screen");
  await shot("2-prompt");
  await p.getByLabel("Write a prompt").fill("A cat surfing a pizza");
  await p.getByRole("button", { name: "Send my prompt" }).click();
  const me = state().players.find((x) => !x.bot)!.id;

  /* ------------------------------------------------------------ drawing turns */
  let sawEdge = false;
  let firstPaper = 0;
  for (let turn = 0; turn < 4; turn++) {
    const ready = await eventually(async () => state().phase === "patchDraw" && state().patch!.turn === turn && (await p.locator(".dw .dtg-paper").count()) > 0, 20_000);
    check(who, ready, `turn ${turn + 1}: the drawing screen opens`);
    if (!ready) return;
    await sleep(400); // let the layout settle
    const job = state().patch!.jobs[me]!;
    const edges = await p.locator(".dw .peek-strip").count();
    if (turn === 0) {
      check(who, (await p.locator(".dw .hdr .prompt").innerText()) === "A cat surfing a pizza", "the first square is on your own sheet");
      check(who, await onScreen(p, ".dw .dtg-paper"), "the whole paper is on screen");
      firstPaper = (await p.locator(".dw .dtg-paper").boundingBox())!.width;
      check(who, firstPaper >= 240, "the paper is at least 240px wide");
      check(who, await onScreen(p, ".dw .done"), "Done is on screen");
      check(who, (await smallestSide(p, ".dw .done")) >= MIN_TAP, `Done is at least ${MIN_TAP}px to tap`);
      check(who, (await p.locator(".dw .pmap i").count()) === 4 && (await p.locator(".dw .pmap i.me").count()) === 1, "the sheet plan shows four squares with yours marked");
      check(who, (await p.locator(".dw .frames").evaluate((e) => getComputedStyle(e).display)) === "none", "the animation frames are hidden");
      check(who, edges === 0, "a blank sheet has no edges to show");
      // The hint is for a phone on its side whose browser bars leave the paper well short of what upright would give.
      const sideways = device.viewport.width > device.viewport.height;
      const cramped = sideways && firstPaper < (await p.evaluate(() => Math.min(window.screen.width, window.screen.height))) * 0.85;
      const hinted = await eventually(async () => (await p.locator(".dw .dtoast").innerText()).includes("upright"), 2500);
      check(who, hinted === cramped, cramped ? "a hint says upright gives a bigger canvas" : "there is no hint to turn the phone");
      await scribble(p);
      await shot("3-draw-own");
    } else {
      // Bots doodle near the middle of a square, so a neighbour may be drawn and still show nothing here.
      if (edges > 0 && !sawEdge) {
        sawEdge = true;
        check(who, await onScreen(p, ".dw .peek-strip"), "the neighbours' edges are on screen");
        // (No named helpers in here: the page doesn't have the ones the test runner adds for them.)
        const rects = await p.evaluate(() =>
          [...document.querySelectorAll(".dw .dtg-paper, .dw .peek-strip")].map((e) => ({ what: e.className.replace("peek-strip peek-", ""), l: Math.round(e.getBoundingClientRect().left), t: Math.round(e.getBoundingClientRect().top), r: Math.round(e.getBoundingClientRect().right), b: Math.round(e.getBoundingClientRect().bottom) })),
        );
        const paper = rects.find((x) => x.what === "dtg-paper")!;
        const beside = rects.filter((x) => x !== paper).every((x) => x.r <= paper.l || x.l >= paper.r || x.b <= paper.t || x.t >= paper.b);
        check(who, beside, `the edges sit beside the paper, not under it (${JSON.stringify(rects)})`);
        // Room is kept only on the sides with an edge: one edge costs at most its own width, and sideways an edge to the left or right costs nothing.
        const withEdges = (await p.locator(".dw .dtg-paper").boundingBox())!.width;
        const sides = rects.filter((x) => x !== paper).map((x) => x.what);
        const across = sides.filter((x) => x === "left" || x === "right").length;
        const down = sides.length - across;
        const lost = device.viewport.width > device.viewport.height ? down : across;
        check(who, withEdges >= (firstPaper / (1 + lost * 0.16)) - 2, `the paper only shrinks for edges on its tight sides (${Math.round(withEdges)}px of ${Math.round(firstPaper)}px, edges: ${sides.join(", ")})`);
        await shot("4-draw-edges");
      }
      await scribble(p);
    }
    await p.locator(".dw .done:visible").click();
    const sheet = state().patch?.sheets[job.sheet];
    check(who, await eventually(async () => sheet?.squares[job.square]?.by === me), `turn ${turn + 1}: the room has the square, with strokes in it`);
  }
  check(who, sawEdge, "a neighbour's edge showed on at least one turn");

  /* ------------------------------------------------------------ the first sheet: reveal, rating, score */
  check(who, await eventually(async () => state().phase === "patchReveal" && (await p.locator(".pw-sheet .pw-drawing").count()) === 4, 20_000), "the reveal shows the first sheet's four squares");
  check(who, await fitsWidth(p), "the sheet is no wider than the screen");
  await sleep(4000); // part-way through the time-lapses
  await shot("5-reveal");
  check(who, await eventually(async () => state().phase === "patchVote", 20_000), "the rating opens after the time-lapses");
  const mine = state().patch!.sheets[state().patch!.reveal!.order[0]!]!.author === me;
  if (mine) {
    check(who, await eventually(async () => (await p.locator("body").innerText()).includes("your prompt")), "your own prompt can't be rated");
  } else {
    await p.getByRole("radio", { name: "4 stars" }).waitFor();
    check(who, (await smallestSide(p, ".pw-rate-btn")) >= 40, "the stars are at least 40px to tap");
    await p.getByRole("radio", { name: "4 stars" }).scrollIntoViewIfNeeded();
    await shot("6-rate");
    await p.getByRole("radio", { name: "4 stars" }).click();
    check(who, await eventually(async () => state().patch?.reveal?.votes[me] === 4 || state().phase === "patchScore"), "tapping four stars rates it");
  }
  check(who, await eventually(async () => state().phase === "patchScore" && (await p.locator(".pw-artist").count()) === 4, 30_000), "the score shows who drew each square");
  check(who, await eventually(async () => (await p.getByRole("button", { name: "Next sheet" }).count()) === 1), "the host gets Next sheet");
  check(who, await fitsWidth(p), "the score is no wider than the screen");
  await shot("7-score");

  /* ------------------------------------------------------------ Pinpoint: one place, from the prompt to the answer */
  await p.goto(`${origin}/host`);
  await p.getByRole("button", { name: "Try Pinpoint with bots" }).click();
  await p.waitForURL(/\/[A-Z]{4}\?game=map&bots=3$/);
  code = new URL(p.url()).pathname.slice(1);
  // A second room on the same device: the name is known, so there is no name form.
  check(who, await eventually(async () => (await p.locator(".tag.bot").count()) === 3), "Pinpoint: three bots join the lobby, without asking for the name again");
  check(who, (await p.locator(".player-name").allInnerTexts()).includes("Kevin"), "Pinpoint: the player has the name this device used last");
  await p.getByRole("button", { name: "Next: game options" }).click();
  await p.getByRole("button", { name: "Start game" }).click();
  check(who, await eventually(async () => (await p.locator(".map-prompt.big .map-title, .map-prompt.big .map-image").count()) === 1, 4000), "Pinpoint: the place to find (its name, or a flag) shows on its own first");
  await shot("8-map-prompt");
  check(who, await eventually(async () => (await p.locator(".map-box canvas").count()) === 1 && (await p.locator(".map-loading").count()) === 0, 10_000), "Pinpoint: the map opens with the outlines drawn");
  check(who, await fitsWidth(p), "Pinpoint: the map screen is no wider than the screen");
  check(who, await onScreen(p, ".map-box"), "Pinpoint: the whole map is on screen");
  check(who, await onScreen(p, ".map-foot .btn"), "Pinpoint: the button to hand the pin in is on screen");
  check(who, (await smallestSide(p, ".wm-zoom")) >= MIN_TAP, `Pinpoint: the zoom buttons are at least ${MIN_TAP}px to tap`);
  check(who, await p.locator(".map-foot .btn").isDisabled(), "Pinpoint: there is nothing to hand in before a pin is dropped");
  // Land is drawn: the middle of the opening map is not all sea.
  const land = await p.locator(".map-box canvas").evaluate((c) => {
    const canvas = c as HTMLCanvasElement;
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let light = 0;
    for (let i = 0; i < data.length; i += 4 * 97) if (data[i]! > 200) light++;
    return light;
  });
  check(who, land > 50, "Pinpoint: there is land on the map");
  await p.getByRole("button", { name: "Zoom in" }).click();
  const box = (await p.locator(".map-box canvas").boundingBox())!;
  await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.45);
  check(who, await eventually(async () => !(await p.locator(".map-foot .btn").isDisabled())), "Pinpoint: a tap on the map drops a pin");
  await shot("9-map-pin");
  const player = state().players.find((x) => !x.bot)!.id;
  await p.getByRole("button", { name: "Drop my pin here" }).click();
  check(who, await eventually(async () => player in (state().map?.guesses ?? {})), "Pinpoint: the room has the pin");
  check(who, await eventually(async () => state().phase === "mapReveal" && (await p.locator(".map-guess").count()) === 4, 30_000), "Pinpoint: the answer shows all four pins");
  check(who, await fitsWidth(p), "Pinpoint: the answer is no wider than the screen");
  await sleep(6500); // let the map finish flying to the answer
  await shot("10-map-answer");
  await ctx.close();
}

const errors: string[] = [];
try {
  // Each phone has its own room, so they play at the same time.
  const results = await Promise.allSettled(PHONES.map((phone) => play(phone, errors)));
  results.forEach((r, i) => {
    if (r.status === "rejected") check(PHONES[i]!.id, false, `the game ran through (${String(r.reason).split("\n")[0]})`);
  });
  check("all", errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await Promise.all(Object.values(browsers).map((b) => b.close()));
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
