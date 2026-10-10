import { type Drawing, LIMITS, type Op, type Point, countPoints } from "@dtg/protocol";

export const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

/** Distance from point p to segment ab. */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(px, py, ax, ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return dist(px, py, ax + t * dx, ay + t * dy);
}

/** Ramer–Douglas–Peucker simplification (keeps first and last points). */
export function simplify(pts: readonly Point[], epsilon: number): Point[] {
  if (pts.length <= 2 || epsilon <= 0) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const A = pts[a]!;
    const B = pts[b]!;
    let maxD = -1;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const P = pts[i]!;
      // Pressure changes matter too: treat a big pressure jump as distance.
      const d = distToSegment(P[0], P[1], A[0], A[1], B[0], B[1]) + Math.abs(P[2] - (A[2] + B[2]) / 2) * epsilon * 0.5;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > epsilon && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const out: Point[] = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]!);
  return out;
}

const round = (v: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};

/** Rounds coordinates so payloads stay small (1/10,000 of the canvas is invisible). */
export function quantizePoint(p: Point): Point {
  return [round(clamp(p[0], -0.25, 1.25), 4), round(clamp(p[1], -0.25, 1.25), 4), round(clamp(p[2], 0, 1), 2), Math.max(0, Math.round(p[3]))];
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * Makes a drawing fit the protocol caps: quantizes every point, simplifies any stroke over the
 * per-stroke cap, then simplifies everything with a growing tolerance until the total fits.
 */
export function fitToLimits(d: Drawing): Drawing {
  let ops: Op[] = d.ops.map((op) =>
    op.k === "stroke" ? { ...op, pts: capStroke(op.pts.map(quantizePoint)) } : op,
  );
  let eps = 0.0005;
  while (countPoints({ ...d, ops }) > LIMITS.maxPointsPerDrawing && eps < 0.05) {
    ops = ops.map((op) => (op.k === "stroke" && op.pts.length > 2 ? { ...op, pts: simplify(op.pts, eps) } : op));
    eps *= 1.6;
  }
  return { ...d, ops: ops.slice(0, LIMITS.maxOps), dur: Math.min(Math.round(d.dur), LIMITS.maxDrawingMs) };
}

function capStroke(pts: Point[]): Point[] {
  let out = pts;
  let eps = 0.0003;
  while (out.length > LIMITS.maxPointsPerStroke) {
    out = simplify(out, eps);
    eps *= 1.6;
  }
  return out;
}

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function bounds(pts: readonly Point[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p[0] < minX) minX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] > maxY) maxY = p[1];
  }
  return { minX, minY, maxX, maxY };
}

export function pathLength(pts: readonly Point[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1]![0], pts[i - 1]![1], pts[i]![0], pts[i]![1]);
  return n;
}

/** Shortest distance from a point to a polyline. */
export function distToPolyline(x: number, y: number, pts: readonly Point[]): number {
  if (pts.length === 1) return dist(x, y, pts[0]![0], pts[0]![1]);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = distToSegment(x, y, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}
