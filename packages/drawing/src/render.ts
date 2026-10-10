import type { FillOp, Point, StrokeOp, StrokeTool } from "@dtg/protocol";
import { floodFill, hexToRgb } from "./fill.js";

/**
 * Rendering of strokes and fills onto a square raster of S×S pixels. Coordinates in the model
 * are canvas-relative (0..1), sizes are fractions of the width, so the same drawing renders the
 * same way at any resolution.
 */

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

export interface ToolLook {
  /** Line width multiplier for a pressure value, relative to the stroke size. */
  width(p: number): number;
  alpha: number;
  composite: GlobalCompositeOperation;
  cap: CanvasLineCap;
  textured: boolean;
  /** Taper the ends (brush). */
  taper: boolean;
}

export const TOOL_LOOKS: Record<StrokeTool, ToolLook> = {
  pen: { width: (p) => 0.45 + 0.75 * p, alpha: 1, composite: "source-over", cap: "round", textured: false, taper: false },
  pencil: { width: (p) => 0.5 + 0.35 * p, alpha: 0.9, composite: "source-over", cap: "round", textured: true, taper: false },
  marker: { width: () => 1, alpha: 0.92, composite: "source-over", cap: "round", textured: false, taper: false },
  highlighter: { width: () => 2.6, alpha: 0.38, composite: "multiply", cap: "butt", textured: false, taper: false },
  brush: { width: (p) => 0.2 + 1.9 * Math.pow(p, 1.3), alpha: 1, composite: "source-over", cap: "round", textured: false, taper: true },
  eraser: { width: (p) => 1.4 + 0.4 * p, alpha: 1, composite: "source-over", cap: "round", textured: false, taper: false },
};

