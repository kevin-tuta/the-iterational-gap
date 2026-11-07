import type { TownsKind, TownsTheme } from "@dtg/protocol";

/**
 * Tile Towns' art, ported from docs/tile-towns-art.html (the agreed reference). Tiles are data: what each
 * kind of tile shows (its roads, river, city shapes, monastery, garden, pennant). A theme is a set of drawing
 * functions, one per feature (field, city with its walls, road, river, spring, lake, monastery, garden,
 * pennant, crossroads), plus the pieces. City walls are drawn only where a city meets a field. Everything is
 * drawn as SVG markup in a 100 × 100 box, and handed out as data URLs the map lays as images.
 */

/* ------------------------------------------------------------------ what each tile shows */

type CityShape = "full" | "cap" | "corner" | "three" | "band";
type Dir = "N" | "E" | "S" | "W";

interface TileArt {
  /** The tile's place in the reference page, which seeds its scribbles and grass. */
  seed: number;
  roads?: readonly string[];
  river?: readonly string[];
  city?: readonly (readonly [CityShape, Dir?])[];
  mon?: boolean;
  /** A small monastery, on a river tile. */
  mon2?: boolean;
  garden?: readonly [number, number];
  pen?: readonly [number, number];
  /** A village where roads end. */
  end?: boolean;
  spring?: boolean;
  lake?: boolean;
}

const J3 = ["M0,50 L42,50", "M100,50 L58,50", "M50,100 L50,58"];
const base = (i: number): number => 97 + i * 31;
const river = (i: number): number => 97 + (i + 50) * 31;

const ART: Record<TownsKind, TileArt> = {
  A: { seed: base(0), mon: true, roads: ["M50,100 L50,64"] },
  B: { seed: base(1), mon: true },
  C: { seed: base(2), city: [["full"]], pen: [50, 50] },
  D: { seed: base(3), city: [["cap", "N"]], roads: ["M0,50 L100,50"] },
  E: { seed: base(4), city: [["cap", "N"]] },
  Eg: { seed: base(4), city: [["cap", "N"]], garden: [50, 70] },
  F: { seed: base(5), city: [["band", "N"]], pen: [50, 50] },
  G: { seed: base(6), city: [["band", "E"]] },
  H: { seed: base(7), city: [["cap", "E"], ["cap", "W"]] },
  Hg: { seed: base(7), city: [["cap", "E"], ["cap", "W"]], garden: [50, 50] },
  I: { seed: base(8), city: [["cap", "N"], ["cap", "E"]] },
  J: { seed: base(9), city: [["cap", "N"]], roads: ["M50,100 Q50,50 100,50"] },
  K: { seed: base(10), city: [["cap", "N"]], roads: ["M50,100 Q50,50 0,50"] },
  L: { seed: base(11), city: [["cap", "N"]], roads: J3, end: true },
  M: { seed: base(12), city: [["corner", "N"]], pen: [72, 24] },
  N: { seed: base(13), city: [["corner", "N"]] },
  Ng: { seed: base(13), city: [["corner", "N"]], garden: [28, 72] },
  O: { seed: base(14), city: [["corner", "N"]], roads: ["M50,100 Q50,50 0,50"], pen: [72, 24] },
  P: { seed: base(15), city: [["corner", "N"]], roads: ["M50,100 Q50,50 0,50"] },
  Q: { seed: base(16), city: [["three", "N"]], pen: [50, 30] },
  R: { seed: base(17), city: [["three", "N"]] },
  S: { seed: base(18), city: [["three", "N"]], roads: ["M50,100 L50,70"], pen: [50, 30] },
  T: { seed: base(19), city: [["three", "N"]], roads: ["M50,100 L50,70"] },
  U: { seed: base(20), roads: ["M50,0 L50,100"] },
  Ug: { seed: base(20), roads: ["M50,0 L50,100"], garden: [24, 30] },
  V: { seed: base(21), roads: ["M50,100 Q50,50 0,50"] },
  Vg: { seed: base(21), roads: ["M50,100 Q50,50 0,50"], garden: [72, 28] },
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
  r9: { seed: river(8), river: ["M0,50 L100,50"], city: [["cap", "N"]], roads: ["M0,78 Q50,70 100,78"] },
  r10: { seed: river(9), river: ["M50,0 L50,42"], lake: true },
};

