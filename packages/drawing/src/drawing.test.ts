import { type Drawing, LIMITS, type Point, checkDrawing, countPoints, isDrawing } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { ColorStore, colorName, hexToHsv, hsvToHex, normalizeHex } from "./colors.js";
import { floodFill } from "./fill.js";
import { combineFrames } from "./frames.js";
import { fitToLimits, simplify } from "./geometry.js";
import { DrawingModel, visibleOps } from "./model.js";
import { PressureModel } from "./pressure.js";
import { recognizeShape } from "./shapes.js";
import { Timeline } from "./timeline.js";

const fakeClock = () => {
  let t = 1000;
  const now = () => t;
  return { now, advance: (ms: number) => (t += ms) };
};

const stroke = (pts: Point[]) => ({ tool: "pen" as const, color: "#111214", size: 0.006, opacity: 1, pts });

describe("stroke model and undo history", () => {
  it("records operations and produces a valid drawing", () => {
    const clock = fakeClock();
    const m = new DrawingModel(clock.now);
    m.addStroke(stroke([[0.1, 0.1, 0.5, m.time()], [0.2, 0.2, 0.6, 16]]));
    clock.advance(500);
    m.addFill("#ff0000", 1, 0.5, 0.5);
    const d = m.toDrawing();
    expect(checkDrawing(d)).toBeNull();
    expect(d.ops.map((o) => o.k)).toEqual(["stroke", "fill"]);
    expect(d.dur).toBe(500);
  });

  it("undo and redo are linear; a new mark clears redo", () => {
    const m = new DrawingModel(fakeClock().now);
    m.addStroke(stroke([[0.1, 0.1, 0.5, 0]]));
    m.addStroke(stroke([[0.2, 0.2, 0.5, 10]]));
    expect(m.undo()?.id).toBe(1);
    expect(m.canRedo()).toBe(true);
    expect(m.redo()?.id).toBe(1);
    m.undo();
    m.addStroke(stroke([[0.3, 0.3, 0.5, 20]]));
    expect(m.canRedo()).toBe(false);
    expect(m.operations.map((o) => o.id)).toEqual([0, 2]);
  });

  it("whole-stroke erase and clear are undoable operations", () => {
    const m = new DrawingModel(fakeClock().now);
    m.addStroke(stroke([[0.1, 0.1, 0.5, 0]]));
    m.addStroke(stroke([[0.2, 0.2, 0.5, 10]]));
    m.erase([0, 99]);
    expect(visibleOps(m.operations).map((o) => o.id)).toEqual([1]);
    m.clear();
    expect(m.isEmpty()).toBe(true);
    m.undo();
    expect(visibleOps(m.operations).map((o) => o.id)).toEqual([1]);
    m.undo();
    expect(visibleOps(m.operations).map((o) => o.id)).toEqual([0, 1]);
    expect(m.erase([42])).toBeNull();
  });

  it("visibleOps respects time for the time-lapse", () => {
    const m = new DrawingModel(fakeClock().now);
    m.addStroke(stroke([[0.1, 0.1, 0.5, 0], [0.2, 0.2, 0.5, 100]]));
    m.addStroke(stroke([[0.3, 0.3, 0.5, 200], [0.4, 0.4, 0.5, 300]]));
    expect(visibleOps(m.operations, 150).map((o) => o.id)).toEqual([0]);
  });

  it("loads a drawing and keeps ids unique", () => {
    const m = new DrawingModel(fakeClock().now);
    m.addStroke(stroke([[0.1, 0.1, 0.5, 0]]));
    const d = m.toDrawing();
    const m2 = new DrawingModel(fakeClock().now);
    m2.load(d);
    const op = m2.addStroke(stroke([[0.5, 0.5, 0.5, 0]]));
    expect(op.id).toBe(1);
  });
});

describe("size cap", () => {
  it("simplifies huge drawings until they fit the protocol", () => {
    const ops = Array.from({ length: 12 }, (_, s) => ({
      k: "stroke" as const, id: s, tool: "pen" as const, color: "#000000", size: 0.01, opacity: 1,
      pts: Array.from({ length: 4000 }, (_, i) => [0.5 + 0.4 * Math.cos(i / 300 + s), 0.5 + 0.4 * Math.sin(i / 300 + s), 0.5, i] as Point),
    }));
    const d = fitToLimits({ fv: 1, bg: "#ffffff", ops, dur: 4000 });
    expect(countPoints(d)).toBeLessThanOrEqual(LIMITS.maxPointsPerDrawing);
    expect(checkDrawing(d)).toBeNull();
  });

  it("keeps straight lines to their endpoints", () => {
    const pts = Array.from({ length: 50 }, (_, i) => [i / 49, 0.5, 0.5, i] as Point);
    expect(simplify(pts, 0.001)).toHaveLength(2);
  });
});

