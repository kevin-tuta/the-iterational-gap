import { townsTile, townsTurnPoint, type TownsKind, type TownsPlaced } from "@dtg/protocol";

/**
 * Tile Towns' tile geometry, shared by every art style and by the map's colour shading. Each kind of tile is
 * data: its roads, river, city shapes, monastery, garden, pennant and village. From that this works out, once
 * per kind, which shape is which segment of the rules (so a road or city can be shaded for whoever holds it),
 * the area of each field (by filling a fine grid between the roads, rivers and cities), and places for houses
 * in the cities and trees in the fields. Everything is in a 100 × 100 tile, unturned; `onMap` turns a path or
 * point as the tile lies on the map.
 */

export type Pt = [number, number];
export type CityShape = "full" | "cap" | "corner" | "three" | "band";
export type Dir = "N" | "E" | "S" | "W";

/** A garden: its middle and size. */
export interface GardenBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TileArt {
  /** Seeds the tile's random details (houses, trees, scribbles). */
  seed: number;
  roads?: readonly string[];
  river?: readonly string[];
  city?: readonly (readonly [CityShape, Dir?])[];
  mon?: boolean;
  /** A small monastery, on a river tile. */
  mon2?: boolean;
  garden?: GardenBox;
  pen?: readonly [number, number];
  /** A village where roads end. */
  end?: boolean;
  /** A city gate where a road ends at a wall: where, and which way it faces (degrees, 0 facing south). */
  gate?: readonly [number, number, number];
  spring?: boolean;
  lake?: boolean;
}

const J3 = ["M0,50 L42,50", "M100,50 L58,50", "M50,100 L50,58"];
const base = (i: number): number => 97 + i * 31;
const river = (i: number): number => 97 + (i + 50) * 31;

