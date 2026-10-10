// End-to-end checks for the drawing engine in a real browser (Chromium via Playwright).
// Run after `node build.mjs`:  node e2e/drawing-lab.e2e.mjs [--shots]
// Simulates fingers (multi-touch), a pressure-sensitive pen and a mouse through Chrome DevTools.
import { chromium } from "playwright";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(join(here, "../dist/drawing-lab.html")).href;
const shots = process.argv.includes("--shots");
const browser = await chromium.launch();
let failures = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures++;
    console.log(`  ✗ ${name}\n    ${e.message}`);
  }
}

async function open(viewport, hasTouch) {
  const ctx = await browser.newContext({ viewport, hasTouch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForTimeout(300);
  const cdp = await ctx.newCDPSession(page);
  const box = async () => page.locator(".dtg-paper").boundingBox();
  const P = async (fx, fy) => {
    const b = await box();
    return { x: b.x + fx * b.width, y: b.y + fy * b.height };
  };
  const touch = async (type, pts) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: await Promise.all(pts.map(async ([fx, fy, r = 4], i) => ({ ...(await P(fx, fy)), id: i + 1, radiusX: r, radiusY: r }))),
    });
  const pen = async (type, fx, fy, force) =>
    cdp.send("Input.dispatchMouseEvent", { type, ...(await P(fx, fy)), button: "left", buttons: type === "mouseReleased" ? 0 : 1, pointerType: "pen", force, clickCount: 1 });
  const mouseStroke = async (pts) => {
    const first = await P(...pts[0]);
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    for (const p of pts.slice(1)) {
      const q = await P(...p);
      await page.mouse.move(q.x, q.y);
    }
    await page.mouse.up();
  };
  const ops = () => page.evaluate(() => window.dtgLab.engine.getDrawing().ops);
  const state = () => page.evaluate(() => window.dtgLab.engine.state);
  return { ctx, page, errors, touch, pen, mouseStroke, ops, state, P };
}

