import type { TownsKind, TownsTheme } from "@dtg/protocol";
import { ART, LAKE, SPRING, VILLAGE, Rand, houseSpots, samples, tileGeometry, type GardenBox, type Spot } from "./geometry.js";

/**
 * Tile Towns' art styles. The ground (grass and the inside of cities) is a texture laid across the whole map,
 * so it carries on from tile to tile however they are turned; a tile itself draws what sits on that ground:
 * roads, rivers, city walls, houses, trees, monasteries, gardens, pennants and villages. A style is a set of
 * drawing functions for those, the textures, and the pieces. Everything is SVG markup in a 100 × 100 tile,
 * handed out as data URLs the map lays as images.
 */

/* ------------------------------------------------------------------ building SVG */

/** An SVG element being built; written out as markup at the end. */
export interface El {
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

/** A rectangle turned about its middle, as a path. */
function box(x: number, y: number, w: number, h: number, a: number): string {
  const r = (a * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const pts = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([px, py]) => `${(x + px! * c - py! * s).toFixed(1)},${(y + px! * s + py! * c).toFixed(1)}`);
  return `M${pts.join(" L")} Z`;
}

/* ------------------------------------------------------------------ styles */

/** One style: its textures, a drawing function per thing on a tile, the pieces, and the colours around the map. */
export interface TownsArt {
  /**
   * The ground's textures as SVG patterns, lined up with the map rather than a tile: `${id}-field` for grass and
   * `${id}-city` for the inside of cities (and any helpers they need, named from `id`).
   */
  defs(id: string): string;
  river(g: El, d: string, p: Pen): void;
  spring(g: El, p: Pen): void;
  lake(g: El, p: Pen): void;
  road(g: El, d: string, p: Pen): void;
  /** A city wall, where a city meets a field. */
  wall(g: El, d: string, p: Pen): void;
  /** Houses in cities, `houseSpacing` apart; `roof` is a house's shape, which the map paints in the colour of whoever holds the city. */
  house(g: El, h: Spot, p: Pen): void;
  roof(h: Spot): string;
  /** Roofs drawn as outlines (scribbles) rather than filled. */
  roofOutline?: boolean;
  houseSpacing: number;
  tree(g: El, s: Spot, p: Pen): void;
  /** Trees on a tile, at most. */
  trees: number;
  mon(g: El, p: Pen): void;
  garden(g: El, b: GardenBox, p: Pen): void;
  pen(g: El, x: number, y: number, p: Pen): void;
  end(g: El, p: Pen): void;
  /** A city gate where a road ends at a wall, at (0, 0) facing south (out of the city). */
  gate(g: El, p: Pen): void;
  /** A follower or the abbot in a player's colour, standing on (0, 0), about 30 across. */
  piece(g: El, kind: "follower" | "abbot", colour: string, p: Pen): void;
  /** How wide a road's surface is, which the map paints in the colour of whoever holds it. */
  roadWidth: number;
  /** The table under the map, the outline of a place the tile fits, and of the last tile laid. */
  table: string;
  spot: string;
  last: string;
}

const MEEPLE =
  "M0,-15 C5,-15 7,-11 6,-7 C11,-6 17,-4 17,0 C17,3 13,3 9,2 L12,13 C12,15 10,15 8,15 L3,15 L0,9 L-3,15 L-8,15 C-10,15 -12,15 -12,13 L-9,2 C-13,3 -17,3 -17,0 C-17,-4 -11,-6 -6,-7 C-7,-11 -5,-15 0,-15 Z";
const ABBOT = "M0,-17 C6,-17 8,-12 7,-8 C11,-4 12,6 13,15 L-13,15 C-12,6 -11,-4 -7,-8 C-8,-12 -6,-17 0,-17 Z";
export const MEEPLE_PATH = MEEPLE;

/** A solid figure with a shadow on the ground, for the painted and aerial styles. */
function solidPiece(g: El, kind: "follower" | "abbot", colour: string): void {
  const d = kind === "abbot" ? ABBOT : MEEPLE;
  el("ellipse", { cx: 3, cy: 14, rx: 13, ry: 4, fill: "#000", opacity: 0.28 }, g);
  el("path", { d, fill: colour, stroke: "#14110c", "stroke-width": 2, "stroke-linejoin": "round" }, g);
  el("path", { d: "M-6,-9 C-4,-12 2,-13 3,-11", fill: "none", stroke: "#fff", "stroke-width": 1.6, opacity: 0.35, "stroke-linecap": "round" }, g);
  if (kind === "abbot") el("path", { d: "M-8,3 L8,3 M0,-4 L0,12", stroke: "#14110c", "stroke-width": 1.6, opacity: 0.6 }, g);
}

/** Flowers in rows inside a hedge, for a garden that shows round the abbot standing in it. */
function flowerBeds(g: El, b: GardenBox, p: Pen, colours: readonly string[], hedge: string, edge: string, path: string): void {
  const x0 = b.x - b.w / 2;
  const y0 = b.y - b.h / 2;
  el("rect", { x: x0, y: y0, width: b.w, height: b.h, rx: 5, fill: hedge, stroke: edge, "stroke-width": 2 }, g);
  el("rect", { x: x0 + 3.5, y: y0 + 3.5, width: b.w - 7, height: b.h - 7, rx: 3, fill: "#6a9a3c" }, g);
  // A path across the middle each way, and flowers in the four beds.
  el("path", { d: `M${x0 + 3.5},${b.y} L${x0 + b.w - 3.5},${b.y} M${b.x},${y0 + 3.5} L${b.x},${y0 + b.h - 3.5}`, stroke: path, "stroke-width": 3.2 }, g);
  for (let y = y0 + 8; y < y0 + b.h - 5; y += 6)
    for (let x = x0 + 8; x < x0 + b.w - 5; x += 6) {
      if (Math.abs(x - b.x) < 4 || Math.abs(y - b.y) < 4) continue;
      el("circle", { cx: x + (p.rnd() - 0.5) * 1.5, cy: y + (p.rnd() - 0.5) * 1.5, r: 2.1, fill: colours[Math.floor(p.rnd() * colours.length)]! }, g);
    }
}

/* ---------------------------------------------------------------- painted countryside */

const PAINT = {
  grass: "#86b957",
  mow: "#79ad4a",
  fleck: "#5f9338",
  cobble: "#cbbb95",
  cobbleDark: "#b4a37d",
  roof: ["#b9532f", "#a9472a", "#c26a3c", "#9c4a33"],
};

const painted: TownsArt = {
  defs: (id) => {
    const rand = new Rand(4711);
    let flecks = "";
    // Short blades of grass, every which way, a shade darker than the stripes.
    for (let i = 0; i < 70; i++) {
      const x = rand.next() * 200;
      const y = rand.next() * 200;
      const a = rand.next() * Math.PI;
      flecks += `M${x.toFixed(1)},${y.toFixed(1)} l${(Math.cos(a) * 2.2).toFixed(1)},${(Math.sin(a) * 2.2).toFixed(1)} `;
    }
    let stones = "";
    for (let y = 0; y < 24; y += 6) for (let x = (y / 6) % 2 ? 3 : 0; x < 24; x += 6) stones += `<rect x="${x + 0.6}" y="${y + 0.6}" width="4.8" height="4.8" rx="1.4" fill="${PAINT.cobbleDark}"/>`;
    return (
      `<pattern id="${id}-mow" width="300" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)"><rect width="300" height="8" fill="${PAINT.grass}"/><rect y="8" width="300" height="8" fill="${PAINT.mow}"/></pattern>` +
      `<pattern id="${id}-field" width="200" height="200" patternUnits="userSpaceOnUse"><rect width="200" height="200" fill="url(#${id}-mow)"/><path d="${flecks}" fill="none" stroke="${PAINT.fleck}" stroke-width=".7" stroke-linecap="round" opacity=".6"/></pattern>` +
      `<pattern id="${id}-city" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="${PAINT.cobble}"/>${stones}</pattern>`
    );
  },
  river: (g, d) => {
    el("path", { d, fill: "none", stroke: "#4c7a34", "stroke-width": 19 }, g);
    el("path", { d, fill: "none", stroke: "#2f6fb0", "stroke-width": 15 }, g);
    el("path", { d, fill: "none", stroke: "#4f8fd0", "stroke-width": 9 }, g);
    el("path", { d, fill: "none", stroke: "#bfe0f7", "stroke-width": 1, "stroke-dasharray": "6 9", opacity: 0.9 }, g);
  },
  spring: (g) => {
    el("circle", { cx: SPRING.x, cy: SPRING.y, r: SPRING.r + 2, fill: "#8d8676" }, g);
    el("circle", { cx: SPRING.x, cy: SPRING.y, r: SPRING.r - 1, fill: "#4f8fd0" }, g);
    el("circle", { cx: SPRING.x - 2, cy: SPRING.y - 2, r: 3, fill: "#bfe0f7" }, g);
  },
  lake: (g, p) => {
    el("ellipse", { cx: LAKE.x, cy: LAKE.y, rx: LAKE.rx + 3, ry: LAKE.ry + 3, fill: "#4c7a34" }, g);
    el("ellipse", { cx: LAKE.x, cy: LAKE.y, rx: LAKE.rx, ry: LAKE.ry, fill: "#2f6fb0" }, g);
    el("ellipse", { cx: LAKE.x, cy: LAKE.y + 2, rx: LAKE.rx - 6, ry: LAKE.ry - 5, fill: "#4f8fd0" }, g);
    let reeds = "";
    for (let i = 0; i < 8; i++) {
      const a = p.rnd() * Math.PI * 2;
      const x = LAKE.x + Math.cos(a) * (LAKE.rx + 1);
      const y = LAKE.y + Math.sin(a) * (LAKE.ry + 1);
      reeds += `M${x.toFixed(1)},${y.toFixed(1)} l-1,-5 M${(x + 1.5).toFixed(1)},${y.toFixed(1)} l.5,-6 `;
    }
    el("path", { d: reeds, stroke: "#2f5a22", "stroke-width": 1.1, fill: "none" }, g);
  },
  road: (g, d) => {
    el("path", { d, fill: "none", stroke: "#6b5a40", "stroke-width": 12.5, "stroke-linecap": "round" }, g);
    el("path", { d, fill: "none", stroke: "#cdb48a", "stroke-width": 9, "stroke-linecap": "round" }, g);
    el("path", { d, fill: "none", stroke: "#a58e66", "stroke-width": 1.6, "stroke-dasharray": "1 5", "stroke-linecap": "round" }, g);
  },
  wall: (g, d) => {
    el("path", { d, fill: "none", stroke: "#4f4a42", "stroke-width": 8, "stroke-linecap": "round" }, g);
    el("path", { d, fill: "none", stroke: "#b9b2a3", "stroke-width": 4.6, "stroke-linecap": "round" }, g);
    el("path", { d, fill: "none", stroke: "#4f4a42", "stroke-width": 8, "stroke-dasharray": "2.4 3.4", opacity: 0.85 }, g);
  },
  house: (g, h, p) => {
    el("path", { d: box(h.x + 1.6, h.y + 1.8, 13, 9.5, h.a), fill: "#2d1f14", opacity: 0.45 }, g);
    el("path", { d: box(h.x, h.y, 13, 9.5, h.a), fill: PAINT.roof[Math.floor(p.rnd() * PAINT.roof.length)]!, stroke: "#5b2a17", "stroke-width": 0.7 }, g);
    const r = (h.a * Math.PI) / 180;
    el("path", { d: `M${(h.x - 6.5 * Math.cos(r)).toFixed(1)},${(h.y - 6.5 * Math.sin(r)).toFixed(1)} L${(h.x + 6.5 * Math.cos(r)).toFixed(1)},${(h.y + 6.5 * Math.sin(r)).toFixed(1)}`, stroke: "#6e2c17", "stroke-width": 1.1 }, g);
  },
  roof: (h) => box(h.x, h.y, 13, 9.5, h.a),
  houseSpacing: 15,
  tree: (g, s) => {
    el("circle", { cx: s.x + 2.2, cy: s.y + 2.8, r: s.a + 1.5, fill: "#1f3a14", opacity: 0.35 }, g);
    el("circle", { cx: s.x, cy: s.y, r: s.a + 1.5, fill: "#3f7a2a" }, g);
    el("circle", { cx: s.x - 1.6, cy: s.y - 1.6, r: s.a - 0.5, fill: "#5d9b3a" }, g);
    el("circle", { cx: s.x - 2.6, cy: s.y - 2.8, r: s.a * 0.35, fill: "#7cb850" }, g);
  },
  trees: 4,
  mon: (g) => {
    el("rect", { x: 33, y: 31, width: 38, height: 38, fill: "#2d1f14", opacity: 0.3 }, g);
    el("rect", { x: 30, y: 28, width: 40, height: 40, fill: "#e9dcc0", stroke: "#5a4a33", "stroke-width": 1.2 }, g);
    el("rect", { x: 38, y: 36, width: 24, height: 24, fill: "#79ad4a", stroke: "#5a4a33", "stroke-width": 0.8 }, g);
    el("path", { d: "M30,28 L70,28 L64,34 L36,34 Z M30,68 L70,68 L64,62 L36,62 Z", fill: "#a5432a", stroke: "#5b2a17", "stroke-width": 0.8 }, g);
    el("rect", { x: 45, y: 20, width: 10, height: 12, fill: "#b9b2a3", stroke: "#4f4a42", "stroke-width": 1 }, g);
    el("path", { d: "M50,10 L50,20 M46,14 L54,14", stroke: "#4f4a42", "stroke-width": 1.8 }, g);
  },
  garden: (g, b, p) => flowerBeds(g, b, p, ["#e5527a", "#f2c94c", "#ffffff", "#b26bd6", "#f08a3c"], "#3f6e24", "#2a4b18", "#d9c8a0"),
  pen: (g, x, y) => {
    el("path", { d: `M${x - 6.5},${y - 7} L${x + 6.5},${y - 7} L${x + 6.5},${y + 2} L${x},${y + 9} L${x - 6.5},${y + 2} Z`, fill: "#2f5fa8", stroke: "#f4efe2", "stroke-width": 1.6 }, g);
    el("path", { d: `M${x - 3},${y - 3} L${x + 3},${y - 3} M${x},${y - 5} L${x},${y + 4}`, stroke: "#f2c94c", "stroke-width": 1.4 }, g);
  },
  end: (g) => {
    el("circle", { cx: VILLAGE.x, cy: VILLAGE.y, r: VILLAGE.r + 1, fill: "#cdb48a", stroke: "#6b5a40", "stroke-width": 1.2 }, g);
    for (const [dx, dy, a] of [
      [-4, -4, 10],
      [4, -3, -15],
      [0, 4, 5],
    ] as const)
      el("path", { d: box(VILLAGE.x + dx, VILLAGE.y + dy, 7, 5, a), fill: "#b9532f", stroke: "#5b2a17", "stroke-width": 0.6 }, g);
  },
  gate: (g) => {
    el("rect", { x: -11, y: -7, width: 22, height: 13, fill: "#b9b2a3", stroke: "#4f4a42", "stroke-width": 1.4 }, g);
    el("path", { d: "M-11,-7 L-11,-10 L-7,-10 L-7,-7 M7,-7 L7,-10 L11,-10 L11,-7", fill: "#b9b2a3", stroke: "#4f4a42", "stroke-width": 1.2 }, g);
    el("path", { d: "M-5,6 L-5,0 Q0,-6 5,0 L5,6 Z", fill: "#3b2a1c" }, g);
  },
  piece: (g, kind, colour) => solidPiece(g, kind, colour),
  roadWidth: 9,
  table: "#33491f",
  spot: "#fff4b8",
  last: "#ffd23f",
};

/* ---------------------------------------------------------------- aerial patchwork */

const AIR = {
  roof: ["#b85c3b", "#a2502f", "#8d8a83", "#c4704a", "#9a5a3c"],
};

/** Fields seen from above: crops in rows at different angles, a meadow, hedgerows between them; 300 across, so it doesn't line up with the tiles. */
function patchwork(id: string): string {
  const rows = (name: string, angle: number, a: string, b: string, gap = 5): string =>
    `<pattern id="${id}-${name}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><rect width="${gap}" height="${gap}" fill="${a}"/><rect width="${gap}" height="${(gap * 0.36).toFixed(2)}" fill="${b}"/></pattern>`;
  const fills = [`url(#${id}-wheat)`, `url(#${id}-green)`, `url(#${id}-meadow)`, `url(#${id}-barley)`, `url(#${id}-green2)`, `url(#${id}-wheat2)`];
  const patches = [
    "M0,0 L110,0 L118,150 L0,140 Z",
    "M110,0 L210,0 L205,128 L118,150 Z",
    "M210,0 L300,0 L300,140 L205,128 Z",
    "M0,140 L118,150 L110,300 L0,300 Z",
    "M118,150 L205,128 L210,300 L110,300 Z",
    "M205,128 L300,140 L300,300 L210,300 Z",
  ];
  const hedges = "M110,0 L118,150 L110,300 M210,0 L205,128 L210,300 M0,140 L118,150 L205,128 L300,140 M0,0 L300,0 M0,300 L300,300 M0,0 L0,300 M300,0 L300,300";
  const rand = new Rand(9001);
  let bushes = "";
  for (const seg of [
    [110, 0, 118, 150],
    [118, 150, 110, 300],
    [210, 0, 205, 128],
    [205, 128, 210, 300],
    [0, 140, 118, 150],
    [118, 150, 205, 128],
    [205, 128, 300, 140],
  ] as const)
    for (let t = 0.05; t < 1; t += 0.11 + rand.next() * 0.1) {
      const x = seg[0] + (seg[2] - seg[0]) * t;
      const y = seg[1] + (seg[3] - seg[1]) * t;
      bushes += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(2.6 + rand.next() * 2).toFixed(1)}" fill="#2c4f1d"/>`;
    }
  return (
    rows("wheat", 32, "#b3a35c", "#9c8d4a") +
    rows("wheat2", -40, "#a8a058", "#918a46") +
    rows("green", -58, "#6f9447", "#5d7f39") +
    rows("green2", 12, "#7c9e4e", "#698a40") +
    rows("barley", 75, "#9aa65a", "#868f4a", 4) +
    `<pattern id="${id}-meadow" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#7fa65a"/><circle cx="3" cy="4" r="1" fill="#6c934a"/><circle cx="10" cy="10" r="1.2" fill="#6c934a"/></pattern>` +
    `<pattern id="${id}-field" width="300" height="300" patternUnits="userSpaceOnUse">${patches.map((d, i) => `<path d="${d}" fill="${fills[i]}"/>`).join("")}<path d="${hedges}" fill="none" stroke="#3a5e27" stroke-width="3.2"/>${bushes}</pattern>`
  );
}