/** Draws a stroke's shape at full opacity (no compositing): used for the live layer and as step one of `paintStroke`. */
export function traceStroke(ctx: Ctx2D, op: Pick<StrokeOp, "tool" | "color" | "size" | "id">, pts: readonly Point[], S: number, opts: { bg: string; complete: boolean }): void {
  if (pts.length === 0) return;
  const look = TOOL_LOOKS[op.tool];
  const base = op.size * S;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.strokeStyle = op.tool === "eraser" ? opts.bg : op.color;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineCap = look.cap;
  ctx.lineJoin = "round";
  const n = pts.length;
  const taperLen = Math.min(8, Math.floor(n / 3));
  const widthAt = (i: number): number => {
    let w = base * look.width(pts[i]![2]);
    if (look.taper && taperLen > 0) {
      if (i < taperLen) w *= 0.25 + (0.75 * i) / taperLen;
      if (opts.complete && i >= n - taperLen) w *= 0.25 + (0.75 * (n - 1 - i)) / taperLen;
    }
    return Math.max(0.6, w);
  };
  if (n === 1) {
    const p = pts[0]!;
    const w = widthAt(0);
    if (look.cap === "butt") ctx.fillRect(p[0] * S - w / 2, p[1] * S - w / 4, w, w / 2);
    else {
      ctx.beginPath();
      ctx.arc(p[0] * S, p[1] * S, w / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  const constantWidth = look.width(0) === look.width(1) && !look.taper;
  if (constantWidth) {
    // One path: smooth joins and no overdraw seams.
    ctx.lineWidth = widthAt(0);
    ctx.beginPath();
    ctx.moveTo(pts[0]![0] * S, pts[0]![1] * S);
    for (let i = 1; i < n - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      ctx.quadraticCurveTo(a[0] * S, a[1] * S, ((a[0] + b[0]) / 2) * S, ((a[1] + b[1]) / 2) * S);
    }
    const last = pts[n - 1]!;
    ctx.lineTo(last[0] * S, last[1] * S);
    ctx.stroke();
  } else {
    // Variable width: one smoothed segment per point, mid-point to mid-point.
    let mx = pts[0]![0] * S;
    let my = pts[0]![1] * S;
    for (let i = 1; i < n; i++) {
      const a = pts[i]!;
      const b = pts[i + 1];
      const ex = b ? ((a[0] + b[0]) / 2) * S : a[0] * S;
      const ey = b ? ((a[1] + b[1]) / 2) * S : a[1] * S;
      ctx.lineWidth = (widthAt(i - 1) + widthAt(i)) / 2;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.quadraticCurveTo(a[0] * S, a[1] * S, ex, ey);
      ctx.stroke();
      mx = ex;
      my = ey;
    }
  }
  ctx.restore();
  if (look.textured) applyGrain(ctx, op.id, pts, base * 2, S);
}

/**
 * Paints a stroke onto the target with its opacity and blend mode. Translucent or blended
 * strokes are first traced at full strength on a small canvas the size of the stroke (a fresh
 * small canvas is several times faster than clearing and reusing a full-size one), then
 * composited once, so overlapping segments don't darken.
 */
export function paintStroke(target: Ctx2D, op: StrokeOp, S: number, bg: string, pts: readonly Point[] = op.pts, complete = true): void {
  const look = TOOL_LOOKS[op.tool];
  if ((op.tool === "eraser" || op.opacity * look.alpha >= 0.999) && look.composite === "source-over" && !look.textured) {
    traceStroke(target, op, pts, S, { bg, complete });
    return;
  }
  const box = strokeBox(pts, op.size * S * 3, S);
  if (!box) return;
  const layer = makeCanvas(box.w, box.h);
  const ctx = layer.getContext("2d") as Ctx2D | null;
  if (!ctx) return;
  ctx.translate(-box.x, -box.y);
  traceStroke(ctx, op, pts, S, { bg, complete });
  target.save();
  target.globalAlpha = op.opacity * look.alpha;
  target.globalCompositeOperation = look.composite;
  target.drawImage(layer as CanvasImageSource, box.x, box.y);
  target.restore();
}

export function paintFill(target: Ctx2D, op: FillOp, S: number): void {
  const img = target.getImageData(0, 0, S, S);
  const [r, g, b] = hexToRgb(op.color);
  const box = { minX: S, minY: S, maxX: -1, maxY: -1 };
  floodFill(img.data, S, S, op.x * S, op.y * S, [r, g, b, Math.round(op.opacity * 255)], 48, box);
  if (box.maxX < 0) return;
  // Only write back the changed rectangle.
  target.putImageData(img, 0, 0, box.minX, box.minY, box.maxX - box.minX + 1, box.maxY - box.minY + 1);
}

export function strokeBox(pts: readonly Point[], pad: number, S: number): { x: number; y: number; w: number; h: number } | null {
  if (!pts.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p[0]);
    minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]);
    maxY = Math.max(maxY, p[1]);
  }
  const x = Math.max(0, Math.floor(minX * S - pad));
  const y = Math.max(0, Math.floor(minY * S - pad));
  const x2 = Math.min(S, Math.ceil(maxX * S + pad));
  const y2 = Math.min(S, Math.ceil(maxY * S + pad));
  if (x2 <= x || y2 <= y) return null;
  return { x, y, w: x2 - x, h: y2 - y };
}

/** Deterministic paper grain for the pencil: knocks out a seeded speckle pattern. */
function applyGrain(ctx: Ctx2D, seed: number, pts: readonly Point[], pad: number, S: number): void {
  const box = strokeBox(pts, pad, S);
  if (!box) return;
  const pattern = grainPattern(ctx, seed);
  if (!pattern) return;
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = pattern;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.restore();
}

const grainCache = new Map<number, CanvasPattern | null>();
function grainPattern(ctx: Ctx2D, seed: number): CanvasPattern | null {
  const key = seed % 8;
  const cached = grainCache.get(key);
  if (cached !== undefined) return cached;
  const size = 48;
  const c = makeCanvas(size);
  const g = c.getContext("2d") as Ctx2D | null;
  if (!g) return null;
  const img = g.createImageData(size, size);
  let s = (key + 1) * 2654435761;
  for (let i = 0; i < size * size; i++) {
    s = (s ^ (s << 13)) >>> 0;
    s = (s ^ (s >>> 17)) >>> 0;
    s = (s ^ (s << 5)) >>> 0;
    const v = s / 4294967296;
    img.data[i * 4 + 3] = v < 0.45 ? Math.round(v * 300) : 0;
  }
  g.putImageData(img, 0, 0);
  const pattern = ctx.createPattern(c as CanvasImageSource, "repeat");
  grainCache.set(key, pattern);
  return pattern;
}

export function makeCanvas(width: number, height = width): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}
