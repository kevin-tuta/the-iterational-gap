import { countPoints, type Drawing, LIMITS, type Op } from "@dtg/protocol";
import { fitToLimits, simplify } from "./geometry.js";

/**
 * Joins the frames of an animation into one Drawing (the first frame is the picture, the rest go in
 * `frames`), simplifying strokes across all frames if together they pass the point limit, so the room
 * never refuses a drawing for being too big.
 */
export function combineFrames(frames: readonly Drawing[]): Drawing {
  const first = frames[0];
  if (!first) return { fv: 1, bg: "#ffffff", ops: [], dur: 0 };
  let fitted = frames.slice(0, LIMITS.maxFrames).map((f) => fitToLimits(f));
  const total = (list: readonly Drawing[]) => list.reduce((n, f) => n + countPoints(f), 0);
  let eps = 0.0005;
  while (total(fitted) > LIMITS.maxPointsPerDrawing && eps < 0.2) {
    fitted = fitted.map((f) => ({ ...f, ops: f.ops.map((op): Op => (op.k === "stroke" && op.pts.length > 2 ? { ...op, pts: simplify(op.pts, eps) } : op)) }));
    eps *= 1.6;
  }
  const [head, ...rest] = fitted as [Drawing, ...Drawing[]];
  const out: Drawing = { fv: 1, bg: first.bg, ops: head.ops, dur: head.dur };
  if (rest.length) out.frames = rest.map((f) => ({ ops: f.ops, dur: f.dur }));
  return out;
}
