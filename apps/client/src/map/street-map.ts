import { project, type GeoBox } from "@dtg/protocol";

/**
 * A city's street map, for the games on a city's streets: every street, the rivers and the railways, and
 * nothing that names anything. Once a round's answer is out, the street names come in as the map gets
 * close enough for them to fit, the main roads' first. The world map (world-map.ts) draws this in place of
 * its countries; panning, zooming and the pins are its own.
 *
 * The data is OpenStreetMap's (scripts/build-street-data.mjs), one file a city, fetched when first wanted.
 */

/** The file the build script writes: positions as whole hundred-thousandths of a degree, each after the first a step from the one before. */
interface StreetFile {
  box: [west: number, south: number, east: number, north: number];
  limits: number[][];
  streets: [name: string, cls: number, lines: number[][]][];
  rivers: [name: string, metres: number, lines: number[][]][];
  rail: number[][];
}

/** Map units are scaled up by this before they go in a path, so a street's points don't lose their places to rounding when the map is close in. */
const UNIT = 1e6;

/** A straight-ish stretch of a street, where its name can go: its middle and the way it runs, in map units. */
interface Run {
  x: number;
  y: number;
  length: number;
  angle: number;
}

interface Street {
  name: string;
  /** Its most important class: 0 the highways, 1 main roads, 2 and 3 the lesser through roads, 4 the rest, 5 ramps. */
  cls: number;
  runs: Run[];
  /** The box around it, in map units, and the lines in path units (to light it up as the answer). */
  box: [number, number, number, number];
  paths: { cls: number; path: Path2D }[];
}

/** The streets of one class in one cell of a grid over the city, so only what is on screen is drawn. */
interface Cell {
  box: [number, number, number, number];
  byClass: (Path2D | null)[];
}

export interface StreetMap {
  /** The origin of path units, in map units. */
  ox: number;
  oy: number;
  /** The box the data covers, in map units. */
  box: [number, number, number, number];
  limits: Path2D;
  cells: Cell[];
  rivers: { metres: number; path: Path2D; box: [number, number, number, number] }[];
  rail: Path2D;
  /** Each street by name, named or not ("" holds the nameless ones), and the named ones in the order their names are placed. */
  byName: Map<string, Street>;
  named: Street[];
  /** Metres in one map unit across, at the city's latitude. */
  metres: number;
}

const GRID = 16;

function decode(line: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < line.length; i += 2) {
    x += line[i]!;
    y += line[i + 1]!;
    out.push(project(x / 1e5, y / 1e5));
  }
  return out;
}

const grow = (box: [number, number, number, number], x: number, y: number): void => {
  box[0] = Math.min(box[0], x);
  box[1] = Math.min(box[1], y);
  box[2] = Math.max(box[2], x);
  box[3] = Math.max(box[3], y);
};

/** Splits a line into stretches that run roughly straight (turning less than about 20° from where they set off). */
function runsOf(pts: readonly [number, number][]): Run[] {
  const runs: Run[] = [];
  let start = 0;
  const close = (end: number): void => {
    if (end <= start) return;
    const [x0, y0] = pts[start]!;
    const [x1, y1] = pts[end]!;
    let length = 0;
    for (let i = start + 1; i <= end; i++) length += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
    let angle = Math.atan2(y1 - y0, x1 - x0);
    // Never upside down.
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle < -Math.PI / 2) angle += Math.PI;
    runs.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, length, angle });
  };
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[start]!;
    const first = Math.atan2(pts[start + 1]![1] - ay, pts[start + 1]![0] - ax);
    const now = Math.atan2(pts[i]![1] - pts[i - 1]![1], pts[i]![0] - pts[i - 1]![0]);
    let turn = Math.abs(now - first);
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    if (turn > 0.35 && i - 1 > start) {
      close(i - 1);
      start = i - 1;
    }
  }
  close(pts.length - 1);
  return runs;
}

