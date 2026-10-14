/** Quick look at the drawing screen on phones (portrait and landscape). Not part of the release check. */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import { startBackend } from "./backend.js";

const shots = join(dirname(fileURLToPath(import.meta.url)), "shots");
mkdirSync(shots, { recursive: true });
const backend = await startBackend({ codes: ["PKLY"] });
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices["iPhone 15"] });
  await backend.wire(ctx);
  const p = await ctx.newPage();
  await p.goto(`${backend.origin}/host`);
  await p.getByRole("button", { name: "Try Drawing Telephone with bots" }).click();
  await p.getByLabel("Your name").fill("Kev");
  await p.getByRole("button", { name: "Join room" }).click();
  await p.locator(".tag.bot").nth(2).waitFor();
  await p.getByRole("button", { name: "Next: game options" }).click();
  await p.getByRole("button", { name: "Start game" }).click();
  await p.getByLabel("Write a prompt").fill("A cat surfing a pizza");
  await p.getByRole("button", { name: "Send" }).click();
  await p.locator(".dw").waitFor({ timeout: 20000 });
  await p.waitForTimeout(500);
  const box = (await p.locator(".dw .dtg-paper").boundingBox())!;
  await p.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.7, { steps: 10 });
  await p.mouse.up();
  await p.screenshot({ path: join(shots, "peek-portrait.png") });
  console.log("portrait paper", JSON.stringify(box), "viewport", JSON.stringify(p.viewportSize()));
  const vp = p.viewportSize()!;
  await p.setViewportSize({ width: vp.height, height: vp.width });
  await p.waitForTimeout(600);
  console.log("landscape paper", JSON.stringify(await p.locator(".dw .dtg-paper").boundingBox()));
  await p.screenshot({ path: join(shots, "peek-landscape.png") });
  await p.locator(".dw .bottom .chip").click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: join(shots, "peek-landscape-tools.png") });
  console.log("zoom pills:", await p.locator(".dw .zoompill").count());
} finally {
  await browser.close();
  backend.close();
}