export const ART: Record<TownsKind, TileArt> = {
  A: { seed: base(0), mon: true, roads: ["M50,100 L50,64"] },
  B: { seed: base(1), mon: true },
  C: { seed: base(2), city: [["full"]], pen: [50, 50] },
  D: { seed: base(3), city: [["cap", "N"]], roads: ["M0,50 L100,50"] },
  E: { seed: base(4), city: [["cap", "N"]] },
  Eg: { seed: base(4), city: [["cap", "N"]], garden: { x: 50, y: 68, w: 56, h: 46 } },
  F: { seed: base(5), city: [["band", "N"]], pen: [50, 50] },
  G: { seed: base(6), city: [["band", "E"]] },
  H: { seed: base(7), city: [["cap", "E"], ["cap", "W"]] },
  Hg: { seed: base(7), city: [["cap", "E"], ["cap", "W"]], garden: { x: 50, y: 54, w: 50, h: 50 } },
  I: { seed: base(8), city: [["cap", "N"], ["cap", "E"]] },
  J: { seed: base(9), city: [["cap", "N"]], roads: ["M50,100 Q50,50 100,50"] },
  K: { seed: base(10), city: [["cap", "N"]], roads: ["M50,100 Q50,50 0,50"] },
  L: { seed: base(11), city: [["cap", "N"]], roads: J3, end: true },
  M: { seed: base(12), city: [["corner", "N"]], pen: [72, 24] },
  N: { seed: base(13), city: [["corner", "N"]] },
  Ng: { seed: base(13), city: [["corner", "N"]], garden: { x: 28, y: 72, w: 42, h: 42 } },
  O: { seed: base(14), city: [["corner", "N"]], roads: ["M50,100 Q50,50 0,50"], pen: [72, 24] },
  P: { seed: base(15), city: [["corner", "N"]], roads: ["M50,100 Q50,50 0,50"] },
  Q: { seed: base(16), city: [["three", "N"]], pen: [50, 30] },
  R: { seed: base(17), city: [["three", "N"]] },
  S: { seed: base(18), city: [["three", "N"]], roads: ["M50,100 L50,70"], pen: [50, 30] },
  T: { seed: base(19), city: [["three", "N"]], roads: ["M50,100 L50,70"] },
  U: { seed: base(20), roads: ["M50,0 L50,100"] },
  Ug: { seed: base(20), roads: ["M50,0 L50,100"], garden: { x: 24, y: 35, w: 36, h: 52 } },
  V: { seed: base(21), roads: ["M50,100 Q50,50 0,50"] },
  Vg: { seed: base(21), roads: ["M50,100 Q50,50 0,50"], garden: { x: 73, y: 27, w: 42, h: 42 } },
  W: { seed: base(22), roads: J3, end: true },
  X: { seed: base(23), roads: [...J3, "M50,0 L50,42"], end: true },
  r1: { seed: river(0), river: ["M50,100 L50,58"], spring: true },
  r2: { seed: river(1), river: ["M0,50 L100,50"] },
  r3: { seed: river(2), river: ["M0,50 Q50,50 50,100"] },
  r4: { seed: river(3), river: ["M0,50 L100,50"], roads: ["M50,0 L50,100"] },
  r5: { seed: river(4), river: ["M0,50 Q50,50 50,100"], roads: ["M50,0 Q60,40 100,50"] },
  r6: { seed: river(5), river: ["M0,50 L100,50"], city: [["cap", "N"], ["cap", "S"]] },
  r7: { seed: river(6), river: ["M0,50 Q50,50 50,100"], city: [["corner", "N"]] },
  r8: { seed: river(7), river: ["M0,50 L100,50"], mon2: true, roads: ["M50,100 L50,82"] },
  r9: { seed: river(8), river: ["M0,50 L100,50"], city: [["cap", "N"]] },
  r10: { seed: river(9), river: ["M50,0 L50,42"], lake: true },
  gt1: { seed: river(20), city: [["cap", "N"]], roads: ["M100,50 Q50,50 50,26"], gate: [50, 20, 0] },
  gt2: { seed: river(21), city: [["cap", "N"]], roads: ["M0,50 Q50,50 50,26"], gate: [50, 20, 0] },
  gt3: { seed: river(22), city: [["cap", "N"]], roads: ["M50,100 L50,26"], gate: [50, 20, 0] },
  gt4: { seed: river(23), city: [["cap", "N"], ["cap", "S"]], roads: ["M0,50 L100,50"] },
  gt5: { seed: river(24), city: [["cap", "N"], ["cap", "S"]], roads: ["M100,50 Q50,50 50,74"], gate: [50, 80, 180] },
  gt6: { seed: river(25), city: [["corner", "N"]], roads: ["M50,100 L47,63"], gate: [46, 57, 135] },
  gt7: { seed: river(26), city: [["corner", "N"]], roads: ["M0,50 Q30,58 41,59"], gate: [46, 57, 135] },
};

const QUARTERS: Record<Dir, number> = { N: 0, E: 1, S: 2, W: 3 };
/** Each city shape facing north: its area, its wall (where it meets a field), and the sides it covers (0 north, 1 east...). */
const SHAPES: Record<CityShape, { fill: string; wall: string | null; sides: number[] }> = {
  full: { fill: "M0,0 L100,0 L100,100 L0,100 Z", wall: null, sides: [0, 1, 2, 3] },
  cap: { fill: "M0,0 L100,0 Q50,38 0,0 Z", wall: "M100,0 Q50,38 0,0", sides: [0] },
  corner: { fill: "M0,0 L100,0 L100,100 Q42,58 0,0 Z", wall: "M100,100 Q42,58 0,0", sides: [0, 1] },
  three: { fill: "M0,0 L100,0 L100,100 Q50,58 0,100 Z", wall: "M100,100 Q50,58 0,100", sides: [0, 1, 3] },
  band: { fill: "M0,0 Q50,30 100,0 L100,100 Q50,70 0,100 Z", wall: "M0,0 Q50,30 100,0 M0,100 Q50,70 100,100", sides: [1, 3] },
};