const aerial: TownsArt = {
  defs: (id) =>
    patchwork(id) +
    `<pattern id="${id}-city" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#a39a8a"/><path d="M0,5 L10,5 M5,0 L5,10" stroke="#8f8676" stroke-width=".8"/></pattern>`,
  river: (g, d) => {
    el("path", { d, fill: "none", stroke: "#4e6b3a", "stroke-width": 17 }, g);
    el("path", { d, fill: "none", stroke: "#2b5f8f", "stroke-width": 13 }, g);
    el("path", { d, fill: "none", stroke: "#3a73a8", "stroke-width": 6 }, g);
  },
  spring: (g) => {
    el("circle", { cx: SPRING.x, cy: SPRING.y, r: SPRING.r, fill: "#2b5f8f", stroke: "#4e6b3a", "stroke-width": 2 }, g);
  },
  lake: (g) => {
    el("ellipse", { cx: LAKE.x, cy: LAKE.y, rx: LAKE.rx + 2, ry: LAKE.ry + 2, fill: "#4e6b3a" }, g);
    el("ellipse", { cx: LAKE.x, cy: LAKE.y, rx: LAKE.rx, ry: LAKE.ry, fill: "#2b5f8f" }, g);
    el("ellipse", { cx: LAKE.x + 4, cy: LAKE.y + 3, rx: LAKE.rx - 10, ry: LAKE.ry - 8, fill: "#3a73a8" }, g);
  },
  road: (g, d) => {
    el("path", { d, fill: "none", stroke: "#857e6f", "stroke-width": 10.5, "stroke-linecap": "round" }, g);
    el("path", { d, fill: "none", stroke: "#dcd4c2", "stroke-width": 7.5, "stroke-linecap": "round" }, g);
  },
  wall: (g, d) => {
    el("path", { d, fill: "none", stroke: "#36322c", "stroke-width": 6.5, "stroke-linecap": "round" }, g);
    el("path", { d, fill: "none", stroke: "#77716a", "stroke-width": 3.5, "stroke-linecap": "round" }, g);
  },
  house: (g, h, p) => {
    el("path", { d: box(h.x + 1.3, h.y + 1.5, 9, 7, h.a), fill: "#1d1914", opacity: 0.5 }, g);
    el("path", { d: box(h.x, h.y, 9, 7, h.a), fill: AIR.roof[Math.floor(p.rnd() * AIR.roof.length)]!, stroke: "#3b2418", "stroke-width": 0.5 }, g);
    const r = (h.a * Math.PI) / 180;
    el("path", { d: `M${(h.x - 4.5 * Math.cos(r)).toFixed(1)},${(h.y - 4.5 * Math.sin(r)).toFixed(1)} L${(h.x + 4.5 * Math.cos(r)).toFixed(1)},${(h.y + 4.5 * Math.sin(r)).toFixed(1)}`, stroke: "#3b2418", "stroke-width": 0.7, opacity: 0.7 }, g);
  },
  roof: (h) => box(h.x, h.y, 9, 7, h.a),
  houseSpacing: 10,
  tree: (g, s, p) => {
    for (let k = 0; k < 3; k++) {
      const x = s.x + (p.rnd() - 0.5) * 7;
      const y = s.y + (p.rnd() - 0.5) * 7;
      el("circle", { cx: x + 1.5, cy: y + 1.8, r: s.a * 0.62, fill: "#121c0c", opacity: 0.4 }, g);
      el("circle", { cx: x, cy: y, r: s.a * 0.62, fill: k % 2 ? "#2f5a22" : "#3b6e2b" }, g);
    }
  },
  trees: 5,
  mon: (g) => {
    el("rect", { x: 31, y: 30, width: 40, height: 40, fill: "#1d1914", opacity: 0.35 }, g);
    el("rect", { x: 29, y: 28, width: 40, height: 40, fill: "#d9d1bf", stroke: "#2b2620", "stroke-width": 0.8 }, g);
    el("rect", { x: 37, y: 36, width: 24, height: 24, fill: "#7fa65a" }, g);
    // The church, a cross of roofs from above.
    el("path", { d: "M44,14 L56,14 L56,24 L64,24 L64,32 L56,32 L56,48 L44,48 L44,32 L36,32 L36,24 L44,24 Z", fill: "#a85536", stroke: "#2b2620", "stroke-width": 0.8 }, g);
    el("path", { d: "M50,14 L50,48 M36,28 L64,28", stroke: "#6e3420", "stroke-width": 0.9 }, g);
  },
  garden: (g, b, p) => flowerBeds(g, b, p, ["#d9497a", "#efc23f", "#f5f1e6", "#9d5fc4"], "#2f5a22", "#1f3d15", "#cfc6b0"),
  pen: (g, x, y) => {
    el("path", { d: `M${x - 6},${y - 6} L${x + 6},${y - 6} L${x + 6},${y + 2} L${x},${y + 8} L${x - 6},${y + 2} Z`, fill: "#2f5fa8", stroke: "#f4efe2", "stroke-width": 1.4 }, g);
  },
  end: (g) => {
    el("circle", { cx: VILLAGE.x, cy: VILLAGE.y, r: VILLAGE.r, fill: "#dcd4c2", stroke: "#857e6f", "stroke-width": 1 }, g);
    for (const [dx, dy] of [
      [-3.5, -3],
      [3.5, -3],
      [0, 3.5],
    ] as const)
      el("path", { d: box(VILLAGE.x + dx, VILLAGE.y + dy, 5.5, 4.2, 0), fill: "#b85c3b", stroke: "#3b2418", "stroke-width": 0.5 }, g);
  },
  gate: (g) => {
    el("rect", { x: -9, y: -5, width: 18, height: 10, fill: "#77716a", stroke: "#36322c", "stroke-width": 1 }, g);
    el("rect", { x: -3.5, y: -5, width: 7, height: 10, fill: "#dcd4c2" }, g);
  },
  piece: (g, kind, colour) => solidPiece(g, kind, colour),
  roadWidth: 7.5,
  table: "#2f3d24",
  spot: "#fff4b8",
  last: "#ffd23f",
};