const circle = (n = 60, noise = 0.004): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [0.5 + 0.3 * Math.cos(a) + Math.sin(i * 7) * noise, 0.5 + 0.2 * Math.sin(a) + Math.cos(i * 5) * noise, 0.5, i * 10] as Point;
  });

const polyPath = (corners: [number, number][], per = 15, noise = 0.003): Point[] => {
  const out: Point[] = [];
  const closed = [...corners, corners[0]!];
  let t = 0;
  for (let i = 0; i + 1 < closed.length; i++) {
    for (let j = 0; j < per; j++) {
      const f = j / per;
      const a = closed[i]!;
      const b = closed[i + 1]!;
      out.push([a[0] + (b[0] - a[0]) * f + Math.sin(t) * noise, a[1] + (b[1] - a[1]) * f + Math.cos(t * 1.3) * noise, 0.5, (t += 10)]);
    }
  }
  out.push([closed[0]![0], closed[0]![1], 0.5, t + 10]);
  return out;
};

describe("shape snap", () => {
  it("recognizes a wobbly line", () => {
    const pts = Array.from({ length: 30 }, (_, i) => [0.1 + i * 0.02, 0.3 + Math.sin(i) * 0.004, 0.5, i * 10] as Point);
    expect(recognizeShape(pts)?.shape).toBe("line");
  });
  it("recognizes an ellipse", () => {
    expect(recognizeShape(circle())?.shape).toBe("ellipse");
  });
  it("recognizes a rectangle", () => {
    expect(recognizeShape(polyPath([[0.2, 0.2], [0.8, 0.2], [0.8, 0.6], [0.2, 0.6]]))?.shape).toBe("rect");
  });
  it("recognizes a triangle", () => {
    expect(recognizeShape(polyPath([[0.5, 0.1], [0.85, 0.8], [0.15, 0.8]]))?.shape).toBe("triangle");
  });
  it("leaves a scribble alone", () => {
    const pts = Array.from({ length: 80 }, (_, i) => [0.5 + 0.3 * Math.sin(i * 0.9), 0.5 + 0.3 * Math.cos(i * 0.37), 0.5, i * 10] as Point);
    expect(recognizeShape(pts)).toBeNull();
  });
  it("keeps the original time span so replays draw the shape progressively", () => {
    const r = recognizeShape(circle())!;
    expect(r.pts[0]![3]).toBe(0);
    expect(r.pts[r.pts.length - 1]![3]).toBe(600);
  });
});

describe("time-lapse timeline", () => {
  const d = {
    fv: 1 as const, bg: "#ffffff", dur: 20_000,
    ops: [
      { k: "stroke" as const, id: 0, tool: "pen" as const, color: "#000000", size: 0.01, opacity: 1, pts: [[0, 0, 0.5, 0], [1, 1, 0.5, 1000]] as Point[] },
      { k: "stroke" as const, id: 1, tool: "pen" as const, color: "#000000", size: 0.01, opacity: 1, pts: [[0, 1, 0.5, 15000], [1, 0, 0.5, 16000]] as Point[] },
    ],
  };
  it("squeezes long pauses", () => {
    const tl = new Timeline(d, { maxGapMs: 300, maxDurationMs: 60_000 });
    expect(tl.duration).toBe(300 + 300 + 300);
    expect(tl.drawingTimeAt(tl.duration)).toBe(16000);
    expect(tl.drawingTimeAt(0)).toBe(-1);
  });
  it("speeds up long drawings to fit the cap", () => {
    const tl = new Timeline(d, { maxGapMs: 10_000, maxDurationMs: 2000 });
    expect(tl.duration).toBe(2000);
  });
  it("is monotonic", () => {
    const tl = new Timeline(d);
    let prev = -Infinity;
    for (let ms = 0; ms <= tl.duration; ms += 7) {
      const t = tl.drawingTimeAt(ms);
      expect(t).toBeGreaterThanOrEqual(prev);
      prev = t;
    }
  });
});

