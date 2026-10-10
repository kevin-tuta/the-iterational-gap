import { LIMITS, type Drawing, type Op, type Point } from "@dtg/protocol";
import { simplify } from "./geometry.js";
import { visibleOps } from "./model.js";
import { Raster } from "./raster.js";
import type { AnyCanvas } from "./render.js";

/**
 * Turns a drawing into an avatar small enough to send to every player in each roster update
 * (LIMITS.maxAvatarChars). An avatar is a still picture, so erased strokes are dropped, timing is
 * zeroed and points are rounded; strokes are then simplified with a growing tolerance until it fits.
 * Returns null if it still can't fit (an extremely busy drawing): the player is asked to simplify.
 */
export function avatarDrawing(d: Drawing): Drawing | null {
  const still = (pts: readonly Point[]): Point[] => pts.map(([x, y, p]) => [r(x, 3), r(y, 3), r(p, 1), 0]);
  let ops: Op[] = visibleOps(d.ops).map((op, i) =>
    op.k === "stroke" ? { ...op, id: i, size: r(op.size, 4), opacity: r(op.opacity, 2), pts: still(op.pts) } : { ...op, id: i, x: r(op.x, 3), y: r(op.y, 3), opacity: r(op.opacity, 2), t: 0 },
  );
  const fits = (o: Op[]): boolean => JSON.stringify({ fv: 1, bg: d.bg, ops: o, dur: 0 }).length <= LIMITS.maxAvatarChars;
  let eps = 0.002;
  while (!fits(ops) && eps < 0.08) {
    ops = ops.map((op) => (op.k === "stroke" && op.pts.length > 2 ? { ...op, pts: simplify(op.pts, eps) } : op));
    eps *= 1.5;
  }
  return fits(ops) ? { fv: 1, bg: d.bg, ops, dur: 0 } : null;
}

/** Paints a drawing (an avatar) onto a canvas of `size`×`size` pixels. */
export function renderDrawing(d: Drawing, canvas: AnyCanvas, size: number): void {
  const raster = new Raster(size, d.bg, canvas);
  raster.renderAll(d.ops);
}

const r = (v: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};