function toStreetMap(file: StreetFile): StreetMap {
  const [x0, y0] = project(file.box[0], file.box[3]);
  const [x1, y1] = project(file.box[2], file.box[1]);
  const ox = (x0 + x1) / 2;
  const oy = (y0 + y1) / 2;
  const line = (path: Path2D, pts: readonly [number, number][]): void => {
    pts.forEach(([x, y], i) => (i === 0 ? path.moveTo((x - ox) * UNIT, (y - oy) * UNIT) : path.lineTo((x - ox) * UNIT, (y - oy) * UNIT)));
  };

  const cells: Cell[] = Array.from({ length: GRID * GRID }, () => ({ box: [1, 1, 0, 0] as [number, number, number, number], byClass: [null, null, null, null, null, null] }));
  const byName = new Map<string, Street>();
  for (const [name, cls, lines] of file.streets) {
    let street = byName.get(name);
    if (!street) byName.set(name, (street = { name, cls, runs: [], box: [1, 1, 0, 0], paths: [] }));
    street.cls = Math.min(street.cls, cls);
    const own = new Path2D();
    for (const encoded of lines) {
      const pts = decode(encoded);
      if (pts.length < 2) continue;
      const box: [number, number, number, number] = [1, 1, 0, 0];
      for (const [x, y] of pts) grow(box, x, y);
      grow(street.box, box[0], box[1]);
      grow(street.box, box[2], box[3]);
      // A line goes in the cell its middle is in; the cell's box grows to hold all of it.
      const cx = Math.max(0, Math.min(GRID - 1, Math.floor((((box[0] + box[2]) / 2 - x0) / (x1 - x0)) * GRID)));
      const cy = Math.max(0, Math.min(GRID - 1, Math.floor((((box[1] + box[3]) / 2 - y0) / (y1 - y0)) * GRID)));
      const cell = cells[cy * GRID + cx]!;
      grow(cell.box, box[0], box[1]);
      grow(cell.box, box[2], box[3]);
      line((cell.byClass[cls] ??= new Path2D()), pts);
      line(own, pts);
      if (name && cls < 5) street.runs.push(...runsOf(pts));
    }
    street.paths.push({ cls, path: own });
  }
  const named = [...byName.values()].filter((s) => s.name && s.runs.length > 0);
  // The main roads' names go down first; of two of a class, the longer street's.
  const span = (s: Street): number => Math.hypot(s.box[2] - s.box[0], s.box[3] - s.box[1]);
  named.sort((a, b) => a.cls - b.cls || span(b) - span(a));

  const limits = new Path2D();
  for (const ring of file.limits) {
    line(limits, decode(ring));
    limits.closePath();
  }
  const rivers = file.rivers.map(([, metres, lines]) => {
    const path = new Path2D();
    const box: [number, number, number, number] = [1, 1, 0, 0];
    for (const encoded of lines) {
      const pts = decode(encoded);
      for (const [x, y] of pts) grow(box, x, y);
      line(path, pts);
    }
    return { metres, path, box };
  });
  const rail = new Path2D();
  for (const encoded of file.rail) line(rail, decode(encoded));
  const lat = (file.box[1] + file.box[3]) / 2;
  return { ox, oy, box: [x0, y0, x1, y1], limits, cells, rivers, rail, byName, named, metres: 40_075_016 * Math.cos((lat * Math.PI) / 180) };
}

const loading = new Map<string, Promise<StreetMap>>();
const loaded = new Map<string, StreetMap>();

