/**
 * Browser check for the host passcode: with one set, the host page asks for it once, turns a wrong one down,
 * and lets the host in with the right one; a phone joins the room by its link without being asked anything.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:passcode
 *
 * Runs against the real room logic (see backend.ts, which stands in for the Worker's passcode check).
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

const PASSCODE = "lantern otter maple";
const backend = await startBackend({ codes: ["PSCA"], passcode: PASSCODE });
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
const text = (p: Page): Promise<string> => p.locator("body").innerText();

try {
  const host = await open({ viewport: { width: 1600, height: 900 } }, `${origin}/host`);
  check(await eventually(async () => (await text(host)).includes("Host passcode")), "the host page asks for the passcode");
  check(!(await text(host)).includes("Start a new room"), "...before showing anything that starts a room");
  await host.screenshot({ path: join(shots, "80-host-passcode.png") });
  await host.getByLabel("Passcode").fill("wrong guess");
  await host.getByRole("button", { name: "Continue" }).click();
  check(await eventually(async () => (await text(host)).includes("That passcode isn't right")), "a wrong passcode is turned down");
  await host.getByLabel("Passcode").fill(PASSCODE);
  await host.getByRole("button", { name: "Continue" }).click();
  check(await eventually(async () => (await text(host)).includes("Start a new room")), "the right one opens the host page");
  await host.reload();
  check(await eventually(async () => (await text(host)).includes("Start a new room")), "...and the device stays signed in after a reload");
  await host.getByRole("button", { name: "Use this screen as the big screen" }).click();
  check(await eventually(async () => rooms.has("PSCA")), "the signed-in host starts a room");
  check(await eventually(async () => (await text(host)).includes("PSCA") || (await text(host)).includes("P\nS\nC\nA")), "the big screen opens on it without asking again");

  const phone = await open({ ...devices["iPhone 13"] }, `${origin}/PSCA`);
  check(await eventually(async () => (await phone.getByLabel("Your name").count()) === 1), "a phone joins by the room's link and is asked only for a name");
  check(!(await text(phone)).includes("Host passcode"), "...never for the passcode");
  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