const ROT: Record<Dir, number> = { N: 0, E: 90, S: 180, W: 270 };
/** Each city shape: its fill, and its wall (where it meets a field; a city on all four sides has none). */
const SHAPES: Record<CityShape, readonly [string, string | null]> = {
  full: ["M0,0 L100,0 L100,100 L0,100 Z", null],
  cap: ["M0,0 L100,0 Q50,38 0,0 Z", "M100,0 Q50,38 0,0"],
  corner: ["M0,0 L100,0 L100,100 Q42,58 0,0 Z", "M100,100 Q42,58 0,0"],
  three: ["M0,0 L100,0 L100,100 Q50,58 0,100 Z", "M100,100 Q50,58 0,100"],
  band: ["M0,0 Q50,30 100,0 L100,100 Q50,70 0,100 Z", "M0,0 Q50,30 100,0 M0,100 Q50,70 100,100"],
};

/* ------------------------------------------------------------------ drawing helpers */

/** An SVG element being built; written out as markup at the end. */
interface El {
  tag: string;
  attrs: Record<string, string | number>;
  kids: El[];
}

function el(tag: string, attrs: Record<string, string | number>, parent?: El): El {
  const e: El = { tag, attrs, kids: [] };
  parent?.kids.push(e);
  return e;
}

const esc = (v: string | number): string => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function markup(e: El): string {
  const attrs = Object.entries(e.attrs)
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join("");
  return e.kids.length ? `<${e.tag}${attrs}>${e.kids.map(markup).join("")}</${e.tag}>` : `<${e.tag}${attrs}/>`;
}