console.log("Tablet (touch + pen)");
{
  const t = await open({ width: 1180, height: 820 }, true);
  await check("one finger draws a stroke", async () => {
    await t.touch("touchStart", [[0.2, 0.2]]);
    for (let i = 1; i <= 10; i++) await t.touch("touchMove", [[0.2 + i * 0.03, 0.2 + i * 0.01]]);
    await t.touch("touchEnd", []);
    assert.equal((await t.ops()).length, 1);
  });
  await check("two-finger tap undoes", async () => {
    await t.touch("touchStart", [[0.5, 0.5]]);
    await t.touch("touchStart", [[0.5, 0.5], [0.6, 0.5]]);
    await t.touch("touchEnd", []);
    assert.equal((await t.ops()).length, 0);
  });
  await check("three-finger tap redoes", async () => {
    await t.touch("touchStart", [[0.5, 0.5]]);
    await t.touch("touchStart", [[0.5, 0.5], [0.6, 0.5]]);
    await t.touch("touchStart", [[0.5, 0.5], [0.6, 0.5], [0.7, 0.5]]);
    await t.touch("touchEnd", []);
    assert.equal((await t.ops()).length, 1);
  });
  await check("pinch zooms without drawing", async () => {
    await t.touch("touchStart", [[0.45, 0.5]]);
    await t.touch("touchStart", [[0.45, 0.5], [0.55, 0.5]]);
    for (let i = 1; i <= 5; i++) await t.touch("touchMove", [[0.45 - i * 0.01, 0.5], [0.55 + i * 0.01, 0.5]]);
    await t.touch("touchEnd", []);
    const s = await t.state();
    assert.ok(s.zoom > 1.5, `zoom ${s.zoom}`);
    assert.equal((await t.ops()).length, 1);
    await t.page.evaluate(() => window.dtgLab.engine.fit());
  });
  await check("a large contact (palm) is ignored", async () => {
    await t.touch("touchStart", [[0.3, 0.8, 40]]);
    await t.touch("touchMove", [[0.4, 0.8, 40]]);
    await t.touch("touchEnd", []);
    assert.equal((await t.ops()).length, 1);
  });
  await check("a pen turns on pen mode and records real pressure", async () => {
    await t.pen("mousePressed", 0.3, 0.6, 0.2);
    for (let i = 1; i <= 50; i++) await t.pen("mouseMoved", 0.3 + i * 0.008, 0.6 + Math.sin(i / 5) * 0.05, 0.1 + (i / 50) * 0.8);
    await t.pen("mouseReleased", 0.7, 0.6, 0);
    const s = await t.state();
    assert.equal(s.penMode, true);
    assert.equal(s.pressureSource, "pen");
    const last = (await t.ops()).at(-1);
    const pr = last.pts.map((p) => p[2]);
    assert.ok(Math.max(...pr) - Math.min(...pr) > 0.4, "pressure should vary");
  });
  await check("in pen mode a finger pans instead of drawing", async () => {
    const before = (await t.ops()).length;
    await t.touch("touchStart", [[0.5, 0.5]]);
    for (let i = 1; i <= 5; i++) await t.touch("touchMove", [[0.5 + i * 0.02, 0.5]]);
    await t.touch("touchEnd", []);
    assert.equal((await t.ops()).length, before);
    await t.page.evaluate(() => {
      window.dtgLab.engine.fit();
      window.dtgLab.engine.setPenMode(false);
    });
  });
  await check("shape snap turns a wobbly loop into an ellipse", async () => {
    await t.page.evaluate(() => window.dtgLab.engine.setTool("shapes"));
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      pts.push([0.65 + 0.1 * Math.cos(a) + Math.sin(i) * 0.004, 0.3 + 0.08 * Math.sin(a)]);
    }
    await t.mouseStroke(pts);
    assert.equal((await t.ops()).at(-1).shape, "ellipse");
  });
  await check("whole-stroke eraser removes what it touches", async () => {
    await t.page.evaluate(() => window.dtgLab.engine.setEraserMode("stroke"));
    await t.mouseStroke([[0.55, 0.3], [0.56, 0.3], [0.57, 0.3]]);
    const last = (await t.ops()).at(-1);
    assert.equal(last.k, "erase");
    assert.equal(last.ids.length, 1);
  });
  await check("fill and eyedropper", async () => {
    await t.page.evaluate(() => {
      window.dtgLab.engine.setTool("fill");
      window.dtgLab.engine.setColor("#3fb950");
    });
    await t.mouseStroke([[0.05, 0.95]]);
    assert.equal((await t.ops()).at(-1).k, "fill");
    await t.page.evaluate(() => {
      window.dtgLab.engine.setColor("#111214");
      window.dtgLab.engine.setTool("eyedropper");
    });
    await t.mouseStroke([[0.1, 0.9]]);
    const s = await t.state();
    assert.equal(s.color, "#3fb950");
    assert.equal(s.tool, "fill");
  });
  await check("re-rendering the submitted drawing reproduces the live canvas", async () => {
    // The time-lapse and other devices render from the submitted data, so it must match what was drawn.
    const diff = await t.page.evaluate(async () => {
      const { engine } = window.dtgLab;
      const base = engine.stage.querySelector("canvas");
      const S = base.width;
      const a = base.getContext("2d").getImageData(0, 0, S, S).data;
      engine.load(engine.getDrawing());
      const b = base.getContext("2d").getImageData(0, 0, S, S).data;
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i + 1] - b[i + 1]) > 8 || Math.abs(a[i + 2] - b[i + 2]) > 8) n++;
      return n / (a.length / 4);
    });
    assert.ok(diff < 0.001, `differs in ${(diff * 100).toFixed(2)}% of pixels`);
  });
  await check("no page errors", async () => assert.deepEqual(t.errors, []));
  if (shots) await t.page.screenshot({ path: join(here, "tablet.png") });
  await t.ctx.close();
}

console.log("PC (mouse + keyboard)");
{
  const t = await open({ width: 1440, height: 900 }, false);
  await check("keyboard shortcuts pick tools, size, undo and redo", async () => {
    await t.mouseStroke([[0.2, 0.2], [0.4, 0.4]]);
    await t.page.keyboard.press("b");
    await t.page.keyboard.press("]");
    let s = await t.state();
    assert.equal(s.tool, "brush");
    assert.equal(s.sizePx, 7);
    await t.page.keyboard.press("Control+z");
    assert.equal((await t.ops()).length, 0);
    await t.page.keyboard.press("Control+y");
    assert.equal((await t.ops()).length, 1);
    await t.page.keyboard.press("0");
    s = await t.state();
    assert.equal(s.zoom, 1);
  });
  await check("wheel zooms around the pointer", async () => {
    const c = await t.P(0.5, 0.5);
    await t.page.mouse.move(c.x, c.y);
    await t.page.mouse.wheel(0, -400);
    assert.ok((await t.state()).zoom > 1.2);
  });
  await check("time's up auto-submits and shows the time-lapse", async () => {
    await t.page.evaluate(() => window.dtgLab.finish("time"));
    await t.page.waitForTimeout(500);
    assert.ok(await t.page.locator(".replay.open").isVisible());
    assert.match(await t.page.locator(".replay h2").innerText(), /Time's up/);
  });
  await check("no page errors", async () => assert.deepEqual(t.errors, []));
  if (shots) await t.page.screenshot({ path: join(here, "pc-replay.png") });
  await t.ctx.close();
}

await browser.close();
if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nAll drawing e2e checks passed");