/** The monastery's building, and the small one on the river. */
export const MONASTERY = { x: 50, y: 48, w: 40, h: 46 };
export const SMALL_MONASTERY = { x: 50, y: 72, w: 24, h: 26 };
export const LAKE = { x: 50, y: 56, rx: 28, ry: 20 };
export const SPRING = { x: 50, y: 52, r: 10 };
export const VILLAGE = { x: 50, y: 50, r: 9 };

/* ------------------------------------------------------------------ paths and numbers */

/** Park–Miller random numbers, so a tile's details come out the same every time. */
export class Rand {
  constructor(private seed: number) {}
  next(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
}

/** A path of absolute M, L, Q, C, A and Z commands as a fine polyline. */
export function flatten(d: string): Pt[] {
  const tokens = d.match(/[MLQCAZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const pts: Pt[] = [];
  let i = 0;
  let cur: Pt = [0, 0];
  let start: Pt = [0, 0];
  let cmd = "M";
  const num = (): number => Number(tokens[i++]);
  const curve = (f: (t: number) => Pt): void => {
    for (let k = 1; k <= 48; k++) pts.push(f(k / 48));
  };
  while (i < tokens.length) {
    if (/^[a-z]$/i.test(tokens[i]!)) cmd = tokens[i++]!.toUpperCase();
    if (cmd === "M") {
      cur = [num(), num()];
      start = cur;
      pts.push(cur);
      cmd = "L";
    } else if (cmd === "L") {
      cur = [num(), num()];
      pts.push(cur);
    } else if (cmd === "Q") {
      const [x0, y0] = cur;
      const c: Pt = [num(), num()];
      const e: Pt = [num(), num()];
      curve((t) => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * c[0] + t * t * e[0], (1 - t) ** 2 * y0 + 2 * t * (1 - t) * c[1] + t * t * e[1]]);
      cur = e;
    } else if (cmd === "C") {
      const [x0, y0] = cur;
      const c1: Pt = [num(), num()];
      const c2: Pt = [num(), num()];
      const e: Pt = [num(), num()];
      const b = (t: number, a: number, p: number, q: number, z: number): number => (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * p + 3 * t * t * (1 - t) * q + t ** 3 * z;
      curve((t) => [b(t, x0, c1[0], c2[0], e[0]), b(t, y0, c1[1], c2[1], e[1])]);
      cur = e;
    } else if (cmd === "A") {
      const rx = num();
      const ry = num();
      num();
      const large = num();
      const sweep = num();
      const e: Pt = [num(), num()];
      pts.push(...arc(cur, e, rx, ry, large === 1, sweep === 1));
      cur = e;
    } else if (cmd === "Z") {
      cur = start;
      pts.push(cur);
      cmd = "M";
    } else i++;
  }
  return pts;
}

/** An arc without rotation, from the SVG spec's endpoint-to-centre conversion. */
function arc(from: Pt, to: Pt, rx: number, ry: number, large: boolean, sweep: boolean): Pt[] {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const scale = Math.max(1, Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)));
  rx *= scale;
  ry *= scale;
  const num = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx;
  const den = rx * rx * dy * dy + ry * ry * dx * dx;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cx = k * ((rx * dy) / ry) + (x1 + x2) / 2;
  const cy = k * (-(ry * dx) / rx) + (y1 + y2) / 2;
  const a1 = Math.atan2((y1 - cy) / ry, (x1 - cx) / rx);
  let da = Math.atan2((y2 - cy) / ry, (x2 - cx) / rx) - a1;
  if (sweep && da < 0) da += 2 * Math.PI;
  if (!sweep && da > 0) da -= 2 * Math.PI;
  const out: Pt[] = [];
  for (let s = 1; s <= 96; s++) {
    const a = a1 + (da * s) / 96;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
}

/** Points every `step` along a path, and its end. */
export function samples(d: string, step: number): Pt[] {
  const line = flatten(d);
  const out: Pt[] = [];
  if (line.length === 0) return out;
  let next = step;
  let walked = 0;
  out.push(line[0]!);
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    const len = Math.hypot(bx - ax, by - ay);
    while (len > 0 && walked + len >= next) {
      const f = (next - walked) / len;
      out.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
      next += step;
    }
    walked += len;
  }
  out.push(line[line.length - 1]!);
  return out;
}

/** A path of absolute M, L, Q, C and Z commands with every point moved by `f`. */
export function mapPath(d: string, f: (p: Pt) => Pt): string {
  const tokens = d.match(/[MLQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  let out = "";
  for (let i = 0; i < tokens.length; ) {
    const t = tokens[i]!;
    if (/^[a-z]$/i.test(t)) {
      out += t.toUpperCase();
      i++;
      continue;
    }
    const [x, y] = f([Number(t), Number(tokens[i + 1])]);
    out += `${round(x)},${round(y)} `;
    i += 2;
  }
  return out.trim();
}

const round = (n: number): number => Math.round(n * 10) / 10;

/** A point of a tile, turned clockwise `q` quarter turns about its middle. */
export const turnPt = (p: Pt, q: number): Pt => townsTurnPoint(p, ((q % 4) + 4) % 4);

/** Where a point of a tile is on the map, with the tile as it lies. */
export const onMapPt = (t: TownsPlaced, p: Pt): Pt => {
  const [x, y] = turnPt(p, t.rot);
  return [t.x * 100 + x, t.y * 100 + y];
};

/** A path of a tile, placed on the map as the tile lies. */
export const onMap = (t: TownsPlaced, d: string): string => mapPath(d, (p) => onMapPt(t, p));

/* ------------------------------------------------------------------ segments */

/** The rule segment that owns the port at a point on the tile's edge, if the point is on an edge. */
function segmentAtEdge(kind: TownsKind, [x, y]: Pt): number | undefined {
  const third = (v: number): number => (v < 33.4 ? 0 : v < 66.7 ? 1 : 2);
  let port: number | undefined;
  if (y <= 0.01) port = third(x);
  else if (x >= 99.99) port = 3 + third(y);
  else if (y >= 99.99) port = 8 - third(x);
  else if (x <= 0.01) port = 11 - third(y);
  if (port === undefined) return undefined;
  const seg = townsTile(kind).segments.findIndex((s) => s.ports.includes(port));
  return seg >= 0 ? seg : undefined;
}

export interface CityPart {
  seg: number;
  fill: string;
  wall: string | null;
}

export interface RoadPart {
  seg: number;
  d: string;
}

export interface FieldPart {
  seg: number;
  /** The field's area, as an outline. */
  area: string;
  /** Its edges inside the tile (against roads, rivers and cities), for a fence. */
  fence: string;
}

export interface Spot {
  x: number;
  y: number;
  /** A turn for a house, or a size for a tree. */
  a: number;
  seg: number;
}

export interface TileGeometry {
  cities: CityPart[];
  roads: RoadPart[];
  fields: FieldPart[];
  /** The monastery or garden, as a box, and its segment. */
  cloister: { seg: number; x: number; y: number; w: number; h: number; garden: boolean } | null;
  /** Free places in the fields, for trees. */
  treeSpots: Spot[];
}

const cache = new Map<TownsKind, TileGeometry>();

/** Everything about a kind of tile's shapes, worked out once. */
export function tileGeometry(kind: TownsKind): TileGeometry {
  let g = cache.get(kind);
  if (!g) cache.set(kind, (g = build(kind)));
  return g;
}

function build(kind: TownsKind): TileGeometry {
  const art = ART[kind];
  const segs = townsTile(kind).segments;
  const cities: CityPart[] = (art.city ?? []).map(([shape, dir]) => {
    const q = dir ? QUARTERS[dir] : 0;
    const s = SHAPES[shape];
    const side = (s.sides[0]! + q) % 4;
    const seg = segs.findIndex((x) => x.type === "city" && x.ports.includes(side * 3 + 1));
    return { seg, fill: mapPath(s.fill, (p) => turnPt(p, q)), wall: s.wall ? mapPath(s.wall, (p) => turnPt(p, q)) : null };
  });
  const roads: RoadPart[] = (art.roads ?? []).map((d) => {
    const line = flatten(d);
    const seg = segmentAtEdge(kind, line[0]!) ?? segmentAtEdge(kind, line[line.length - 1]!) ?? -1;
    return { seg, d };
  });
  const cloisterSeg = segs.findIndex((s) => s.type === "monastery" || s.type === "garden");
  let cloister: TileGeometry["cloister"] = null;
  if (cloisterSeg >= 0) {
    const box = art.garden ?? (art.mon2 ? SMALL_MONASTERY : MONASTERY);
    cloister = { seg: cloisterSeg, ...box, garden: !!art.garden };
  }
  const grid = new FieldGrid(kind, cities, roads, cloister);
  return { cities, roads, fields: grid.fields(), cloister, treeSpots: grid.treeSpots() };
}

/* ------------------------------------------------------------------ fields */

/** Cells across a tile for working out the fields: each is 2 units square. */
const N = 50;
const CELL = 100 / N;

const inPolygon = (poly: Pt[], [x, y]: Pt): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const distToLine = (line: Pt[], [x, y]: Pt): number => {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
};

/** The tile as a grid of cells: which are field (not road, river, city or building), and which field each is. */
class FieldGrid {
  private readonly free: boolean[] = new Array<boolean>(N * N).fill(true);
  private readonly owner: number[] = new Array<number>(N * N).fill(-1);
  private readonly seeds: { seg: number; at: Pt }[];

  constructor(
    readonly kind: TownsKind,
    cities: CityPart[],
    roads: RoadPart[],
    cloister: TileGeometry["cloister"],
  ) {
    const art = ART[kind];
    const polys = cities.map((c) => flatten(c.fill));
    const roadLines = roads.map((r) => flatten(r.d));
    const rivers = (art.river ?? []).map(flatten);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const p: Pt = [(i + 0.5) * CELL, (j + 0.5) * CELL];
        const blocked =
          polys.some((poly) => inPolygon(poly, p)) ||
          roadLines.some((l) => distToLine(l, p) < 5.5) ||
          rivers.some((l) => distToLine(l, p) < 8.5) ||
          (art.lake === true && ((p[0] - LAKE.x) / (LAKE.rx + 2)) ** 2 + ((p[1] - LAKE.y) / (LAKE.ry + 2)) ** 2 < 1) ||
          (art.spring === true && Math.hypot(p[0] - SPRING.x, p[1] - SPRING.y) < SPRING.r + 2) ||
          (art.end === true && Math.hypot(p[0] - VILLAGE.x, p[1] - VILLAGE.y) < VILLAGE.r + 2) ||
          (art.gate !== undefined && Math.hypot(p[0] - art.gate[0], p[1] - art.gate[1]) < 9) ||
          (cloister !== null && Math.abs(p[0] - cloister.x) < cloister.w / 2 + 1 && Math.abs(p[1] - cloister.y) < cloister.h / 2 + 1);
        this.free[j * N + i] = !blocked;
      }
    this.seeds = townsTile(kind)
      .segments.map((s, seg) => ({ s, seg }))
      .filter(({ s }) => s.type === "field")
      .map(({ s, seg }) => ({ seg, at: s.at as Pt }));
    // Every field cell goes to the nearest field's spot it can reach without crossing a road, river or city.
    const queue: number[] = [];
    for (const { seg, at } of this.seeds) {
      const c = this.nearestFree(at);
      if (c < 0 || this.owner[c] !== -1) continue;
      this.owner[c] = seg;
      queue.push(c);
    }
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q]!;
      const i = c % N;
      const j = Math.floor(c / N);
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (!this.free[n] || this.owner[n] !== -1) continue;
        this.owner[n] = this.owner[c]!;
        queue.push(n);
      }
    }
  }

  private nearestFree([x, y]: Pt): number {
    let best = -1;
    let bestD = Infinity;
    for (let c = 0; c < N * N; c++) {
      if (!this.free[c]) continue;
      const d = Math.hypot(((c % N) + 0.5) * CELL - x, (Math.floor(c / N) + 0.5) * CELL - y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private at(i: number, j: number): number {
    return i < 0 || j < 0 || i >= N || j >= N ? -2 : this.owner[j * N + i]!;
  }

  fields(): FieldPart[] {
    return this.seeds.map(({ seg }) => {
      const loops = this.outline(seg);
      const area = loops.map((l) => `M${l.map(([x, y]) => `${x},${y}`).join(" L")} Z`).join(" ");
      return { seg, area, fence: fenceOf(loops) };
    });
  }

  /** The outline of a field's cells, as closed loops of corner points, straight runs merged and small steps smoothed. */
  private outline(seg: number): Pt[][] {
    // Edges between this field's cells and anything else, clockwise round the field, keyed by where they start.
    const next = new Map<string, Pt[]>();
    const add = (a: Pt, b: Pt): void => {
      const k = `${a[0]},${a[1]}`;
      (next.get(k) ?? next.set(k, []).get(k)!).push(b);
    };
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        if (this.at(i, j) !== seg) continue;
        if (this.at(i, j - 1) !== seg) add([i, j], [i + 1, j]);
        if (this.at(i + 1, j) !== seg) add([i + 1, j], [i + 1, j + 1]);
        if (this.at(i, j + 1) !== seg) add([i + 1, j + 1], [i, j + 1]);
        if (this.at(i - 1, j) !== seg) add([i, j + 1], [i, j]);
      }
    const loops: Pt[][] = [];
    for (const [startKey, ends] of next) {
      while (ends.length > 0) {
        const start = startKey.split(",").map(Number) as Pt;
        const loop: Pt[] = [start];
        let cur = ends.pop()!;
        let guard = 0;
        while ((cur[0] !== start[0] || cur[1] !== start[1]) && guard++ < 10000) {
          loop.push(cur);
          const more = next.get(`${cur[0]},${cur[1]}`);
          if (!more || more.length === 0) break;
          cur = more.pop()!;
        }
        loops.push(simplify(loop.map(([x, y]) => [x * CELL, y * CELL] as Pt)));
      }
    }
    return loops.filter((l) => l.length >= 3);
  }

  /** Places for trees: well inside a field, away from its edges, the tile's edges and where a piece would stand. */
  treeSpots(): Spot[] {
    const rand = new Rand(ART[this.kind].seed + 7);
    const spots: Spot[] = [];
    const pieces = townsTile(this.kind).segments.map((s) => s.at as Pt);
    for (let j = 4; j < N - 4; j += 3)
      for (let i = 4; i < N - 4; i += 3) {
        const seg = this.owner[j * N + i]!;
        if (seg < 0) continue;
        let clear = true;
        for (let dj = -3; dj <= 3 && clear; dj++) for (let di = -3; di <= 3 && clear; di++) if (this.at(i + di, j + dj) !== seg) clear = false;
        if (!clear) continue;
        const x = (i + 0.5) * CELL + (rand.next() - 0.5) * 3;
        const y = (j + 0.5) * CELL + (rand.next() - 0.5) * 3;
        if (pieces.some(([px, py]) => Math.hypot(px - x, py - y) < 16)) continue;
        spots.push({ x, y, a: 5 + rand.next() * 3, seg });
      }
    // Shuffled, so a style that wants a few trees takes the first few and they spread out.
    for (let i = spots.length - 1; i > 0; i--) {
      const k = Math.floor(rand.next() * (i + 1));
      [spots[i], spots[k]] = [spots[k]!, spots[i]!];
    }
    return spots;
  }
}

/** Drops corners on straight runs, and cuts across the small steps of the grid so curves look like curves. */
function simplify(loop: Pt[]): Pt[] {
  const out: Pt[] = [];
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const a = loop[(i - 1 + n) % n]!;
    const b = loop[i]!;
    const c = loop[(i + 1) % n]!;
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b);
  }
  // A step is one short edge between two longer ones at a corner: replace its corner pair with their middle.
  const onEdge = (p: Pt): boolean => p[0] === 0 || p[1] === 0 || p[0] === 100 || p[1] === 100;
  const smooth: Pt[] = [];
  for (let i = 0; i < out.length; i++) {
    const p = out[i]!;
    const q = out[(i + 1) % out.length]!;
    if (!onEdge(p) && !onEdge(q) && Math.hypot(q[0] - p[0], q[1] - p[1]) <= CELL * 1.01) {
      smooth.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
      i++;
    } else smooth.push(p);
  }
  return smooth.length >= 3 ? smooth : out;
}

