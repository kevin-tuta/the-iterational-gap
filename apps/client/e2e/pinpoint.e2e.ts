/**
 * Browser check for Pinpoint's clock: a pin that is on the map but was never sent counts when time runs out,
 * from a phone that is awake, one that reloaded after pinning, and one that has gone (a dark screen, no signal).
 *
 *   pnpm client:build && pnpm --filter @dtg/client exec tsx e2e/pinpoint.e2e.ts
 */
import { chromium, devices, type Page } from "playwright";
import { startBackend } from "./backend.js";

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

const CODE = "PNPT";
const { origin, rooms, wire, close } = await startBackend({ codes: [CODE] });
const browser = await chromium.launch();
const errors: string[] = [];

try {
  await fetch(`${origin}/api/host/rooms`, { method: "POST" });
  const state = () => rooms.get(CODE)!.room.state;
  const idOf = (name: string): string => state().players.find((p) => p.name === name)!.id;
  const phones = new Map<string, Page>();
  for (const name of ["Ann", "Ben", "Cy", "Di"]) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"] });
    await wire(ctx);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`${origin}/${CODE}`);
    await p.getByLabel("Your name").fill(name);
    await p.getByRole("button", { name: "Join room" }).click();
    await p.getByText("Players ·").waitFor();
    phones.set(name, p);
  }
  const [ann, ben, cy] = ["Ann", "Ben", "Cy"].map((n) => phones.get(n)!) as [Page, Page, Page];

  await ann.getByRole("button", { name: "Play Pinpoint next" }).click();
  await ann.getByRole("button", { name: "Next: game options" }).click();
  Object.assign(state().settings, { mapSeconds: 15, mapPauseSeconds: 0 });
  await ann.getByRole("button", { name: "Start game" }).click();

  const drop = "Drop my pin here";
  const tap = async (p: Page): Promise<void> => {
    await p.locator(".map-box canvas").first().waitFor();
    await p.locator(".map-loading").waitFor({ state: "detached" });
    const box = (await p.locator(".map-box").boundingBox())!;
    await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4);
  };
  await Promise.all([ann, ben, cy].map(tap));
  const ready = await Promise.all([ann, ben, cy].map((p) => eventually(() => p.getByRole("button", { name: drop }).isEnabled())));
  check(ready.every(Boolean), "a tap puts a pin on the map, ready to send");
  await sleep(500);
  check(Object.keys(state().map!.guesses).length === 0, "...and nothing is sent for good yet");

  await ben.close();
  await cy.reload();
  check(await eventually(async () => (await cy.getByRole("button", { name: drop }).count()) === 1 && (await cy.getByRole("button", { name: drop }).isEnabled())), "a pin is still there after a reload");

  check(await eventually(async () => state().phase === "mapReveal", 25_000), "time runs out and the answer shows");
  const guesses = state().map!.guesses;
  check(idOf("Ann") in guesses, "the pin counts on a phone that is awake");
  check(idOf("Ben") in guesses, "...on a phone that has gone");
  check(idOf("Cy") in guesses, "...and on one that reloaded");
  check(!(idOf("Di") in guesses), "a player who never placed a pin has none");
  check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
} catch (e) {
  check(false, `stopped: ${String(e)}`);
} finally {
  await browser.close();
  close();
}
console.log(failed === 0 ? "\nAll checks passed" : `\n${failed} check(s) failed`);
process.exit(failed === 0 ? 0 : 1);
