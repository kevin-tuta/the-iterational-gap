/**
 * Browser check for Cover Names: four phones and a big screen pick teams and play a few turns, looking at
 * what must hold for the game to work at a table: only spymasters see the key, a clue reaches every
 * screen, a quick tap picks nothing and a held word does, and the key comes out when the game is over.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:codes
 *
 * Runs against the real room logic (see backend.ts). Screenshots land in apps/client/e2e/shots/.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type Page } from "playwright";
import { CODES, otherTeam, type CodesKind } from "@dtg/protocol";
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

const CODE = "CDNA";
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
  const g = () => state().codes!;
  const screen = await open({ viewport: { width: 1600, height: 900 } }, `${origin}/screen/${CODE}`);
  const phones = new Map<string, Page>();
  for (const name of ["Ann", "Ben", "Cy", "Dee"]) {
    const p = await open({ ...devices["iPhone 13"] }, `${origin}/${CODE}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join room" }).click();
    phones.set(name, p);
  }
  const nameOf = (id: string | null): string => state().players.find((p) => p.id === id)!.name;
  const phoneOf = (id: string | null): Page => phones.get(nameOf(id))!;

  /* ------------------------------------------------------------ teams */
  await screen.getByRole("button", { name: "Play Cover Names next" }).click();
  check(await eventually(async () => (await text(screen)).includes("Next up: Cover Names")), "the big screen picks Cover Names");
  check(!(await screen.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)), "the big-screen lobby still fits with ten games in the menu");
  await screen.getByRole("button", { name: "Next: game options" }).click();
  await screen.getByRole("button", { name: "Start game" }).click();
  check(await eventually(async () => state().phase === "codesTeams" && (await screen.locator(".cn-team li .tag").count()) === 2), "teams are dealt, each with a spymaster");
  check((await screen.locator(".cn-team.red .cn-members .avatar").count()) === 2 && (await screen.locator(".cn-team.blue .cn-members .avatar").count()) === 2, "two players a side");
  await screen.screenshot({ path: join(shots, "50-codes-screen-teams.png") });
  // A guesser changes sides and back: the start button follows.
  const mover = phoneOf(Object.keys(g().teams).find((p) => g().teams[p] === "red" && g().spymaster.red !== p)!);
  await mover.getByRole("button", { name: "Join Blue" }).click();
  check(await eventually(async () => await screen.getByRole("button", { name: "Start", exact: true }).isDisabled()), "with red down to its spymaster, Start is off");
  await mover.screenshot({ path: join(shots, "51-codes-phone-teams.png") });
  await mover.getByRole("button", { name: "Join Red" }).click();
  check(await eventually(async () => !(await screen.getByRole("button", { name: "Start", exact: true }).isDisabled())), "back on red, Start is on again");
  await screen.getByRole("button", { name: "Start", exact: true }).click();
  check(await eventually(async () => state().phase === "codes" && (await screen.locator(".cn-card").count()) === CODES.size), "play starts with 25 words on the big screen");

  /* ------------------------------------------------------------ who sees what */
  const team = g().turn;
  const spy = phoneOf(g().spymaster[team]);
  const guesser = phoneOf(Object.keys(g().teams).find((p) => g().teams[p] === team && g().spymaster[team] !== p)!);
  const otherGuesser = phoneOf(Object.keys(g().teams).find((p) => g().teams[p] !== team && g().spymaster[otherTeam(team)] !== p)!);
  const cardOf = (kind: CodesKind, nth = 0): number => g().key.map((k, i) => (k === kind && !g().shown[i] ? i : -1)).filter((i) => i >= 0)[nth]!;
  check(await eventually(async () => (await spy.locator(".cn-card.key").count()) === CODES.size), "the spymaster's phone shows what every word is");
  check((await spy.locator(`.cn-card.key.${team}`).count()) === CODES.first && (await spy.locator(".cn-card.key.assassin").count()) === 1, "...nine for the team that goes first, and one assassin");
  check((await guesser.locator(".cn-card.key").count()) === 0 && (await screen.locator(".cn-card.key").count()) === 0, "a guesser's phone and the big screen show none of it");
  check(await spy.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "the table is no wider than the phone");
  check((await spy.locator(".cn-card").first().boundingBox())!.height >= 44, "a word is at least 44px tall to hold");
  await spy.screenshot({ path: join(shots, "52-codes-phone-spymaster.png") });

  /* ------------------------------------------------------------ a clue */
  check((await guesser.locator("button.cn-card").count()) === 0, "nobody can pick before the clue");
  await spy.getByLabel("One word").fill("two words");
  check(await spy.getByRole("button", { name: "Give the clue" }).isDisabled(), "two words are not a clue");
  await spy.getByLabel("One word").fill(g().words[cardOf(team)]!);
  check(await spy.getByRole("button", { name: "Give the clue" }).isDisabled(), "nor is a word on the table");
  await spy.getByLabel("One word").fill("zebra");
  await spy.getByLabel("How many words it points at").selectOption("2");
  await spy.getByRole("button", { name: "Give the clue" }).click();
  check(await eventually(async () => (await text(screen, ".cn-clue")).includes("ZEBRA · 2")), "the clue shows on the big screen");
  check(await eventually(async () => (await text(guesser, ".cn-clue")).includes("ZEBRA · 2")), "...and on the guesser's phone");
  check((await otherGuesser.locator("button.cn-card").count()) === 0, "the other team can't pick");

  /* ------------------------------------------------------------ hold to pick */
  const own = cardOf(team);
  const target = guesser.locator(".cn-card").nth(own);
  await target.click();
  await sleep(500);
  check(!g().shown[own], "a quick tap picks nothing");
  const box = (await target.boundingBox())!;
  await guesser.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await guesser.mouse.down();
  await sleep(350);
  check(await target.evaluate((el) => el.classList.contains("holding")), "holding a word starts it filling");
  await guesser.screenshot({ path: join(shots, "53-codes-phone-holding.png") });
  await guesser.mouse.up();
  await sleep(700);
  check(!g().shown[own], "letting go early picks nothing");
  await guesser.mouse.down();
  await sleep(CODES.holdMs + 250);
  await guesser.mouse.up();
  check(await eventually(async () => g().shown[own] === true), "holding it for a moment picks it");
  check(await eventually(async () => await screen.locator(".cn-card").nth(own).evaluate((el, t) => el.classList.contains("up") && el.classList.contains(t), team)), "the word turns the team's colour on the big screen");
  check(await eventually(async () => (await text(screen, `.cn-count.${team}`)).startsWith(String(CODES.first - 1))), "...and the team has eight left to find");
  await screen.screenshot({ path: join(shots, "54-codes-screen-play.png") });
  check(!(await guesser.getByRole("button", { name: "End our turn" }).isDisabled()), "after a pick the team can end its turn");

  /* ------------------------------------------------------------ the assassin */
  const killer = guesser.locator(".cn-card").nth(cardOf("assassin"));
  const kb = (await killer.boundingBox())!;
  await guesser.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2);
  await guesser.mouse.down();
  await sleep(CODES.holdMs + 250);
  await guesser.mouse.up();
  check(await eventually(async () => state().phase === "results"), "picking the assassin ends the game");
  check(await eventually(async () => (await text(screen, ".cn-headline")).includes(`${otherTeam(team) === "red" ? "Red" : "Blue"} team wins`)), "the big screen says the other team wins");
  check(await eventually(async () => (await screen.locator(".cn-card.key, .cn-card.up").count()) === CODES.size), "...and shows what every word was");
  check((await text(guesser)).includes("Your team lost") && (await text(otherGuesser)).includes("Your team won"), "each phone says whether its team won");
  await screen.screenshot({ path: join(shots, "55-codes-screen-over.png") });
  await screen.getByRole("button", { name: "Play again" }).click();
  check(await eventually(async () => state().phase === "lobby"), "the big screen takes everyone back to the lobby");

  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