/* ---------------------------------------------------------------- children's scribbles */

const scribble: TownsArt = {
  defs: (id) => {
    const p = new Pen(new Rand(1234));
    let grass = "";
    // Crayon lines across, each starting and ending at the same height so they run on into the next tile.
    for (let y = 5; y < 100; y += 9) {
      const pts = samples(`M0,${y} L100,${y}`, 6).map(([x, yy], i, all) => [x, i === 0 || i === all.length - 1 ? yy : yy + (p.rnd() - 0.5) * 3.5] as const);
      grass += `M${pts.map(([x, yy]) => `${x.toFixed(1)},${yy.toFixed(1)}`).join(" L")} `;
    }
    let zig = "M0,0";
    for (let y = 0; y <= 100; y += 5) zig += ` L${y % 10 ? 100 : 0},${y}`;
    return (
      `<pattern id="${id}-field" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="#fffdf5"/><path d="${grass}" fill="none" stroke="#58c24a" stroke-width="2.4" stroke-linecap="round" opacity=".7"/></pattern>` +
      `<pattern id="${id}-city" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="#fff4dc"/><path d="${p.wob(zig, 2, 5)}" fill="none" stroke="#f2a93b" stroke-width="4" stroke-linejoin="round"/></pattern>`
    );
  },
  river: (g, d, p) => {
    for (let k = 0; k < 3; k++) el("path", { d: p.wob(d, 5, 4), fill: "none", stroke: "#3b8fe0", "stroke-width": 5, "stroke-linecap": "round", opacity: 0.75 }, g);
  },
  spring: (g, p) => {
    el("path", { d: p.wob(`M${SPRING.x},${SPRING.y - 10} A10,10 0 1 1 ${SPRING.x - 0.1},${SPRING.y - 10}`, 2, 2), fill: "#9fd0ff", stroke: "#3b8fe0", "stroke-width": 3 }, g);
  },
  lake: (g, p) => {
    el("path", { d: p.wob("M22,56 C22,30 78,30 78,56 C78,80 22,80 22,56 Z", 3, 3), fill: "#9fd0ff", stroke: "#3b8fe0", "stroke-width": 3 }, g);
  },
  road: (g, d, p) => {
    for (let k = 0; k < 2; k++) el("path", { d: p.wob(d, 3, 4), fill: "none", stroke: "#7d7d86", "stroke-width": 5.5, "stroke-linecap": "round", opacity: 0.85 }, g);
  },
  wall: (g, d, p) => {
    for (let k = 0; k < 2; k++) el("path", { d: p.wob(d, 3, 3), fill: "none", stroke: "#d2462f", "stroke-width": 2.6, "stroke-linecap": "round" }, g);
  },
  house: (g, h, p) => {
    el("path", { d: p.wob(scribbleHouse(h), 1.6, 3), fill: "none", stroke: "#7b3fa0", "stroke-width": 2.2, "stroke-linejoin": "round" }, g);
  },
  roof: (h) => scribbleHouse(h),
  roofOutline: true,
  houseSpacing: 22,
  tree: (g, s, p) => {
    el("path", { d: p.wob(`M${s.x},${s.y + 9} L${s.x},${s.y}`, 1, 2), stroke: "#8a5a2b", "stroke-width": 2.4, fill: "none" }, g);
    el("path", { d: p.wob(`M${s.x - 6},${s.y - 1} C${s.x - 8},${s.y - 10} ${s.x + 8},${s.y - 10} ${s.x + 6},${s.y - 1} C${s.x + 4},${s.y + 3} ${s.x - 4},${s.y + 3} ${s.x - 6},${s.y - 1} Z`, 1.6, 2), fill: "#8fd46a", stroke: "#2f9a3a", "stroke-width": 2 }, g);
  },
  trees: 2,
  mon: (g, p) => {
    el("path", { d: p.wob("M36,66 L36,46 L64,46 L64,66 Z", 2.5, 3), fill: "#ffe9a8", stroke: "#3b6fd1", "stroke-width": 2.6, "stroke-linejoin": "round" }, g);
    el("path", { d: p.wob("M32,47 L50,28 L68,47", 2.5, 3), fill: "none", stroke: "#d2462f", "stroke-width": 3 }, g);
    el("path", { d: p.wob("M50,28 L50,16 M45,21 L55,21", 1.5, 2), fill: "none", stroke: "#7b3fa0", "stroke-width": 2.6 }, g);
  },
  garden: (g, b, p) => {
    const x0 = b.x - b.w / 2;
    const y0 = b.y - b.h / 2;
    el("path", { d: p.wob(`M${x0},${y0} L${x0 + b.w},${y0} L${x0 + b.w},${y0 + b.h} L${x0},${y0 + b.h} Z`, 2, 4), fill: "#e3f7c9", stroke: "#2f9a3a", "stroke-width": 2.4 }, g);
    const colours = ["#e5527a", "#f2a93b", "#7b3fa0", "#3b8fe0"];
    for (let y = y0 + 9; y < y0 + b.h - 4; y += 11)
      for (let x = x0 + 8; x < x0 + b.w - 4; x += 11) {
        el("path", { d: p.wob(`M${x},${y + 6} L${x},${y}`, 1, 2), fill: "none", stroke: "#2f9a3a", "stroke-width": 2 }, g);
        el("circle", { cx: x, cy: y, r: 3.6, fill: colours[Math.floor(p.rnd() * colours.length)]! }, g);
      }
  },
  pen: (g, x, y, p) => {
    el("path", { d: p.wob(`M${x - 7},${y + 7} L${x},${y - 8} L${x + 7},${y + 7} L${x - 8},${y - 2} L${x + 8},${y - 2} Z`, 1.5, 2), fill: "none", stroke: "#3b6fd1", "stroke-width": 2.4, "stroke-linejoin": "round" }, g);
  },
  end: (g, p) => {
    el("path", { d: p.wob("M50,40 A10,10 0 1 1 49.9,40", 2, 2), fill: "#ffe9a8", stroke: "#d2462f", "stroke-width": 2.6 }, g);
  },
  gate: (g, p) => {
    el("path", { d: p.wob("M-9,6 L-9,-6 L9,-6 L9,6", 1.4, 2), fill: "none", stroke: "#d2462f", "stroke-width": 2.6, "stroke-linejoin": "round" }, g);
    el("path", { d: p.wob("M-4,6 L-4,0 Q0,-5 4,0 L4,6", 1.2, 2), fill: "#7b3fa0", stroke: "#7b3fa0", "stroke-width": 1.6 }, g);
  },
  piece: (g, kind, colour, p) => {
    const d = kind === "abbot" ? ABBOT : MEEPLE;
    // Coloured in, over the lines, then outlined twice by hand.
    el("path", { d: p.wob(d, 2.5, 3), fill: colour, opacity: 0.9 }, g);
    for (let k = 0; k < 2; k++) el("path", { d: p.wob(d, 2.2, 3), fill: "none", stroke: "#2b2b33", "stroke-width": 2.2, "stroke-linejoin": "round" }, g);
    if (kind === "abbot") el("path", { d: p.wob("M0,-3 L0,11 M-6,2 L6,2", 1.2, 2), fill: "none", stroke: "#2b2b33", "stroke-width": 2 }, g);
  },
  roadWidth: 6,
  table: "#efe6cc",
  spot: "#e5527a",
  last: "#3b8fe0",
};