describe("flood fill", () => {
  it("fills an enclosed region and stops at edges", () => {
    const W = 20;
    const data = new Uint8ClampedArray(W * W * 4).fill(255);
    // A black square outline from (5,5) to (14,14).
    for (let i = 5; i <= 14; i++) {
      for (const [x, y] of [[i, 5], [i, 14], [5, i], [14, i]] as const) {
        const k = (y * W + x) * 4;
        data[k] = data[k + 1] = data[k + 2] = 0;
      }
    }
    const n = floodFill(data, W, W, 10, 10, [255, 0, 0, 255]);
    expect(n).toBe(8 * 8);
    const at = (x: number, y: number) => [data[(y * W + x) * 4], data[(y * W + x) * 4 + 1]];
    expect(at(10, 10)).toEqual([255, 0]);
    expect(at(2, 2)).toEqual([255, 255]); // outside untouched
  });
});

describe("pressure", () => {
  it("simulated pressure is heavier when slow than when fast", () => {
    const slow = new PressureModel();
    slow.begin(0, 0, 0);
    let ps = 0;
    for (let i = 1; i < 30; i++) ps = slow.sample("mouse", i * 0.0005, 0, i * 16, 0.5);
    const fast = new PressureModel();
    fast.begin(0, 0, 0);
    let pf = 0;
    for (let i = 1; i < 30; i++) pf = fast.sample("mouse", i * 0.03, 0, i * 16, 0.5);
    expect(ps).toBeGreaterThan(pf);
  });
  it("falls back to simulated pressure when a pen reports a constant value", () => {
    const m = new PressureModel();
    m.begin(0, 0, 0);
    for (let i = 0; i < 50; i++) m.sample("pen", i * 0.001, 0, i * 8, 0.5);
    expect(m.source("pen")).toBe("simulated");
  });
  it("uses real pen pressure when it varies", () => {
    const m = new PressureModel();
    m.begin(0, 0, 0);
    let last = 0;
    for (let i = 0; i < 50; i++) last = m.sample("pen", i * 0.001, 0, i * 8, 0.2 + (i / 50) * 0.7);
    expect(m.source("pen")).toBe("pen");
    expect(last).toBeGreaterThan(0.75);
  });
});

describe("colours", () => {
  it("round-trips HSV", () => {
    for (const hex of ["#ff7a45", "#111214", "#2f81f7", "#ffffff", "#000000"]) expect(hsvToHex(hexToHsv(hex))).toBe(hex);
  });
  it("normalizes user hex input", () => {
    expect(normalizeHex("F80")).toBe("#ff8800");
    expect(normalizeHex("#12AB9c")).toBe("#12ab9c");
    expect(normalizeHex("nope")).toBeNull();
  });
  it("names colours so nothing relies on colour alone", () => {
    expect(colorName("#d93b3b")).toBe("Red");
    expect(colorName("#0a0a0a")).toBe("Near black");
  });
  it("saves pinned and recent colours, surviving broken storage", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const a = new ColorStore(store);
    a.use("#123456");
    a.pin("#abcdef");
    const b = new ColorStore(store);
    expect(b.recent).toContain("#123456");
    expect(b.pinned).toContain("#abcdef");
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    const c = new ColorStore(broken);
    c.use("#000001");
    expect(c.recent).toEqual(["#000001"]);
  });
});

describe("animation frames", () => {
  const stroke = (n: number, id = 0): Drawing => ({
    fv: 1,
    bg: "#ffffff",
    dur: n,
    ops: [{ k: "stroke", id, tool: "pen", color: "#000000", size: 0.01, opacity: 1, pts: Array.from({ length: n }, (_, i) => [0.1 + (i % 50) / 100, 0.1 + Math.sin(i) * 0.05 + 0.4, 0.5, i] as Point) }],
  });
  it("puts the first frame in ops and the rest in frames", () => {
    const d = combineFrames([stroke(10), stroke(20), stroke(30)]);
    expect(d.ops[0]!.k).toBe("stroke");
    expect(d.frames).toHaveLength(2);
    expect(isDrawing(d)).toBe(true);
    expect(combineFrames([stroke(10)]).frames).toBeUndefined();
  });
  it("keeps the whole animation under the point limit", () => {
    const big = Array.from({ length: 8 }, () => stroke(3900));
    const d = combineFrames(big);
    expect(countPoints(d)).toBeLessThanOrEqual(LIMITS.maxPointsPerDrawing);
    expect(isDrawing(d)).toBe(true);
  });
});
