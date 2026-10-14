import { MAP_NORTH, MAP_SOUTH, decodeCountries, distanceKm, project, unproject, type CountryShape, type GeoBox, type LatLon, type Topology } from "@dtg/protocol";
import { drawCredit, drawStreetMap, drawStreetNames, loadStreetMap, streetBox, streetMapOf } from "./street-map.js";

/**
 * The world map: country outlines and nothing else (no names, no provinces), on a canvas that pans and
 * zooms. Plain DOM, like the drawing screen, so React never re-renders while a finger is on it.
 *
 * The outlines come in three levels of detail, loaded as they are needed: a light one for the whole
 * world, a middle one, and a detailed one that keeps coasts and borders sharp when zoomed right in.
 * Only what is on screen is drawn.
 *
 * Once a round's answer is out the map turns into an atlas: country names, then lakes, rivers and cities,
 * each appearing as the map gets close enough for it to mean something.
 *
 * In a game on a city's streets the same map shows that city's streets instead (street-map.ts), and their
 * names once the answer is out.
 */

/* ------------------------------------------------------------------ the outlines */

/** One piece of a country (the mainland, an island), in map units. */
interface Piece {
  /** Outer ring, then holes: x, y, x, y, … */
  rings: Float64Array[];
  box: [x0: number, y0: number, x1: number, y1: number];
  path: Path2D | null;
}
interface Land {
  name: string;
  pieces: Piece[];
  /** The box around the largest piece, in degrees (so France is France, not France and French Guiana). */
  main: GeoBox;
}
type Level = Land[];

/** Detail levels, lightest first, and the zoom (pixels across the whole world) from which each is used. */
const LEVELS = [
  { file: "/map/countries-110m.json", from: 0 },
  { file: "/map/countries-50m.json", from: 1600 },
  { file: "/map/countries-10m.json", from: 9000 },
] as const;

const loading: (Promise<Level> | null)[] = [null, null, null];
const loaded: (Level | null)[] = [null, null, null];

const toLevel = (topo: Topology): Level => shapesToLevel(decodeCountries(topo));

function shapesToLevel(shapes: readonly CountryShape[]): Level {
  const out: Level = [];
  for (const c of shapes) {
    if (c.name === "Antarctica") continue;
    let main: GeoBox = { west: -180, south: MAP_SOUTH, east: 180, north: MAP_NORTH };
    let mainArea = -1;
    const pieces: Piece[] = c.polygons.map((poly) => {
      const box: Piece["box"] = [1, 1, 0, 0];
      const geo: GeoBox = { west: 180, south: 90, east: -180, north: -90 };
      const rings = poly.map((ring, r) => {
        const xy = new Float64Array(ring.length);
        for (let i = 0; i < ring.length; i += 2) {
          const [x, y] = project(ring[i]!, ring[i + 1]!);
          xy[i] = x;
          xy[i + 1] = y;
          if (r === 0) {
            box[0] = Math.min(box[0], x);
            box[1] = Math.min(box[1], y);
            box[2] = Math.max(box[2], x);
            box[3] = Math.max(box[3], y);
            geo.west = Math.min(geo.west, ring[i]!);
            geo.east = Math.max(geo.east, ring[i]!);
            geo.south = Math.min(geo.south, ring[i + 1]!);
            geo.north = Math.max(geo.north, ring[i + 1]!);
          }
        }
        return xy;
      });
      const area = (box[2] - box[0]) * (box[3] - box[1]);
      if (area > mainArea) {
        mainArea = area;
        main = geo;
      }
      return { rings, box, path: null };
    });
    // A piece that runs off one edge of the map (it crosses the date line) is drawn again coming in from the other.
    for (const piece of [...pieces]) {
      const shift = piece.box[2] > 1 ? -1 : piece.box[0] < 0 ? 1 : 0;
      if (shift === 0) continue;
      pieces.push({ rings: piece.rings.map((ring) => ring.map((v, i) => (i % 2 === 0 ? v + shift : v))), box: [piece.box[0] + shift, piece.box[1], piece.box[2] + shift, piece.box[3]], path: null });
    }
    out.push({ name: c.name, pieces, main: { ...main, west: Math.max(-180, main.west), east: Math.min(180, main.east) } });
  }
  return out;
}

function loadLevel(i: number): Promise<Level> {
  loading[i] ??= fetch(LEVELS[i]!.file)
    .then((r) => {
      if (!r.ok) throw new Error(`map data ${r.status}`);
      return r.json() as Promise<Topology>;
    })
    .then((topo) => {
      const level = toLevel(topo);
      loaded[i] = level;
      return level;
    })
    .catch((e: unknown) => {
      // Let a later draw try again (a phone that was offline for a moment).
      loading[i] = null;
      throw e;
    });
  return loading[i]!;
}

/** The states and provinces of the countries a game can zoom in on, by the zoom's id; each is fetched when first wanted. */
const regionsLoading = new Map<string, Promise<Level>>();
const regionsLoaded = new Map<string, Level>();