/** A city's street map, by its id ("wpg"), fetched the first time it is wanted. */
export function loadStreetMap(id: string): Promise<StreetMap> {
  let p = loading.get(id);
  if (!p) {
    p = fetch(`/map/streets-${id}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`map data ${r.status}`);
        return r.json() as Promise<StreetFile>;
      })
      .then((file) => {
        const map = toStreetMap(file);
        loaded.set(id, map);
        return map;
      })
      .catch((e: unknown) => {
        // Let a later draw try again (a phone that was offline for a moment).
        loading.delete(id);
        throw e;
      });
    loading.set(id, p);
  }
  return p;
}

export const streetMapOf = (id: string): StreetMap | undefined => loaded.get(id);

/** The answer's streets go by their name in the street data ("wpg:Portage Avenue"). */
const plain = (name: string): string => name.slice(name.indexOf(":") + 1);

/** The box around the streets with these names (as the answer gives them), in degrees, or null if none is in the data. */
export function streetBox(map: StreetMap, names: readonly string[]): GeoBox | null {
  const box: [number, number, number, number] = [1, 1, 0, 0];
  for (const n of names) {
    const s = map.byName.get(plain(n));
    if (!s) continue;
    grow(box, s.box[0], s.box[1]);
    grow(box, s.box[2], s.box[3]);
  }
  if (box[0] > box[2]) return null;
  const lon = (x: number): number => x * 360 - 180;
  const lat = (y: number): number => (2 * Math.atan(Math.exp((1 - 2 * y) * Math.PI)) - Math.PI / 2) * (180 / Math.PI);
  return { west: lon(box[0]), east: lon(box[2]), north: lat(box[1]), south: lat(box[3]) };
}

/* ------------------------------------------------------------------ drawing */

/** The view: the map point at the middle of the canvas, pixels per map unit, and the canvas's size. */
export interface View {
  cx: number;
  cy: number;
  k: number;
  w: number;
  h: number;
}

const OUTSIDE = "#d3ccb8";
const LAND = "#e4ddcb";
const WATER = "#86afd0";
const RAIL = "#a29d8f";
const CASING = "#c3b99f";
const ROAD = ["#f4cf7c", "#fffdf6", "#fffdf6", "#fffdf6", "#ffffff", "#fffdf6"];
const ROAD_CASING = ["#c29a45", CASING, CASING, CASING, CASING, CASING];
const ANSWER = "#ff7a45";
const HALO = "rgba(255,253,246,.92)";
/** Roughly how wide each class of road is, in metres, and the fewest pixels it is drawn at however far out the map is. */
const ROAD_METRES = [26, 20, 16, 13, 9, 8];
const ROAD_MIN_PX = [2.4, 2, 1.5, 1.1, 0.6, 0.6];
/** How far in the map has to be (metres to a pixel at most) before a class's names come in: highways and main roads at once. */
const NAMES_FROM = [60, 60, 30, 20, 10];
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Metres to a pixel at this zoom. */
export const metresPerPixel = (map: StreetMap, k: number): number => map.metres / k;

/** Draws the land, rivers, railways and streets, the answer's streets lit up. */
export function drawStreetMap(ctx: CanvasRenderingContext2D, map: StreetMap, v: View, answer: readonly string[]): void {
  ctx.fillStyle = OUTSIDE;
  ctx.fillRect(0, 0, v.w, v.h);
  const vx0 = v.cx - v.w / 2 / v.k;
  const vx1 = v.cx + v.w / 2 / v.k;
  const vy0 = v.cy - v.h / 2 / v.k;
  const vy1 = v.cy + v.h / 2 / v.k;
  const seen = (b: readonly number[]): boolean => !(b[2]! < vx0 || b[0]! > vx1 || b[3]! < vy0 || b[1]! > vy1);
  const mpp = metresPerPixel(map, v.k);
  const scale = v.k / UNIT;
  /** A width in pixels, in path units. */
  const px = (n: number): number => n / scale;

  ctx.save();
  ctx.translate(v.w / 2 + (map.ox - v.cx) * v.k, v.h / 2 + (map.oy - v.cy) * v.k);
  ctx.scale(scale, scale);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // Inside the city limits the land is a shade lighter.
  ctx.fillStyle = LAND;
  ctx.fill(map.limits, "evenodd");
  ctx.strokeStyle = "rgba(120,112,90,.35)";
  ctx.lineWidth = px(1.2);
  ctx.setLineDash([px(6), px(5)]);
  ctx.stroke(map.limits);
  ctx.setLineDash([]);

  ctx.strokeStyle = WATER;
  for (const r of map.rivers) {
    if (!seen(r.box)) continue;
    ctx.lineWidth = px(Math.max(r.metres >= 40 ? 3 : 1.4, r.metres / mpp));
    ctx.stroke(r.path);
  }

  ctx.strokeStyle = RAIL;
  ctx.lineWidth = px(1.3);
  ctx.setLineDash([px(5), px(3)]);
  ctx.stroke(map.rail);
  ctx.setLineDash([]);

  const cells = map.cells.filter((c) => seen(c.box));
  const width = (cls: number): number => Math.max(ROAD_MIN_PX[cls]!, ROAD_METRES[cls]! / mpp);
  // Casings under everything first (once the roads are wide enough to have edges), then the roads, lesser first so the main roads cross over them.
  const order = [4, 5, 3, 2, 1, 0];
  for (const cls of order) {
    const wpx = width(cls);
    if (wpx < 2.2) continue;
    ctx.strokeStyle = ROAD_CASING[cls]!;
    ctx.lineWidth = px(wpx + 1.6);
    for (const c of cells) if (c.byClass[cls]) ctx.stroke(c.byClass[cls]!);
  }
  for (const cls of order) {
    const wpx = width(cls);
    ctx.strokeStyle = ROAD[cls]!;
    // Far out, the side streets are a faint mesh rather than a white smear.
    ctx.globalAlpha = cls >= 4 ? clamp(0.7 + (12 - mpp) / 20, 0.7, 1) : 1;
    ctx.lineWidth = px(wpx);
    for (const c of cells) if (c.byClass[cls]) ctx.stroke(c.byClass[cls]!);
  }
  ctx.globalAlpha = 1;

  // The answer: every stretch of the street with that name, bright and wide enough to see from the whole city.
  for (const n of answer) {
    const s = map.byName.get(plain(n));
    if (!s) continue;
    for (const { cls, path } of s.paths) {
      const wpx = Math.max(5, width(cls) + 2);
      ctx.strokeStyle = "#b8431a";
      ctx.lineWidth = px(wpx + 2.5);
      ctx.stroke(path);
      ctx.strokeStyle = ANSWER;
      ctx.lineWidth = px(wpx);
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

const widths = new Map<string, number>();

/**
 * The street names, once the answer is out: the answer's first, then the main roads, and the side streets
 * when the map is close enough. A name sits along a straight stretch of its street that is long enough to
 * hold it, nearest the middle of the screen first, and only where nothing is in the way. `taken` holds the
 * screen boxes already used (the pins), and gains each name's.
 */
export function drawStreetNames(ctx: CanvasRenderingContext2D, map: StreetMap, v: View, answer: readonly string[], taken: [number, number, number, number][]): void {
  const mpp = metresPerPixel(map, v.k);
  const free = (x0: number, y0: number, x1: number, y1: number): boolean => taken.every((t) => x1 < t[0] || x0 > t[2] || y1 < t[1] || y0 > t[3]);
  const sx = (x: number): number => (x - v.cx) * v.k + v.w / 2;
  const sy = (y: number): number => (y - v.cy) * v.k + v.h / 2;
  const widthOf = (text: string): number => {
    const key = `${ctx.font}|${text}`;
    let n = widths.get(key);
    if (n === undefined) widths.set(key, (n = ctx.measureText(text).width));
    return n;
  };
  const lit = new Set(answer.map(plain));
  const list = [...map.named.filter((s) => lit.has(s.name)), ...map.named.filter((s) => !lit.has(s.name))];
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = HALO;
  ctx.lineWidth = 3.5;
  for (const s of list) {
    const isAnswer = lit.has(s.name);
    const from = NAMES_FROM[Math.min(s.cls, 4)]!;
    // Names fade in over the last stretch of the way in.
    const alpha = isAnswer ? 1 : clamp((from / mpp - 1) / 0.35, 0, 1);
    if (alpha <= 0) continue;
    if (sx(s.box[2]) < 0 || sx(s.box[0]) > v.w || sy(s.box[3]) < 0 || sy(s.box[1]) > v.h) continue;
    const size = isAnswer ? 14 : s.cls <= 1 ? 12.5 : s.cls <= 3 ? 11.5 : 10;
    ctx.font = `${isAnswer || s.cls <= 1 ? 700 : 600} ${size}px Sora, system-ui, sans-serif`;
    const tw = widthOf(s.name);
    // The stretches long enough on screen to hold the name, nearest the middle of the screen first.
    const fits = s.runs
      .map((r) => ({ r, x: sx(r.x), y: sy(r.y) }))
      .filter(({ r, x, y }) => r.length * v.k >= tw + (s.cls >= 4 ? 6 : 14) && x > 8 && x < v.w - 8 && y > 8 && y < v.h - 8)
      .sort((a, b) => Math.hypot(a.x - v.w / 2, a.y - v.h / 2) - Math.hypot(b.x - v.w / 2, b.y - v.h / 2));
    const placed: [number, number][] = [];
    for (const { r, x, y } of fits) {
      // A long street is named again further along, but not crowded with its own name.
      if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < Math.max(260, tw * 2.2))) continue;
      if (placed.length >= 4) break;
      const cos = Math.abs(Math.cos(r.angle));
      const sin = Math.abs(Math.sin(r.angle));
      const bw = (cos * tw + sin * size) / 2 + 2;
      const bh = (sin * tw + cos * size) / 2 + 2;
      if (!free(x - bw, y - bh, x + bw, y + bh)) continue;
      taken.push([x - bw, y - bh, x + bw, y + bh]);
      placed.push([x, y]);
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r.angle);
      ctx.strokeText(s.name, 0, 0.5);
      ctx.fillStyle = isAnswer ? "#9a3412" : s.cls <= 1 ? "#3b382f" : "#57534a";
      ctx.fillText(s.name, 0, 0.5);
      ctx.restore();
    }
    if (isAnswer && placed.length === 0) {
      // The answer is always named: a street too short or winding to hold its name along it has it level, just above its stretch nearest the middle.
      const near = s.runs
        .map((r) => ({ x: sx(r.x), y: sy(r.y) }))
        .sort((a, b) => Math.hypot(a.x - v.w / 2, a.y - v.h / 2) - Math.hypot(b.x - v.w / 2, b.y - v.h / 2))[0];
      if (!near) continue;
      const x = clamp(near.x, tw / 2 + 6, v.w - tw / 2 - 6);
      const y = [near.y - 16, near.y + 16].find((at) => free(x - tw / 2 - 2, at - size / 2 - 2, x + tw / 2 + 2, at + size / 2 + 2)) ?? near.y - 16;
      taken.push([x - tw / 2 - 2, y - size / 2 - 2, x + tw / 2 + 2, y + size / 2 + 2]);
      ctx.globalAlpha = 1;
      ctx.strokeText(s.name, x, y);
      ctx.fillStyle = "#9a3412";
      ctx.fillText(s.name, x, y);
    }
  }
  ctx.restore();
}

/** OpenStreetMap's licence asks for its name on the map. */
export function drawCredit(ctx: CanvasRenderingContext2D, v: View): void {
  ctx.save();
  ctx.font = "500 9.5px Sora, system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(70,66,56,.7)";
  ctx.fillText("© OpenStreetMap contributors", 6, v.h - 4);
  ctx.restore();
}