/** The parts of a field's outline that aren't the tile's own edge, as open lines. */
function fenceOf(loops: Pt[][]): string {
  const onSide = (a: Pt, b: Pt): boolean => (a[0] === 0 && b[0] === 0) || (a[0] === 100 && b[0] === 100) || (a[1] === 0 && b[1] === 0) || (a[1] === 100 && b[1] === 100);
  let d = "";
  for (const loop of loops) {
    const n = loop.length;
    // Start just after a stretch of the tile's edge, so each fence is one unbroken line.
    let start = loop.findIndex((p, i) => onSide(loop[(i - 1 + n) % n]!, p));
    if (start < 0) start = 0;
    let open = false;
    for (let k = 0; k <= n; k++) {
      const a = loop[(start + k) % n]!;
      const b = loop[(start + k + 1) % n]!;
      if (k === n || onSide(a, b)) {
        open = false;
        continue;
      }
      if (!open) d += `M${round(a[0])},${round(a[1])} `;
      d += `L${round(b[0])},${round(b[1])} `;
      open = true;
    }
  }
  return d.trim();
}

/* ------------------------------------------------------------------ houses */

const houseCache = new Map<string, Spot[]>();

/** Places for houses in a tile's cities, about `spacing` apart, clear of the walls and the pennant. */
export function houseSpots(kind: TownsKind, spacing: number): Spot[] {
  const key = `${kind}:${spacing}`;
  let out = houseCache.get(key);
  if (out) return out;
  out = [];
  const art = ART[kind];
  const rand = new Rand(art.seed + spacing);
  for (const c of tileGeometry(kind).cities) {
    const poly = flatten(c.fill);
    const wall = c.wall ? flatten(c.wall) : null;
    for (let y = spacing / 2; y < 100; y += spacing)
      for (let x = spacing / 2 + ((Math.round(y / spacing) % 2) * spacing) / 2; x < 100; x += spacing) {
        const p: Pt = [x + (rand.next() - 0.5) * spacing * 0.4, y + (rand.next() - 0.5) * spacing * 0.4];
        if (!inPolygon(poly, p)) continue;
        if (wall && distToLine(wall, p) < 8) continue;
        if (p[0] < 5 || p[1] < 5 || p[0] > 95 || p[1] > 95) continue;
        if (art.pen && Math.hypot(p[0] - art.pen[0], p[1] - art.pen[1]) < 11) continue;
        out.push({ x: p[0], y: p[1], a: (rand.next() - 0.5) * 50, seg: c.seg });
      }
  }
  houseCache.set(key, out);
  return out;
}