function loadRegions(id: string): Promise<Level> {
  let p = regionsLoading.get(id);
  if (!p) {
    p = fetch(`/map/regions-${id}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`map data ${r.status}`);
        return r.json() as Promise<CountryShape[]>;
      })
      .then((shapes) => {
        const level = shapesToLevel(shapes);
        regionsLoaded.set(id, level);
        return level;
      })
      .catch((e: unknown) => {
        regionsLoading.delete(id);
        throw e;
      });
    regionsLoading.set(id, p);
  }
  return p;
}

function pathOf(piece: Piece): Path2D {
  if (piece.path) return piece.path;
  const p = new Path2D();
  for (const ring of piece.rings) {
    p.moveTo(ring[0]!, ring[1]!);
    for (let i = 2; i < ring.length; i += 2) p.lineTo(ring[i]!, ring[i + 1]!);
    p.closePath();
  }
  piece.path = p;
  return p;
}

/* ------------------------------------------------------------------ rivers, lakes and cities */

/** What the map adds once the answer is out. Everything is in map units. */
interface River {
  name: string;
  /** 1 (the Amazon) to 6 (shown only close in). */
  rank: number;
  box: Piece["box"];
  path: Path2D;
  /** Where its name can go, one for each stretch: a point on the river and the way it runs there. */
  anchors: { x: number; y: number; angle: number }[];
}
interface Lake {
  name: string;
  box: Piece["box"];
  path: Path2D;
}
interface City {
  name: string;
  x: number;
  y: number;
  /** 0 (the largest) upwards; a capital counts as one more prominent than its size. */
  rank: number;
  capital: boolean;
}
interface Features {
  rivers: River[];
  lakes: Lake[];
  cities: City[];
}
/** The file scripts/build-feature-data.mjs writes. */
interface FeatureFile {
  rivers: [name: string, rank: number, lines: number[][]][];
  lakes: [name: string, rank: number, polygons: number[][][]][];
  cities: [name: string, lat: number, lon: number, rank: number, capital: number][];
}

let features: Features | null = null;
let featuresLoading: Promise<Features> | null = null;

function toFeatures(file: FeatureFile): Features {
  const grow = (box: Piece["box"], x: number, y: number): void => {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  };
  const rivers = file.rivers.map(([name, rank, lines]): River => {
    const box: Piece["box"] = [1, 1, 0, 0];
    const path = new Path2D();
    const anchors: River["anchors"] = [];
    for (const line of lines) {
      const xy: number[] = [];
      let length = 0;
      for (let i = 0; i < line.length; i += 2) {
        const [x, y] = project(line[i]!, line[i + 1]!);
        if (i > 0) length += Math.hypot(x - xy[i - 2]!, y - xy[i - 1]!);
        xy.push(x, y);
        grow(box, x, y);
        if (i === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      // The name sits halfway along the stretch, turned the way the river runs there (and never upside down).
      let run = 0;
      for (let i = 2; i < xy.length; i += 2) {
        run += Math.hypot(xy[i]! - xy[i - 2]!, xy[i + 1]! - xy[i - 1]!);
        if (run < length / 2) continue;
        const a = Math.max(0, i - 4);
        const b = Math.min(xy.length - 2, i + 4);
        let angle = Math.atan2(xy[b + 1]! - xy[a + 1]!, xy[b]! - xy[a]!);
        if (angle > Math.PI / 2) angle -= Math.PI;
        if (angle < -Math.PI / 2) angle += Math.PI;
        anchors.push({ x: xy[i]!, y: xy[i + 1]!, angle });
        break;
      }
    }
    return { name, rank, box, path, anchors };
  });
  const lakes = file.lakes.map(([name, , polygons]): Lake => {
    const box: Piece["box"] = [1, 1, 0, 0];
    const path = new Path2D();
    for (const poly of polygons) {
      poly.forEach((ring, r) => {
        for (let i = 0; i < ring.length; i += 2) {
          const [x, y] = project(ring[i]!, ring[i + 1]!);
          if (r === 0) grow(box, x, y);
          if (i === 0) path.moveTo(x, y);
          else path.lineTo(x, y);
        }
        path.closePath();
      });
    }
    return { name, box, path };
  });
  const cities = file.cities.map(([name, lat, lon, rank, capital]): City => {
    const [x, y] = project(lon, lat);
    return { name, x, y, rank: capital ? Math.max(0, rank - 1) : rank, capital: capital === 1 };
  });
  return { rivers, lakes, cities };
}

function loadFeatures(): Promise<Features> {
  featuresLoading ??= fetch("/map/features.json")
    .then((r) => {
      if (!r.ok) throw new Error(`map data ${r.status}`);
      return r.json() as Promise<FeatureFile>;
    })
    .then((file) => (features = toFeatures(file)))
    .catch((e: unknown) => {
      featuresLoading = null;
      throw e;
    });
  return featuresLoading;
}

/** The zoom (pixels across the whole world) from which a river of each rank is drawn; its name comes in closer still. */
const RIVER_FROM = [1400, 1400, 2400, 3800, 6000, 9000, 14_000];
/** The same for a city of each rank (capitals count as one rank more prominent). */
const CITY_FROM = [1300, 2300, 3800, 6500, 11_000, 16_000, 20_000];
/** How visible something is that appears at zoom `from`: it fades in over the next third. */
const shown = (k: number, from: number): number => clamp((k / from - 1) / 0.33, 0, 1);

/* ------------------------------------------------------------------ names */

/** Where a country's (or a state's) name goes: on its largest piece. */
interface Label {
  /** The name the outline data uses, and the one to show. */
  name: string;
  text: string;
  /** The outline of the largest piece, and the box around it. */
  ring: Float64Array;
  box: Piece["box"];
  x: number;
  y: number;
}
const labelsFor = new WeakMap<Level, Label[]>();
/** Names too long to sit on their country. */
const SHORT: Record<string, string> = { "United States of America": "United States" };

/** The widest stretch of a ring along the line at `y`, kept within lo…hi. */
function widestSpan(ring: Float64Array, y: number, lo: number, hi: number): [number, number] | null {
  const xs: number[] = [];
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const y0 = ring[j + 1]!;
    const y1 = ring[i + 1]!;
    if (y0 > y !== y1 > y) xs.push(ring[j]! + ((y - y0) / (y1 - y0)) * (ring[i]! - ring[j]!));
  }
  xs.sort((a, b) => a - b);
  let best: [number, number] | null = null;
  for (let i = 0; i + 1 < xs.length; i += 2) {
    const a = Math.max(xs[i]!, lo);
    const b = Math.min(xs[i + 1]!, hi);
    if (b - a > (best ? best[1] - best[0] : 0)) best = [a, b];
  }
  return best;
}

function labelsOf(level: Level): Label[] {
  let out = labelsFor.get(level);
  if (out) return out;
  out = [];
  for (const land of level) {
    // The largest piece by area, and the height its weight sits at.
    let best: Piece | null = null;
    let bestArea = 0;
    let bestY = 0;
    for (const piece of land.pieces) {
      const ring = piece.rings[0]!;
      let area = 0;
      let cy = 0;
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const cross = ring[j]! * ring[i + 1]! - ring[i]! * ring[j + 1]!;
        area += cross;
        cy += (ring[j + 1]! + ring[i + 1]!) * cross;
      }
      if (Math.abs(area) > bestArea) {
        best = piece;
        bestArea = Math.abs(area);
        bestY = cy / (3 * area);
      }
    }
    if (!best) continue;
    const ring = best.rings[0]!;
    // The name goes in the middle of the widest stretch at that height, so it lands inside a country shaped like a horseshoe too.
    const span = widestSpan(ring, bestY, -1, 2);
    if (!span) continue;
    // A state is filed under its country ("us:Texas").
    out.push({ name: land.name, text: SHORT[land.name] ?? land.name.replace(/^[a-z]+:/, ""), ring, box: best.box, x: (span[0] + span[1]) / 2, y: bestY });
  }
  labelsFor.set(level, out);
  return out;
}

const widths = new Map<string, number>();

/* ------------------------------------------------------------------ the map */

export interface MapMarker {
  lat: number;
  lon: number;
  /** Fill and text colours, and the letter inside. */
  bg: string;
  fg: string;
  label: string;
  /** Where its line goes: the spot its distance was measured to. */
  to?: LatLon;
}

export interface WorldMapOptions {
  /** The part of the map to open on. */
  view: GeoBox;
  /** A finger (or mouse) can pan and zoom, and a tap drops the pin. */
  interactive: boolean;
  onPin?: (at: LatLon) => void;
  /** Called once the first outlines are on screen. */
  onReady?: () => void;
  /** Draw the borders between countries (on unless this is false). Without them only the coastlines show. */
  borders?: boolean;
  /** A country's states or provinces to draw over it, by the zoom's id ("us"): the game is played inside that country. */
  regions?: string;
  /** A city's streets to draw instead of the world, by its id ("wpg"): the game is played on them. `view` is then the city. */
  city?: string;
}

export interface WorldMap {
  /** Moves to a part of the map, over `ms` milliseconds (at once when 0). */
  setView(box: GeoBox, ms?: number): void;
  /** This device's pin (null takes it off). */
  setPin(at: LatLon | null): void;
  /** When locked, taps no longer move the pin (panning and zooming still work). */
  setLocked(locked: boolean): void;
  /** The answer and everyone's pins; the map then flies to the answer and the nearer pins, and names what is around it. (On a city's map, `countries` are the answer's streets.) */
  showAnswer(answer: { lat: number; lon: number; countries: readonly string[] }, markers: readonly MapMarker[]): void;
  clearAnswer(): void;
  /** Pins to show without an answer (a team's own, while it votes on one); the map moves to fit them. */
  showPins(markers: readonly MapMarker[], ms?: number): void;
  destroy(): void;
}

const OCEAN = "#12202e";
const LAND = "#e9e4d6";
const BORDER = "#8d8a7c";
const ANSWER = "#ff7a45";
const RIVER = "#7aa6c8";
const HALO = "rgba(233,228,214,.9)";
/** When the map flies to an answer it first centres on it from this far out: this much of the world's width across the screen. */
const BROAD = 0.2;
/** Map units from the top of the map to its bottom edge. */
const TOP = project(0, MAP_NORTH)[1];
const BOTTOM = project(0, MAP_SOUTH)[1];
/** The closest zoom: the whole world would be this many pixels across (about 100 km across a phone). */
const MAX_K = 160_000;
/** On a city's map: about a metre and a half to a pixel. */
const CITY_MAX_K = 2 ** 24;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function mountWorldMap(host: HTMLElement, opts: WorldMapOptions): WorldMap {
  const root = document.createElement("div");
  root.className = "wm";
  const canvas = document.createElement("canvas");
  canvas.className = "wm-canvas";
  canvas.setAttribute("role", "img");
  const city = opts.city;
  canvas.setAttribute("aria-label", city === undefined ? "World map" : "Street map");
  root.append(canvas);
  host.append(root);
  const ctx = canvas.getContext("2d")!;

  let w = 1;
  let h = 1;
  let dpr = 1;
  // The view: the map point at the middle of the canvas, and pixels per map unit.
  let cx = 0.5;
  let cy = 0.5;
  let k = 400;
  /** The box last asked for, kept so a resize (a rotated phone) shows the same part of the map until someone moves it. */
  let wanted: GeoBox | null = opts.view;
  let pin: LatLon | null = null;
  let locked = false;
  let answer: { lat: number; lon: number; countries: readonly string[] } | null = null;
  let markers: readonly MapMarker[] = [];
  let frame = 0;
  let tween = 0;
  /** A pause between two parts of a move. */
  let pause: ReturnType<typeof setTimeout> | undefined;
  /** Where the map last flew to for an answer, so the same answer told twice doesn't start the flight again. */
  let flown = "";
  let ready = false;
  let dead = false;

  /** The zoom that just fits a box on screen. */
  const fitK = (box: GeoBox): number => {
    const [x0, y0] = project(box.west, box.north);
    const [x1, y1] = project(box.east, box.south);
    return Math.min(w / Math.max(1e-9, x1 - x0), h / Math.max(1e-9, y1 - y0));
  };
  /** On a city's map: the city, which the map can't be zoomed out or dragged far beyond. */
  const cityBox = opts.view;
  const minK = (): number => (city === undefined ? Math.min(w, h / (BOTTOM - TOP)) : fitK(cityBox) * 0.6);
  const maxK = city === undefined ? MAX_K : CITY_MAX_K;
  /** Keeps the map from being dragged off screen. */
  function settle(): void {
    k = clamp(k, minK(), maxK);
    if (city !== undefined) {
      const [x0, y0] = project(cityBox.west, cityBox.north);
      const [x1, y1] = project(cityBox.east, cityBox.south);
      cx = clamp(cx, x0, x1);
      cy = clamp(cy, y0, y1);
      return;
    }
    const halfW = w / 2 / k;
    const halfH = h / 2 / k;
    cx = halfW >= 0.5 ? 0.5 : clamp(cx, halfW, 1 - halfW);
    const mid = (TOP + BOTTOM) / 2;
    cy = halfH >= (BOTTOM - TOP) / 2 ? mid : clamp(cy, TOP + halfH, BOTTOM - halfH);
  }
  const toScreen = (lat: number, lon: number): [number, number] => {
    const [x, y] = project(lon, lat);
    return [(x - cx) * k + w / 2, (y - cy) * k + h / 2];
  };
  const toGeo = (sx: number, sy: number): LatLon => unproject((sx - w / 2) / k + cx, (sy - h / 2) / k + cy);

  /** The centre and zoom that show a box, with a little room around it. */
  function fit(box: GeoBox): { cx: number; cy: number; k: number } {
    const [x0, y0] = project(box.west, box.north);
    const [x1, y1] = project(box.east, box.south);
    const kk = clamp(Math.min(w / Math.max(1e-9, x1 - x0), h / Math.max(1e-9, y1 - y0)) * 0.92, minK(), maxK);
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, k: kk };
  }

  function schedule(): void {
    if (frame || dead) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }

  /** The most detailed outlines already here for this zoom, asking for better ones in the background. */
  function levelForZoom(): Level | null {
    let want = 0;
    for (let i = 0; i < LEVELS.length; i++) if (k >= LEVELS[i]!.from) want = i;
    for (let i = 0; i <= want; i++) if (!loaded[i]) void loadLevel(i).then(schedule, () => undefined);
    for (let i = want; i >= 0; i--) if (loaded[i]) return loaded[i]!;
    return null;
  }

  function draw(): void {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (city !== undefined) return drawCity(city);
    ctx.fillStyle = OCEAN;
    ctx.fillRect(0, 0, w, h);
    const level = levelForZoom();
    if (!level) return;
    if (!ready) {
      ready = true;
      opts.onReady?.();
    }
    const vx0 = cx - w / 2 / k;
    const vx1 = cx + w / 2 / k;
    const vy0 = cy - h / 2 / k;
    const vy1 = cy + h / 2 / k;
    ctx.save();
    ctx.translate(w / 2 - cx * k, h / 2 - cy * k);
    ctx.scale(k, k);
    ctx.lineJoin = "round";
    ctx.lineWidth = 1 / k;
    // Without borders, each country is outlined in its own colour: that hides the seams between neighbours and leaves the coast.
    ctx.strokeStyle = opts.borders === false ? LAND : BORDER;
    const lit: Path2D[] = [];
    // The country's states or provinces go on top of the countries, with their own borders.
    const regions = opts.regions === undefined ? undefined : regionsLoaded.get(opts.regions);
    if (opts.regions !== undefined && !regions) void loadRegions(opts.regions).then(schedule, () => undefined);
    for (const land of regions ? [...level, ...regions] : level) {
      for (const piece of land.pieces) {
        const b = piece.box;
        if (b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1) continue;
        // A speck smaller than a pixel isn't worth a path.
        if ((b[2] - b[0]) * k < 0.6 && (b[3] - b[1]) * k < 0.6) continue;
        const path = pathOf(piece);
        ctx.fillStyle = LAND;
        ctx.fill(path, "evenodd");
        ctx.stroke(path);
        if (answer?.countries.includes(land.name)) lit.push(path);
      }
    }
    if (lit.length > 0) {
      ctx.fillStyle = ANSWER;
      ctx.globalAlpha = 0.75;
      for (const path of lit) ctx.fill(path, "evenodd");
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2 / k;
      ctx.strokeStyle = "#b8431a";
      for (const path of lit) ctx.stroke(path);
    }
    if (answer && features) {
      const seen = (b: Piece["box"]): boolean => !(b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1);
      ctx.fillStyle = OCEAN;
      for (const lake of features.lakes) {
        // A lake of a couple of pixels is only a smudge.
        if (seen(lake.box) && (lake.box[2] - lake.box[0]) * k >= 3) ctx.fill(lake.path, "evenodd");
      }
      ctx.strokeStyle = RIVER;
      ctx.lineCap = "round";
      for (const river of features.rivers) {
        const a = shown(k, RIVER_FROM[river.rank] ?? 14_000);
        if (a <= 0 || !seen(river.box)) continue;
        ctx.globalAlpha = a;
        ctx.lineWidth = (river.rank <= 2 ? 1.8 : river.rank <= 4 ? 1.4 : 1.1) / k;
        ctx.stroke(river.path);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (answer) drawNames(vx0, vy0, vx1, vy1);
    drawMarks();
  }

  /** A city's streets, and their names once the answer is out. */
  function drawCity(id: string): void {
    const streets = streetMapOf(id);
    if (!streets) {
      ctx.fillStyle = "#d3ccb8";
      ctx.fillRect(0, 0, w, h);
      void loadStreetMap(id).then(schedule, () => undefined);
      return;
    }
    if (!ready) {
      ready = true;
      opts.onReady?.();
    }
    const view = { cx, cy, k, w, h };
    drawStreetMap(ctx, streets, view, answer?.countries ?? []);
    if (answer) {
      // Names keep clear of the pins.
      const taken: [number, number, number, number][] = markers.map((m) => {
        const [mx, my] = toScreen(m.lat, m.lon);
        return [mx - 13, my - 13, mx + 13, my + 13];
      });
      drawStreetNames(ctx, streets, view, answer.countries, taken);
    }
    drawMarks();
    drawCredit(ctx, view);
  }

  /** The names on the map once the answer is out: countries first, then cities and rivers, each only where there is room. */
  function drawNames(vx0: number, vy0: number, vx1: number, vy1: number): void {
    const taken: [number, number, number, number][] = [];
    const free = (x0: number, y0: number, x1: number, y1: number): boolean => taken.every((t) => x1 < t[0] || x0 > t[2] || y1 < t[1] || y0 > t[3]);
    const sx = (x: number): number => (x - cx) * k + w / 2;
    const sy = (y: number): number => (y - cy) * k + h / 2;
    const widthOf = (text: string): number => {
      const key = `${ctx.font}|${text}`;
      let v = widths.get(key);
      if (v === undefined) widths.set(key, (v = ctx.measureText(text).width));
      return v;
    };
    // Names keep clear of the answer's star and of the pins.
    if (answer && answer.countries.length === 0) {
      const [ax, ay] = toScreen(answer.lat, answer.lon);
      taken.push([ax - 17, ay - 17, ax + 17, ay + 17]);
    }
    for (const m of markers) {
      const [mx, my] = toScreen(m.lat, m.lon);
      taken.push([mx - 13, my - 13, mx + 13, my + 13]);
    }
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.strokeStyle = HALO;
    ctx.lineWidth = 3;

    /** The names of countries, or of states (smaller, and not in capitals). */
    const lands = (labels: readonly Label[], state: boolean): void => {
      // The answer first, then the largest on screen, so a big country keeps its name when a small neighbour's would overlap it.
      const list: { l: Label; size: number }[] = [];
      for (const l of labels) {
        const b = l.box;
        if (b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1) continue;
        const size = Math.sqrt((b[2] - b[0]) * (b[3] - b[1])) * k;
        if (size >= 30) list.push({ l, size });
      }
      const first = (l: Label): number => (answer?.countries.includes(l.name) ? 1 : 0);
      list.sort((p, q) => first(q.l) - first(p.l) || q.size - p.size);
      for (const { l, size } of list) {
        const px = state ? clamp(size * 0.07, 10, 13) : clamp(size * 0.085, 10, 17);
        ctx.font = `${state ? 600 : 700} ${px.toFixed(1)}px Sora, system-ui, sans-serif`;
        const text = state ? l.text : l.text.toUpperCase();
        const tw = widthOf(text) + (state ? 0 : text.length);
        let x = sx(l.x);
        let y = sy(l.y);
        const mx = Math.min(tw / 2 + 6, w / 2);
        if (x < mx || x > w - mx || y < 12 || y > h - 12) {
          // Its usual spot is off screen. A country that fills much of the screen is named where it can be seen instead.
          if (size < Math.min(w, h) * 0.5) continue;
          const my = clamp(l.y, vy0 + 14 / k, vy1 - 14 / k);
          const span = widestSpan(l.ring, my, vx0 + 6 / k, vx1 - 6 / k);
          if (!span || (span[1] - span[0]) * k < tw + 12) continue;
          x = sx((span[0] + span[1]) / 2);
          y = sy(my);
        }
        // If the star or a pin is in the way, just below it or just above will do.
        const at = y;
        const shift = [0, 26, -26].find((d) => free(x - tw / 2 - 4, at + d - px / 2 - 3, x + tw / 2 + 4, at + d + px / 2 + 3));
        if (shift === undefined) continue;
        y += shift;
        taken.push([x - tw / 2, y - px / 2, x + tw / 2, y + px / 2]);
        ctx.globalAlpha = (0.5 + 0.5 * clamp((size - 30) / 14, 0, 1)) * (state ? 0.8 : 0.9);
        if (!state) ctx.letterSpacing = "1px";
        ctx.strokeText(text, x, y);
        ctx.fillStyle = state ? "#6b6657" : "#4a463a";
        ctx.fillText(text, x, y);
        if (!state) ctx.letterSpacing = "0px";
      }
    };
    const regions = opts.regions === undefined ? undefined : regionsLoaded.get(opts.regions);
    if (regions) lands(labelsOf(regions), true);
    // The middle level of detail has every small country; the lightest will do until it is here.
    const countries = loaded[1] ?? loaded[0];
    if (countries) lands(labelsOf(countries), false);

    if (features) {
      // Cities: a dot with the name beside it, the largest first.
      for (const c of features.cities) {
        const a = shown(k, CITY_FROM[c.rank] ?? 20_000);
        if (a <= 0 || c.x < vx0 || c.x > vx1 || c.y < vy0 || c.y > vy1) continue;
        const x = sx(c.x);
        const y = sy(c.y);
        const big = c.rank <= 1;
        const px = big ? 12.5 : 11.5;
        ctx.font = `${big ? 700 : 600} ${px}px Sora, system-ui, sans-serif`;
        const tw = widthOf(c.name);
        // To the right of the dot, or else to the left of it.
        const side = [1, -1].find((s) => free(s > 0 ? x - 4 : x - 9 - tw, y - px / 2 - 2, s > 0 ? x + 9 + tw : x + 4, y + px / 2 + 2));
        if (side === undefined) continue;
        taken.push(side > 0 ? [x - 4, y - px / 2, x + 8 + tw, y + px / 2] : [x - 8 - tw, y - px / 2, x + 4, y + px / 2]);
        ctx.globalAlpha = a;
        ctx.fillStyle = "#23221f";
        ctx.beginPath();
        ctx.arc(x, y, big ? 3.2 : 2.6, 0, Math.PI * 2);
        ctx.fill();
        if (c.capital) {
          // A capital's dot has a light middle.
          ctx.fillStyle = LAND;
          ctx.beginPath();
          ctx.arc(x, y, 1.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#23221f";
        }
        ctx.textAlign = side > 0 ? "left" : "right";
        ctx.strokeText(c.name, x + side * 7, y + 0.5);
        ctx.fillText(c.name, x + side * 7, y + 0.5);
      }
      ctx.textAlign = "center";
      // Rivers: the name along the stretch nearest the middle of the screen.
      ctx.font = "italic 600 11px Sora, system-ui, sans-serif";
      for (const river of features.rivers) {
        const a = shown(k, (RIVER_FROM[river.rank] ?? 14_000) * 1.8);
        if (a <= 0 || !river.name || river.box[2] < vx0 || river.box[0] > vx1 || river.box[3] < vy0 || river.box[1] > vy1) continue;
        let at: River["anchors"][number] | null = null;
        let near = Number.POSITIVE_INFINITY;
        for (const anchor of river.anchors) {
          const d = Math.hypot(anchor.x - cx, anchor.y - cy);
          if (d < near && anchor.x > vx0 && anchor.x < vx1 && anchor.y > vy0 && anchor.y < vy1) {
            near = d;
            at = anchor;
          }
        }
        if (!at) continue;
        const x = sx(at.x);
        const y = sy(at.y);
        const tw = widthOf(river.name);
        // The box around the turned name.
        const bw = (Math.abs(Math.cos(at.angle)) * tw + Math.abs(Math.sin(at.angle)) * 12) / 2 + 2;
        const bh = (Math.abs(Math.sin(at.angle)) * tw + Math.abs(Math.cos(at.angle)) * 12) / 2 + 2;
        if (!free(x - bw, y - bh, x + bw, y + bh)) continue;
        taken.push([x - bw, y - bh, x + bw, y + bh]);
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(at.angle);
        ctx.strokeText(river.name, 0, -7);
        ctx.fillStyle = "#3d6c92";
        ctx.fillText(river.name, 0, -7);
        ctx.restore();
      }
      // Lakes: the name on the water, once the lake is wide enough to hold it.
      ctx.fillStyle = "#9cc0db";
      for (const lake of features.lakes) {
        const b = lake.box;
        if (!lake.name || b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1) continue;
        const tw = widthOf(lake.name);
        if ((b[2] - b[0]) * k < tw + 14 || (b[3] - b[1]) * k < 18) continue;
        const x = sx((b[0] + b[2]) / 2);
        const y = sy((b[1] + b[3]) / 2);
        if (!free(x - tw / 2 - 3, y - 8, x + tw / 2 + 3, y + 8)) continue;
        taken.push([x - tw / 2, y - 6, x + tw / 2, y + 6]);
        ctx.globalAlpha = 0.9;
        ctx.fillText(lake.name, x, y);
      }
    }
    ctx.restore();
  }

  function drawMarks(): void {
    if (answer) {
      // Lines first, so the pins sit on top of them.
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      for (const m of markers) {
        if (!m.to) continue;
        const [x0, y0] = toScreen(m.lat, m.lon);
        const [x1, y1] = toScreen(m.to.lat, m.to.lon);
        ctx.strokeStyle = m.bg;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (answer.countries.length === 0) {
        const [ax, ay] = toScreen(answer.lat, answer.lon);
        ctx.fillStyle = ANSWER;
        ctx.strokeStyle = "#111214";
        ctx.lineWidth = 3;
        ctx.beginPath();
        // A five-pointed star marks the spot.
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 15 : 6.5;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          ctx[i === 0 ? "moveTo" : "lineTo"](ax + Math.cos(a) * r, ay + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
      }
    }
    if (markers.length > 0) {
      ctx.font = "700 12px Sora, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const m of markers) {
        const [x, y] = toScreen(m.lat, m.lon);
        ctx.fillStyle = m.bg;
        ctx.strokeStyle = "#111214";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = m.fg;
        ctx.fillText(m.label, x, y + 0.5);
      }
    }
    if (pin && !answer) {
      // A teardrop with its tip on the spot.
      const [x, y] = toScreen(pin.lat, pin.lon);
      ctx.fillStyle = ANSWER;
      ctx.strokeStyle = "#111214";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x - 4, y - 12, x - 13, y - 16, x - 13, y - 26);
      ctx.arc(x, y - 26, 13, Math.PI, 0);
      ctx.bezierCurveTo(x + 13, y - 16, x + 4, y - 12, x, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#111214";
      ctx.beginPath();
      ctx.arc(x, y - 26, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function resize(): void {
    const r = root.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    w = r.width;
    h = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (wanted) ({ cx, cy, k } = fit(wanted));
    settle();
    draw();
  }

  /** Stops a move that is under way. */
  function stop(): void {
    cancelAnimationFrame(tween);
    clearTimeout(pause);
  }

  const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

  /**
   * Zooms to `toK` while the map point (x, y) slides in a straight line across the screen to its middle.
   * The point is on screen all the way, which a plain move of the centre can't promise while zooming in.
   */
  function glide(x: number, y: number, toK: number, ms: number, then?: () => void): void {
    const fromK = k;
    const offX = (x - cx) * k;
    const offY = (y - cy) * k;
    const start = performance.now();
    const step = (): void => {
      const t = clamp((performance.now() - start) / ms, 0, 1);
      const e = ease(t);
      k = fromK * (toK / fromK) ** e;
      cx = x - (offX * (1 - e)) / k;
      cy = y - (offY * (1 - e)) / k;
      settle();
      draw();
      if (dead) return;
      if (t < 1) tween = requestAnimationFrame(step);
      else then?.();
    };
    tween = requestAnimationFrame(step);
  }

  /**
   * Flies to an answer in two parts, so nobody loses track of where in the world it is: first the map
   * centres on it from far enough out to see the lands around it and stays a moment, then it zooms in.
   */
  function flyTo(box: GeoBox): void {
    stop();
    wanted = box;
    const to = fit(box);
    // On a city's map, the whole city is far enough out to see where in it the answer is.
    const broad = Math.max(k, city === undefined ? Math.min(w, h * 1.4) / BROAD : fitK(cityBox));
    // Little or no zooming in to do (a big country, or the map is close in already): one move.
    if (to.k < broad * 1.5) return glide(to.cx, to.cy, to.k, 1500);
    // The zoom takes as long as it is deep: an even pace, slow enough to read the names as they come up.
    const zoom = clamp(Math.log2(to.k / broad) * 750, 1400, 3600);
    glide(to.cx, to.cy, broad, 1500, () => {
      pause = setTimeout(() => glide(to.cx, to.cy, to.k, zoom), 500);
    });
  }

  function moveTo(box: GeoBox, ms: number): void {
    stop();
    wanted = box;
    const to = fit(box);
    if (ms <= 0) {
      ({ cx, cy, k } = to);
      settle();
      schedule();
      return;
    }
    const from = { cx, cy, k };
    const start = performance.now();
    const step = (): void => {
      const t = clamp((performance.now() - start) / ms, 0, 1);
      // Ease in and out; the zoom moves evenly in "times closer", which is how a zoom feels even.
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      cx = from.cx + (to.cx - from.cx) * e;
      cy = from.cy + (to.cy - from.cy) * e;
      k = from.k * (to.k / from.k) ** e;
      draw();
      if (t < 1 && !dead) tween = requestAnimationFrame(step);
    };
    tween = requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------ fingers and mice */

  const cleanup: (() => void)[] = [];
  /** Zooms by a factor, keeping the map point under (sx, sy) where it is. */
  function zoomAt(factor: number, sx: number, sy: number): void {
    const before = (sx - w / 2) / k;
    const beforeY = (sy - h / 2) / k;
    stop();
    const next = clamp(k * factor, minK(), maxK);
    cx += before - (sx - w / 2) / next;
    cy += beforeY - (sy - h / 2) / next;
    k = next;
    wanted = null;
    settle();
    schedule();
  }

  if (opts.interactive) {
    canvas.style.touchAction = "none";
    canvas.setAttribute("aria-label", "World map. Tap to drop your pin; drag to move; pinch or use the buttons to zoom.");
    const down = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let startedAt = 0;
    let pinched = false;
    const local = (e: PointerEvent): { x: number; y: number } => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent): void => {
      stop();
      canvas.setPointerCapture(e.pointerId);
      if (down.size === 0) {
        moved = 0;
        startedAt = performance.now();
        pinched = false;
      }
      down.set(e.pointerId, local(e));
      if (down.size > 1) pinched = true;
    };
    const onMove = (e: PointerEvent): void => {
      const was = down.get(e.pointerId);
      if (!was) return;
      const now = local(e);
      if (down.size === 1) {
        moved += Math.abs(now.x - was.x) + Math.abs(now.y - was.y);
        // A finger never lands perfectly still: only a real drag moves the map.
        if (moved > 8) {
          cx -= (now.x - was.x) / k;
          cy -= (now.y - was.y) / k;
          wanted = null;
          settle();
          schedule();
        }
      } else if (down.size === 2) {
        const other = [...down.entries()].find(([id]) => id !== e.pointerId)![1];
        const before = Math.hypot(was.x - other.x, was.y - other.y);
        const after = Math.hypot(now.x - other.x, now.y - other.y);
        const midX = (now.x + other.x) / 2;
        const midY = (now.y + other.y) / 2;
        cx -= (now.x - was.x) / 2 / k;
        cy -= (now.y - was.y) / 2 / k;
        if (before > 0) zoomAt(after / before, midX, midY);
      }
      down.set(e.pointerId, now);
    };
    const onUp = (e: PointerEvent): void => {
      const was = down.get(e.pointerId);
      down.delete(e.pointerId);
      if (!was || down.size > 0 || pinched || locked) return;
      if (e.type === "pointerup" && moved <= 8 && performance.now() - startedAt < 700) {
        pin = toGeo(was.x, was.y);
        pin.lat = clamp(pin.lat, MAP_SOUTH, MAP_NORTH);
        pin.lon = clamp(pin.lon, -180, 180);
        opts.onPin?.(pin);
        // At once, not on the next frame: the pin should be there the moment the finger lifts.
        draw();
      }
    };
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const p = local(e as unknown as PointerEvent);
      zoomAt(Math.exp(-e.deltaY * 0.0022), p.x, p.y);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const button = (label: string, text: string, factor: number): HTMLButtonElement => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wm-zoom";
      b.setAttribute("aria-label", label);
      b.textContent = text;
      b.addEventListener("click", () => zoomAt(factor, w / 2, h / 2));
      return b;
    };
    const zoom = document.createElement("div");
    zoom.className = "wm-zooms";
    zoom.append(button("Zoom in", "+", 2), button("Zoom out", "−", 0.5));
    root.append(zoom);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  cleanup.push(() => observer.disconnect());
  resize();
  if (city === undefined) void loadLevel(0).then(schedule, () => undefined);

  /** On a city's map: flies to the answer's street (all of it) and the nearer pins. */
  function showStreet(a: { lat: number; lon: number; countries: readonly string[] }, list: readonly MapMarker[]): void {
    const streets = streetMapOf(city!);
    if (!streets) {
      void loadStreetMap(city!).then(() => (dead || answer !== a ? undefined : showStreet(a, list)), () => undefined);
      return;
    }
    const box: GeoBox = streetBox(streets, a.countries) ?? { west: a.lon - 0.004, east: a.lon + 0.004, south: a.lat - 0.0025, north: a.lat + 0.0025 };
    const near = [...list].sort((p, q) => distanceKm(p, a) - distanceKm(q, a)).slice(0, Math.ceil(list.length / 2));
    for (const m of near) {
      box.west = Math.min(box.west, m.lon);
      box.east = Math.max(box.east, m.lon);
      box.south = Math.min(box.south, m.lat);
      box.north = Math.max(box.north, m.lat);
    }
    // Room around it, and never closer than a few blocks: close enough for the side streets' names, with some of them in view.
    const padX = Math.max(0.006, (box.east - box.west) * 0.12);
    const padY = Math.max(0.004, (box.north - box.south) * 0.12);
    const dest: GeoBox = { west: box.west - padX, east: box.east + padX, south: box.south - padY, north: box.north + padY };
    const key = JSON.stringify(dest);
    if (key === flown) return schedule();
    flown = key;
    flyTo(dest);
  }

  return {
    setView: (box, ms = 0) => moveTo(box, ms),
    setPin(at) {
      pin = at;
      schedule();
    },
    setLocked(value) {
      locked = value;
    },
    showAnswer(a, list) {
      answer = a;
      markers = list;
      if (city !== undefined) return showStreet(a, list);
      if (!features) void loadFeatures().then(schedule, () => undefined);
      // A country's place on the map comes from its outline: wait for the outlines if this is the first thing asked of the map.
      if (!loaded[0] && a.countries.length > 0) {
        void loadLevel(0).then(() => (dead || answer !== a ? undefined : this.showAnswer(a, list)), () => undefined);
        return;
      }
      // Show the answer and the nearer half of the pins; a pin on the far side of the world would shrink everything to dots.
      // Every country that counts is in view (their largest pieces), or else the spot.
      const lands = [...(loaded[1] ?? loaded[0] ?? []), ...((opts.regions !== undefined && regionsLoaded.get(opts.regions)) || [])].filter((c) => a.countries.includes(c.name));
      const box: GeoBox = { west: a.lon - 1.2, east: a.lon + 1.2, south: a.lat - 0.8, north: a.lat + 0.8 };
      if (lands.length > 0) {
        box.west = Math.min(...lands.map((c) => c.main.west));
        box.east = Math.max(...lands.map((c) => c.main.east));
        box.south = Math.min(...lands.map((c) => c.main.south));
        box.north = Math.max(...lands.map((c) => c.main.north));
      }
      const near = [...list].sort((p, q) => distanceKm(p, a) - distanceKm(q, a)).slice(0, Math.ceil(list.length / 2));
      for (const m of near) {
        if (distanceKm(m, a) > 3500 || Math.abs(m.lon - a.lon) > 90) continue;
        box.west = Math.min(box.west, m.lon);
        box.east = Math.max(box.east, m.lon);
        box.south = Math.min(box.south, m.lat);
        box.north = Math.max(box.north, m.lat);
      }
      const padX = Math.max(0.6, (box.east - box.west) * 0.18);
      const padY = Math.max(0.4, (box.north - box.south) * 0.18);
      const dest: GeoBox = { west: Math.max(-180, box.west - padX), east: Math.min(180, box.east + padX), south: Math.max(MAP_SOUTH, box.south - padY), north: Math.min(MAP_NORTH, box.north + padY) };
      // Told the same answer again (someone's name changed, say): the pins are redrawn where the map already is.
      const key = JSON.stringify(dest);
      if (key === flown) return schedule();
      flown = key;
      flyTo(dest);
    },
    showPins(list, ms = 900) {
      markers = list;
      if (list.length === 0) return schedule();
      const box: GeoBox = { west: Math.min(...list.map((m) => m.lon)), east: Math.max(...list.map((m) => m.lon)), south: Math.min(...list.map((m) => m.lat)), north: Math.max(...list.map((m) => m.lat)) };
      // Room around the pins, and never closer than a small country's width (on a city's map, a few blocks').
      const padX = Math.max(city === undefined ? 4 : 0.008, (box.east - box.west) * 0.25);
      const padY = Math.max(city === undefined ? 3 : 0.005, (box.north - box.south) * 0.25);
      moveTo({ west: Math.max(-180, box.west - padX), east: Math.min(180, box.east + padX), south: Math.max(MAP_SOUTH, box.south - padY), north: Math.min(MAP_NORTH, box.north + padY) }, ms);
    },
    clearAnswer() {
      flown = "";
      answer = null;
      markers = [];
      schedule();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      stop();
      for (const fn of cleanup) fn();
      root.remove();
    },
  };
}

/** Starts fetching the outlines for the whole-world view (or a city's streets), so the map is there the moment it opens, and what the answer adds to it. */
export function preloadWorldMap(city?: string): void {
  if (city !== undefined) {
    void loadStreetMap(city).catch(() => undefined);
    return;
  }
  void loadLevel(0).catch(() => undefined);
  void loadFeatures().catch(() => undefined);
}
