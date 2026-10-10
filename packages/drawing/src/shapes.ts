import type { Point, ShapeKind } from "@dtg/protocol";
import { bounds, dist, distToSegment, pathLength } from "./geometry.js";

/**
 * Shape snap: recognizes a freehand stroke as a line, rectangle, ellipse or triangle and returns
 * clean points for it. Timestamps are spread over the original stroke's time span, so the
 * time-lapse still draws the shape progressively.
 */

export interface SnapResult {
  shape: ShapeKind;
  pts: Point[];
}

export function recognizeShape(pts: readonly Point[], opts: { forceLine?: boolean } = {}): SnapResult | null {
  if (pts.length < 3) return null;
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  const len = pathLength(pts);
  if (len < 0.02) return null;
  const b = bounds(pts);
  const diag = Math.hypot(b.maxX - b.minX, b.maxY - b.minY);
  const gap = dist(first[0], first[1], last[0], last[1]);
  const t0 = first[3];
  const t1 = last[3];
  const p = avgPressure(pts);

  // Straight line: nothing strays far from the chord.
  let maxDev = 0;
  for (const q of pts) maxDev = Math.max(maxDev, distToSegment(q[0], q[1], first[0], first[1], last[0], last[1]));
  const chord = gap;
  if (chord > 0.02 && maxDev / chord < 0.07) return { shape: "line", pts: line(first, last, p, t0, t1) };

  const closed = gap < Math.max(0.03, diag * 0.28);
  if (!closed) return opts.forceLine && chord > 0.02 ? { shape: "line", pts: line(first, last, p, t0, t1) } : null;

  const candidates: { shape: ShapeKind; err: number; pts: Point[] }[] = [];
  const ell = fitEllipse(pts, b);
  candidates.push({ shape: "ellipse", err: ell.err, pts: ellipse(ell.cx, ell.cy, ell.rx, ell.ry, p, t0, t1) });
  const rect = fitRect(pts);
  candidates.push({ shape: "rect", err: rect.err, pts: polygon(rect.corners, p, t0, t1) });
  const tri = fitTriangle(pts);
  if (tri) candidates.push({ shape: "triangle", err: tri.err, pts: polygon(tri.corners, p, t0, t1) });
  candidates.sort((a, b2) => a.err - b2.err);
  const best = candidates[0]!;
  // Error is mean distance to the fitted outline relative to its size.
  if (best.err > 0.09) return null;
  return { shape: best.shape, pts: best.pts };
}

function avgPressure(pts: readonly Point[]): number {
  let s = 0;
  for (const q of pts) s += q[2];
  return s / pts.length;
}

function line(a: Point, b: Point, p: number, t0: number, t1: number): Point[] {
  const n = 12;
  const out: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, p, Math.round(t0 + (t1 - t0) * f)]);
  }
  return out;
}

function ellipse(cx: number, cy: number, rx: number, ry: number, p: number, t0: number, t1: number): Point[] {
  const n = 64;
  const out: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, p, Math.round(t0 + ((t1 - t0) * i) / n)]);
  }
  return out;
}

function polygon(corners: readonly [number, number][], p: number, t0: number, t1: number): Point[] {
  const closed = [...corners, corners[0]!];
  const out: Point[] = [];
  const per = 8;
  const total = (closed.length - 1) * per;
  let k = 0;
  for (let i = 0; i + 1 < closed.length; i++) {
    const a = closed[i]!;
    const b = closed[i + 1]!;
    for (let j = 0; j < per; j++, k++) {
      const f = j / per;
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, p, Math.round(t0 + ((t1 - t0) * k) / total)]);
    }
  }
  const end = closed[closed.length - 1]!;
  out.push([end[0], end[1], p, t1]);
  return out;
}

function fitEllipse(pts: readonly Point[], b: ReturnType<typeof bounds>) {
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const rx = Math.max(1e-4, (b.maxX - b.minX) / 2);
  const ry = Math.max(1e-4, (b.maxY - b.minY) / 2);
  let err = 0;
  for (const q of pts) {
    const nx = (q[0] - cx) / rx;
    const ny = (q[1] - cy) / ry;
    err += Math.abs(Math.hypot(nx, ny) - 1);
  }
  // Corners pull ellipse error up; coverage of all angles is required.
  const sectors = new Set<number>();
  for (const q of pts) sectors.add(Math.floor(((Math.atan2(q[1] - cy, q[0] - cx) + Math.PI) / (2 * Math.PI)) * 8) % 8);
  const coverage = sectors.size / 8;
  return { cx, cy, rx, ry, err: (err / pts.length) * 0.9 + (1 - coverage) * 0.5 };
}

/** Minimum-area-ish rectangle: tries the principal axis and axis-aligned orientations. */
function fitRect(pts: readonly Point[]) {
  let cx = 0;
  let cy = 0;
  for (const q of pts) {
    cx += q[0];
    cy += q[1];
  }
  cx /= pts.length;
  cy /= pts.length;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const q of pts) {
    const dx = q[0] - cx;
    const dy = q[1] - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const pca = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  let best: { corners: [number, number][]; err: number } | null = null;
  for (const angle of [0, pca]) {
    // Snap near-axis angles to the axis.
    const a = Math.abs(angle) < 0.12 ? 0 : angle;
    const cos = Math.cos(-a);
    const sin = Math.sin(-a);
    const rot = pts.map((q) => [(q[0] - cx) * cos - (q[1] - cy) * sin, (q[0] - cx) * sin + (q[1] - cy) * cos] as const);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of rot) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const size = Math.max(1e-4, Math.max(maxX - minX, maxY - minY));
    let err = 0;
    for (const [x, y] of rot) err += Math.min(Math.abs(x - minX), Math.abs(x - maxX), Math.abs(y - minY), Math.abs(y - maxY));
    err = err / rot.length / size;
    const back = (x: number, y: number): [number, number] => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)];
    const corners = [back(minX, minY), back(maxX, minY), back(maxX, maxY), back(minX, maxY)];
    const scaled = err * 1.6;
    if (!best || scaled < best.err) best = { corners, err: scaled };
  }
  return best!;
}

function fitTriangle(pts: readonly Point[]) {
  // Corners: the two farthest-apart points, then the point farthest from their line.
  let a = 0;
  let bIdx = 0;
  let maxD = 0;
  const step = Math.max(1, Math.floor(pts.length / 60));
  for (let i = 0; i < pts.length; i += step) {
    for (let j = i + 1; j < pts.length; j += step) {
      const d = dist(pts[i]![0], pts[i]![1], pts[j]![0], pts[j]![1]);
      if (d > maxD) {
        maxD = d;
        a = i;
        bIdx = j;
      }
    }
  }
  const A = pts[a]!;
  const B = pts[bIdx]!;
  let c = -1;
  let maxC = 0;
  for (let i = 0; i < pts.length; i++) {
    const d = distToSegment(pts[i]![0], pts[i]![1], A[0], A[1], B[0], B[1]);
    if (d > maxC) {
      maxC = d;
      c = i;
    }
  }
  if (c < 0 || maxC < maxD * 0.2) return null;
  const C = pts[c]!;
  const corners: [number, number][] = [
    [A[0], A[1]],
    [B[0], B[1]],
    [C[0], C[1]],
  ];
  let err = 0;
  for (const q of pts) {
    err += Math.min(
      distToSegment(q[0], q[1], A[0], A[1], B[0], B[1]),
      distToSegment(q[0], q[1], B[0], B[1], C[0], C[1]),
      distToSegment(q[0], q[1], C[0], C[1], A[0], A[1]),
    );
  }
  return { corners, err: (err / pts.length / maxD) * 1.4 };
}