/** The reference page's random numbers (Park–Miller), so scribbles and grass come out the same. */
class Rand {
  constructor(private seed: number) {}
  next(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
}

type Pt = [number, number];

/** A path of absolute M, L, Q, C, A and Z commands as a fine polyline. */
function flatten(d: string): Pt[] {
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

/** Points every `step` along a path, and its end (as the reference's getPointAtLength loop). */
function samples(d: string, step: number): Pt[] {
  const line = flatten(d);
  const out: Pt[] = [];
  if (line.length === 0) return out;
  let next = 0;
  let walked = 0;
  out.push(line[0]!);
  next = step;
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

/** Drawing context for one picture: its random numbers and its clip-path ids. */
class Pen {
  private uid = 0;
  constructor(readonly rand: Rand) {}
  rnd(): number {
    return this.rand.next();
  }
  /** A path redrawn by hand: every few units nudged at random by up to `amount`. */
  wob(d: string, amount: number, step = 4): string {
    return d
      .split(/(?=M)/)
      .map((seg) =>
        samples(seg, step)
          .map((q, i) => `${i ? "L" : "M"}${(q[0] + (this.rnd() - 0.5) * amount).toFixed(1)},${(q[1] + (this.rnd() - 0.5) * amount).toFixed(1)}`)
          .join(" "),
      )
      .join(" ");
  }
  clip(w: El, d: string): string {
    const id = `k${++this.uid}`;
    el("path", { d }, el("clipPath", { id }, w));
    return `url(#${id})`;
  }
}

const small = (g: El, x: number, y: number, s: number): El => el("g", { transform: `translate(${x} ${y}) scale(${s}) translate(-50 -50)` }, g);

/* ------------------------------------------------------------------ themes */

/** One theme: a drawing function per feature, the pieces, and the colours around the map. */
export interface TownsArt {
  bg(g: El, p: Pen): void;
  city(w: El, fill: string, wall: string | null, p: Pen): void;
  road(g: El, d: string, p: Pen): void;
  river(g: El, d: string, p: Pen): void;
  spring(g: El, p: Pen): void;
  lake(g: El, p: Pen): void;
  mon(g: El, p: Pen): void;
  garden(g: El, p: Pen): void;
  pen(g: El, x: number, y: number, p: Pen): void;
  end(g: El, p: Pen): void;
  /** A follower or the abbot in a player's colour, standing on (0, 0), about 30 across. */
  piece(g: El, kind: "follower" | "abbot", colour: string, p: Pen): void;
  /** The table under the map, the outline of a place the tile fits, and of the last tile laid. */
  table: string;
  spot: string;
  last: string;
}

const MEEPLE =
  "M0,-15 C5,-15 7,-11 6,-7 C11,-6 17,-4 17,0 C17,3 13,3 9,2 L12,13 C12,15 10,15 8,15 L3,15 L0,9 L-3,15 L-8,15 C-10,15 -12,15 -12,13 L-9,2 C-13,3 -17,3 -17,0 C-17,-4 -11,-6 -6,-7 C-7,-11 -5,-15 0,-15 Z";
const ABBOT = "M0,-17 C6,-17 8,-12 7,-8 C11,-4 12,6 13,15 L-13,15 C-12,6 -11,-4 -7,-8 C-8,-12 -6,-17 0,-17 Z";

const classic: TownsArt = {
  bg: (g, p) => {
    el("rect", { x: 0, y: 0, width: 100, height: 100, fill: "#8fbf5c" }, g);
    for (let i = 0; i < 12; i++) el("circle", { cx: 8 + p.rnd() * 84, cy: 8 + p.rnd() * 84, r: 1.2, fill: "#7aa94b" }, g);
  },
  city: (w, f, wall) => {
    el("path", { d: f, fill: "#d8b878" }, w);
    if (wall) el("path", { d: wall, fill: "none", stroke: "#7a5a33", "stroke-width": 3.5, "stroke-linecap": "round" }, w);
    const houses = wall ? [[38, 6]] : [[22, 22], [70, 26], [26, 70], [72, 72]];
    for (const [x, y] of houses) el("rect", { x: x!, y: y!, width: 9, height: 7, fill: "#b2563a", stroke: "#6d3322", "stroke-width": 0.8 }, w);
  },
  road: (g, d) => {
    el("path", { d, fill: "none", stroke: "#6f6a5c", "stroke-width": 10, "stroke-linecap": "round" }, g);
    el("path", { d, fill: "none", stroke: "#efe7d2", "stroke-width": 7, "stroke-linecap": "round" }, g);
  },
  river: (g, d) => {
    el("path", { d, fill: "none", stroke: "#3d7fc4", "stroke-width": 15 }, g);
    el("path", { d, fill: "none", stroke: "#a8d2f2", "stroke-width": 1.2, "stroke-dasharray": "6 7" }, g);
  },
  spring: (g) => {
    el("circle", { cx: 50, cy: 52, r: 10, fill: "#3d7fc4" }, g);
    el("circle", { cx: 50, cy: 52, r: 4, fill: "#a8d2f2" }, g);
  },
  lake: (g) => {
    el("ellipse", { cx: 50, cy: 56, rx: 28, ry: 20, fill: "#3d7fc4" }, g);
    el("path", { d: "M36,56 q4,-3 8,0 q4,3 8,0 M50,64 q4,-3 8,0", fill: "none", stroke: "#a8d2f2", "stroke-width": 1.2 }, g);
  },
  mon: (g) => {
    el("rect", { x: 36, y: 44, width: 28, height: 22, fill: "#efe2c4", stroke: "#6d5a3a", "stroke-width": 1.5 }, g);
    el("path", { d: "M32,46 L50,30 L68,46 Z", fill: "#b2563a", stroke: "#6d3322", "stroke-width": 1.5 }, g);
    el("rect", { x: 46, y: 54, width: 8, height: 12, fill: "#6d5a3a" }, g);
    el("path", { d: "M50,20 L50,30 M46,24 L54,24", stroke: "#6d3322", "stroke-width": 2 }, g);
  },
  garden: (g) => {
    el("rect", { x: 30, y: 30, width: 40, height: 40, rx: 6, fill: "#5f9a3a", stroke: "#3f6e24", "stroke-width": 2.5 }, g);
    const flowers: [number, number, string][] = [[40, 40, "#e5527a"], [60, 40, "#f2c94c"], [40, 60, "#f2c94c"], [60, 60, "#e5527a"], [50, 50, "#fff"]];
    for (const [cx, cy, fill] of flowers) el("circle", { cx, cy, r: 5, fill }, g);
  },
  pen: (g, x, y) => {
    el("path", { d: `M${x - 6},${y - 6} L${x + 6},${y - 6} L${x + 6},${y + 2} L${x},${y + 8} L${x - 6},${y + 2} Z`, fill: "#2f5fa8", stroke: "#f4efe2", "stroke-width": 1.5 }, g);
  },
  end: (g) => {
    el("circle", { cx: 50, cy: 50, r: 9, fill: "#efe7d2", stroke: "#6f6a5c", "stroke-width": 1.5 }, g);
    el("rect", { x: 45, y: 45, width: 10, height: 8, fill: "#b2563a" }, g);
  },
  piece: (g, kind, colour) => {
    el("path", { d: kind === "abbot" ? ABBOT : MEEPLE, fill: colour, stroke: "#1d1a14", "stroke-width": 2, "stroke-linejoin": "round" }, g);
    if (kind === "abbot") el("path", { d: "M-8,3 L8,3 M0,-4 L0,12", stroke: "#1d1a14", "stroke-width": 1.6, opacity: 0.6 }, g);
  },
  table: "#3f5a2c",
  spot: "#fff4b8",
  last: "#ffd23f",
};

const scribble: TownsArt = {
  bg: (g, p) => {
    el("rect", { x: 0, y: 0, width: 100, height: 100, fill: "#fffdf5" }, g);
    let d = "";
    for (let y = 6; y < 100; y += 9) d += `${p.wob(`M2,${y} L98,${y + 3}`, 3, 6)} `;
    el("path", { d, fill: "none", stroke: "#58c24a", "stroke-width": 2.4, "stroke-linecap": "round", opacity: 0.7 }, g);
  },
  city: (w, f, wall, p) => {
    let z = "M-5,0";
    for (let y = 0; y < 105; y += 5) z += ` L${y % 10 ? 105 : -5},${y + p.rnd() * 3}`;
    el("path", { d: p.wob(z, 2, 5), fill: "none", stroke: "#f2a93b", "stroke-width": 4, "stroke-linejoin": "round", "clip-path": p.clip(w, f) }, w);
    if (wall) for (let k = 0; k < 2; k++) el("path", { d: p.wob(wall, 3, 3), fill: "none", stroke: "#d2462f", "stroke-width": 2.6, "stroke-linecap": "round" }, w);
    const houses = wall ? [[38, 2]] : [[20, 20], [60, 22], [24, 60], [62, 62]];
    for (const [x, y] of houses as [number, number][])
      el("path", { d: p.wob(`M${x},${y + 16} L${x},${y + 6} L${x + 8},${y} L${x + 16},${y + 6} L${x + 16},${y + 16}`, 2, 3), fill: "none", stroke: "#7b3fa0", "stroke-width": 2.4, "stroke-linejoin": "round" }, w);
  },
  road: (g, d, p) => {
    for (let k = 0; k < 2; k++) el("path", { d: p.wob(d, 3, 4), fill: "none", stroke: "#7d7d86", "stroke-width": 5.5, "stroke-linecap": "round", opacity: 0.85 }, g);
  },
  river: (g, d, p) => {
    for (let k = 0; k < 3; k++) el("path", { d: p.wob(d, 5, 4), fill: "none", stroke: "#3b8fe0", "stroke-width": 5, "stroke-linecap": "round", opacity: 0.75 }, g);
  },
  spring: (g, p) => {
    el("path", { d: p.wob("M50,42 A10,10 0 1 1 49.9,42", 2, 2), fill: "#9fd0ff", stroke: "#3b8fe0", "stroke-width": 3 }, g);
  },
  lake: (g, p) => {
    el("path", { d: p.wob("M22,56 C22,30 78,30 78,56 C78,80 22,80 22,56 Z", 3, 3), fill: "#9fd0ff", stroke: "#3b8fe0", "stroke-width": 3 }, g);
  },
  mon: (g, p) => {
    el("path", { d: p.wob("M36,66 L36,46 L64,46 L64,66 Z", 2.5, 3), fill: "#ffe9a8", stroke: "#3b6fd1", "stroke-width": 2.6, "stroke-linejoin": "round" }, g);
    el("path", { d: p.wob("M32,47 L50,28 L68,47", 2.5, 3), fill: "none", stroke: "#d2462f", "stroke-width": 3 }, g);
    el("path", { d: p.wob("M50,28 L50,16 M45,21 L55,21", 1.5, 2), fill: "none", stroke: "#7b3fa0", "stroke-width": 2.6 }, g);
  },
  garden: (g, p) => {
    const flowers: [number, number, string][] = [[34, 38, "#e5527a"], [58, 34, "#f2a93b"], [42, 58, "#7b3fa0"], [64, 56, "#e5527a"]];
    for (const [x, y, fill] of flowers) {
      el("path", { d: p.wob(`M${x},${y + 18} L${x},${y + 4}`, 1.5, 2), fill: "none", stroke: "#2f9a3a", "stroke-width": 3.5 }, g);
      el("circle", { cx: x, cy: y, r: 6, fill }, g);
    }
  },
  pen: (g, x, y, p) => {
    el("path", { d: p.wob(`M${x - 7},${y + 7} L${x},${y - 8} L${x + 7},${y + 7} L${x - 8},${y - 2} L${x + 8},${y - 2} Z`, 1.5, 2), fill: "none", stroke: "#3b6fd1", "stroke-width": 2.4, "stroke-linejoin": "round" }, g);
  },
  end: (g, p) => {
    el("path", { d: p.wob("M50,40 A10,10 0 1 1 49.9,40", 2, 2), fill: "#ffe9a8", stroke: "#d2462f", "stroke-width": 2.6 }, g);
  },
  piece: (g, kind, colour, p) => {
    const d = kind === "abbot" ? ABBOT : MEEPLE;
    // Coloured in, over the lines, then outlined twice by hand.
    el("path", { d: p.wob(d, 2.5, 3), fill: colour, opacity: 0.9 }, g);
    for (let k = 0; k < 2; k++) el("path", { d: p.wob(d, 2.2, 3), fill: "none", stroke: "#2b2b33", "stroke-width": 2.2, "stroke-linejoin": "round" }, g);
    if (kind === "abbot") el("path", { d: p.wob("M0,-3 L0,11 M-6,2 L6,2", 1.2, 2), fill: "none", stroke: "#2b2b33", "stroke-width": 2 }, g);
  },
  table: "#efe6cc",
  spot: "#e5527a",
  last: "#3b8fe0",
};

const davinci: TownsArt = {
  bg: (g, p) => {
    el("rect", { x: 0, y: 0, width: 100, height: 100, fill: "#ead9b0" }, g);
    el("rect", { x: 1, y: 1, width: 98, height: 98, fill: "none", stroke: "#b99a62", "stroke-width": 0.6 }, g);
    let d = "";
    for (let i = 0; i < 20; i++) {
      const x = 6 + p.rnd() * 86;
      const y = 8 + p.rnd() * 86;
      d += `M${x},${y} q1.5,-4 3,-5 M${x + 2},${y} q.5,-3 1.5,-4 `;
    }
    el("path", { d, fill: "none", stroke: "#7b5a32", "stroke-width": 0.5, opacity: 0.8 }, g);
  },
  city: (w, f, wall, p) => {
    const c = p.clip(w, f);
    el("path", { d: f, fill: "#dcc391" }, w);
    let h = "";
    for (let i = -100; i < 200; i += 3.2) h += `M${i},0 L${i + 100},100 `;
    for (let i = 0; i < 300; i += 5.5) h += `M${i},0 L${i - 100},100 `;
    el("path", { d: h, fill: "none", stroke: "#5b3a1e", "stroke-width": 0.35, opacity: 0.75, "clip-path": c }, w);
    if (wall) {
      el("path", { d: wall, fill: "none", stroke: "#3e2612", "stroke-width": 1.4 }, w);
      el("path", { d: wall, fill: "none", stroke: "#3e2612", "stroke-width": 0.5, transform: "translate(0 -2.5)", opacity: 0.7 }, w);
    }
    const towers = wall ? [[46, 2]] : [[30, 26], [66, 30], [46, 62]];
    for (const [x, y] of towers as [number, number][])
      el("path", { d: `M${x - 4},${y + 14} L${x - 4},${y + 4} L${x},${y} L${x + 4},${y + 4} L${x + 4},${y + 14} M${x - 4},${y + 4} L${x + 4},${y + 4}`, fill: "#e2cc9c", stroke: "#3e2612", "stroke-width": 0.8 }, w);
  },
  road: (g, d) => {
    el("path", { d, fill: "none", stroke: "#3e2612", "stroke-width": 8.5 }, g);
    el("path", { d, fill: "none", stroke: "#ead9b0", "stroke-width": 7 }, g);
    el("path", { d, fill: "none", stroke: "#7b5a32", "stroke-width": 0.4, "stroke-dasharray": "1.5 3" }, g);
  },
  river: (g, d) => {
    el("path", { d, fill: "none", stroke: "#3e2612", "stroke-width": 15 }, g);
    el("path", { d, fill: "none", stroke: "#d6c79f", "stroke-width": 13.4 }, g);
    for (const o of [-3.5, 0, 3.5]) el("path", { d, fill: "none", stroke: "#4a5f6a", "stroke-width": 0.45, "stroke-dasharray": "5 2 1 2", transform: `translate(${o * 0.3} ${o})` }, g);
  },
  spring: (g) => {
    el("circle", { cx: 50, cy: 52, r: 10, fill: "#d6c79f", stroke: "#3e2612", "stroke-width": 1 }, g);
    for (const r of [3, 6]) el("circle", { cx: 50, cy: 52, r, fill: "none", stroke: "#4a5f6a", "stroke-width": 0.5 }, g);
  },
  lake: (g, p) => {
    el("ellipse", { cx: 50, cy: 56, rx: 28, ry: 20, fill: "#d6c79f", stroke: "#3e2612", "stroke-width": 1 }, g);
    let d = "";
    for (let y = 42; y < 74; y += 3.5) d += `M${30 + p.rnd() * 6},${y} q10,-1.5 ${30 + p.rnd() * 8},0 `;
    el("path", { d, fill: "none", stroke: "#4a5f6a", "stroke-width": 0.45 }, g);
  },
  mon: (g) => {
    el("path", { d: "M34,66 L34,48 L66,48 L66,66 Z M34,48 Q50,26 66,48 M50,33 L50,22 M47,25 L53,25 M44,66 L44,56 Q50,50 56,56 L56,66", fill: "#e2cc9c", stroke: "#3e2612", "stroke-width": 1 }, g);
    let h = "";
    for (let x = 35; x < 66; x += 2.4) h += `M${x},49 L${x - 3},66 `;
    el("path", { d: h, fill: "none", stroke: "#5b3a1e", "stroke-width": 0.3, opacity: 0.6 }, g);
  },
  garden: (g) => {
    el("rect", { x: 28, y: 28, width: 44, height: 44, fill: "#e2cc9c", stroke: "#3e2612", "stroke-width": 1.4 }, g);
    el("path", { d: "M28,50 L72,50 M50,28 L50,72", stroke: "#3e2612", "stroke-width": 0.8 }, g);
    for (const [px, py] of [[39, 39], [61, 39], [39, 61], [61, 61]] as [number, number][])
      for (let a = 0; a < 6; a++) {
        const t = (a * Math.PI) / 3;
        const cx = px + Math.cos(t) * 3.5;
        const cy = py + Math.sin(t) * 3.5;
        el("ellipse", { cx, cy, rx: 2.8, ry: 1.4, transform: `rotate(${a * 60} ${cx} ${cy})`, fill: "#ead9b0", stroke: "#3e2612", "stroke-width": 0.5 }, g);
      }
  },
  pen: (g, x, y) => {
    el("path", { d: `M${x - 6},${y - 6} L${x + 6},${y - 6} L${x + 6},${y + 1} Q${x},${y + 9} ${x - 6},${y + 1} Z M${x},${y - 6} L${x},${y + 5} M${x - 6},${y - 1} L${x + 6},${y - 1}`, fill: "#c9a86a", stroke: "#3e2612", "stroke-width": 0.8 }, g);
  },
  end: (g) => {
    el("circle", { cx: 50, cy: 50, r: 8, fill: "#e2cc9c", stroke: "#3e2612", "stroke-width": 1 }, g);
    el("circle", { cx: 50, cy: 50, r: 4.5, fill: "none", stroke: "#3e2612", "stroke-width": 0.5 }, g);
  },
  piece: (g, kind, colour, p) => {
    const d = kind === "abbot" ? ABBOT : MEEPLE;
    // An ink figure with a wash of the player's colour, and a little hatching for shade.
    el("path", { d, fill: colour, opacity: 0.85 }, g);
    const c = p.clip(g, d);
    let h = "";
    for (let x = -20; x < 24; x += 2.6) h += `M${x},-18 L${x - 10},18 `;
    el("path", { d: h, fill: "none", stroke: "#3e2612", "stroke-width": 0.5, opacity: 0.55, "clip-path": c }, g);
    el("path", { d, fill: "none", stroke: "#3e2612", "stroke-width": 1.4, "stroke-linejoin": "round" }, g);
    if (kind === "abbot") el("path", { d: "M0,-4 L0,11 M-6,2 L6,2", stroke: "#3e2612", "stroke-width": 1.2 }, g);
  },
  table: "#cdb68a",
  spot: "#7a1f12",
  last: "#b3261e",
};

export const TOWNS_ART: Record<TownsTheme, TownsArt> = { classic, scribble, davinci };

/* ------------------------------------------------------------------ pictures */

/** One tile, unturned, as SVG markup in a 100 × 100 box. */
export function tileSvg(theme: TownsTheme, kind: TownsKind): string {
  const T = TOWNS_ART[theme];
  const t = ART[kind];
  const p = new Pen(new Rand(t.seed));
  const svg = el("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: "0 0 100 100" });
  const g = el("g", {}, svg);
  T.bg(g, p);
  for (const d of t.river ?? []) T.river(g, d, p);
  if (t.spring) T.spring(g, p);
  if (t.lake) T.lake(g, p);
  for (const d of t.roads ?? []) T.road(g, d, p);
  for (const [shape, dir] of t.city ?? []) {
    const w = el("g", { transform: `rotate(${dir ? ROT[dir] : 0} 50 50)` }, g);
    const [fill, wall] = SHAPES[shape];
    T.city(w, fill, wall, p);
  }
  if (t.mon) T.mon(g, p);
  if (t.mon2) T.mon(small(g, 50, 72, 0.55), p);
  if (t.garden) T.garden(small(g, t.garden[0], t.garden[1], 0.42), p);
  if (t.end) T.end(g, p);
  if (t.pen) T.pen(g, t.pen[0], t.pen[1], p);
  return markup(svg);
}

/** A piece, as SVG markup in a 40 × 40 box with the figure in the middle. */
export function pieceSvg(theme: TownsTheme, kind: "follower" | "abbot", colour: string): string {
  const svg = el("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: "-20 -20 40 40" });
  TOWNS_ART[theme].piece(el("g", {}, svg), kind, colour, new Pen(new Rand(kind === "abbot" ? 4242 : 1717)));
  return markup(svg);
}

const urls = new Map<string, string>();
const dataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
function cached(key: string, make: () => string): string {
  let url = urls.get(key);
  if (!url) urls.set(key, (url = dataUrl(make())));
  return url;
}

/** A tile's picture as a data URL, made once per theme. */
export const tileUrl = (theme: TownsTheme, kind: TownsKind): string => cached(`t:${theme}:${kind}`, () => tileSvg(theme, kind));
export const pieceUrl = (theme: TownsTheme, kind: "follower" | "abbot", colour: string): string => cached(`p:${theme}:${kind}:${colour}`, () => pieceSvg(theme, kind, colour));