function scribbleHouse(h: Spot): string {
  return `M${h.x - 7},${h.y + 7} L${h.x - 7},${h.y - 1} L${h.x},${h.y - 7} L${h.x + 7},${h.y - 1} L${h.x + 7},${h.y + 7} Z`;
}

export const TOWNS_ART: Record<TownsTheme, TownsArt> = { painted, aerial, scribble };

/** A style that exists: a room saved with art since retired gets the first one. */
export const artOf = (theme: string | undefined): TownsArt => TOWNS_ART[(theme ?? "") as TownsTheme] ?? painted;
export const themeName = (theme: string | undefined): TownsTheme => (TOWNS_ART[(theme ?? "") as TownsTheme] ? (theme as TownsTheme) : "painted");

/* ------------------------------------------------------------------ pictures */

/**
 * One tile, unturned, as SVG markup in a 100 × 100 box. On the map the ground comes from the map's textures, so
 * the tile is drawn without it (`ground` false); on its own (in a hand, on the options screen) it has its own.
 */
export function tileSvg(theme: TownsTheme, kind: TownsKind, ground = true): string {
  const T = artOf(theme);
  const t = ART[kind];
  const geo = tileGeometry(kind);
  const p = new Pen(new Rand(t.seed));
  const svg = el("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: "0 0 100 100" });
  const g = el("g", {}, svg);
  if (ground) {
    el("defs", {}, svg).kids.push({ tag: "raw", attrs: {}, kids: [] });
    raw.set(svg, T.defs("g"));
    el("rect", { x: 0, y: 0, width: 100, height: 100, fill: "url(#g-field)" }, g);
    for (const c of geo.cities) el("path", { d: c.fill, fill: "url(#g-city)" }, g);
  }
  for (const d of t.river ?? []) T.river(g, d, p);
  if (t.spring) T.spring(g, p);
  if (t.lake) T.lake(g, p);
  for (const r of geo.roads) T.road(g, r.d, p);
  for (const h of houseSpots(kind, T.houseSpacing)) T.house(g, h, p);
  for (const c of geo.cities) if (c.wall) T.wall(g, c.wall, p);
  for (const s of geo.treeSpots.slice(0, T.trees)) T.tree(g, s, p);
  if (t.mon) T.mon(g, p);
  if (t.mon2) T.mon(small(g, 50, 72, 0.55), p);
  if (t.garden) T.garden(g, t.garden, p);
  if (t.end) T.end(g, p);
  if (t.gate) T.gate(el("g", { transform: `translate(${t.gate[0]} ${t.gate[1]}) rotate(${t.gate[2]})` }, g), p);
  if (t.pen) T.pen(g, t.pen[0], t.pen[1], p);
  return withRaw(svg);
}

/** Raw markup (the textures) to put in a picture's first `<defs>`. */
const raw = new WeakMap<El, string>();
function withRaw(svg: El): string {
  const extra = raw.get(svg);
  const out = markup(svg);
  return extra ? out.replace("<raw/>", extra) : out;
}

/** A piece, as SVG markup in a 40 × 40 box with the figure in the middle. */
export function pieceSvg(theme: TownsTheme, kind: "follower" | "abbot", colour: string): string {
  const svg = el("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: "-20 -20 40 40" });
  artOf(theme).piece(el("g", {}, svg), kind, colour, new Pen(new Rand(kind === "abbot" ? 4242 : 1717)));
  return markup(svg);
}

const urls = new Map<string, string>();
const dataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
function cached(key: string, make: () => string): string {
  let url = urls.get(key);
  if (!url) urls.set(key, (url = dataUrl(make())));
  return url;
}

/** A tile's picture as a data URL, made once per style: with its own ground, or without for the map. */
export const tileUrl = (theme: TownsTheme, kind: TownsKind, ground = true): string => cached(`t:${theme}:${kind}:${ground}`, () => tileSvg(theme, kind, ground));
export const pieceUrl = (theme: TownsTheme, kind: "follower" | "abbot", colour: string): string => cached(`p:${theme}:${kind}:${colour}`, () => pieceSvg(theme, kind, colour));
