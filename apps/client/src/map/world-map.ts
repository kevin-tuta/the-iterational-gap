import { MAP_NORTH, MAP_SOUTH, decodeCountries, distanceKm, project, unproject, type CountryShape, type GeoBox, type LatLon, type Topology } from "@dtg/protocol";

/**
 * The world map: country outlines and nothing else (no names, no provinces), on a canvas that pans and
 * zooms. Plain DOM, like the drawing screen, so React never re-renders while a finger is on it.
 *
 * The outlines come in three levels of detail, loaded as they are needed: a light one for the whole
 * world, a middle one, and a detailed one that keeps coasts and borders sharp when zoomed right in.
 * Only what is on screen is drawn.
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
}

export interface WorldMap {
  /** Moves to a part of the map, over `ms` milliseconds (at once when 0). */
  setView(box: GeoBox, ms?: number): void;
  /** This device's pin (null takes it off). */
  setPin(at: LatLon | null): void;
  /** When locked, taps no longer move the pin (panning and zooming still work). */
  setLocked(locked: boolean): void;
  /** The answer and everyone's pins; the map then moves to show the answer and the nearer pins. */
  showAnswer(answer: { lat: number; lon: number; countries: readonly string[] }, markers: readonly MapMarker[], ms?: number): void;
  clearAnswer(): void;
  /** Pins to show without an answer (a team's own, while it votes on one); the map moves to fit them. */
  showPins(markers: readonly MapMarker[], ms?: number): void;
  destroy(): void;
}

const OCEAN = "#12202e";
const LAND = "#e9e4d6";
const BORDER = "#8d8a7c";
const ANSWER = "#ff7a45";
/** Map units from the top of the map to its bottom edge. */
const TOP = project(0, MAP_NORTH)[1];
const BOTTOM = project(0, MAP_SOUTH)[1];
/** The closest zoom: the whole world would be this many pixels across (about 100 km across a phone). */
const MAX_K = 160_000;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function mountWorldMap(host: HTMLElement, opts: WorldMapOptions): WorldMap {
  const root = document.createElement("div");
  root.className = "wm";
  const canvas = document.createElement("canvas");
  canvas.className = "wm-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "World map");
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
  let ready = false;
  let dead = false;

  const minK = (): number => Math.min(w, h / (BOTTOM - TOP));
  /** Keeps the map from being dragged off screen. */
  function settle(): void {
    k = clamp(k, minK(), MAX_K);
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
    const kk = clamp(Math.min(w / Math.max(1e-9, x1 - x0), h / Math.max(1e-9, y1 - y0)) * 0.92, minK(), MAX_K);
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
    ctx.restore();
    drawMarks();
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

  function moveTo(box: GeoBox, ms: number): void {
    cancelAnimationFrame(tween);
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
    const next = clamp(k * factor, minK(), MAX_K);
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
      cancelAnimationFrame(tween);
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
  void loadLevel(0).then(schedule, () => undefined);

  return {
    setView: (box, ms = 0) => moveTo(box, ms),
    setPin(at) {
      pin = at;
      schedule();
    },
    setLocked(value) {
      locked = value;
    },
    showAnswer(a, list, ms = 1800) {
      answer = a;
      markers = list;
      // A country's place on the map comes from its outline: wait for the outlines if this is the first thing asked of the map.
      if (!loaded[0] && a.countries.length > 0) {
        void loadLevel(0).then(() => (dead || answer !== a ? undefined : this.showAnswer(a, list, ms)), () => undefined);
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
      moveTo({ west: Math.max(-180, box.west - padX), east: Math.min(180, box.east + padX), south: Math.max(MAP_SOUTH, box.south - padY), north: Math.min(MAP_NORTH, box.north + padY) }, ms);
    },
    showPins(list, ms = 900) {
      markers = list;
      if (list.length === 0) return schedule();
      const box: GeoBox = { west: Math.min(...list.map((m) => m.lon)), east: Math.max(...list.map((m) => m.lon)), south: Math.min(...list.map((m) => m.lat)), north: Math.max(...list.map((m) => m.lat)) };
      // Room around the pins, and never closer than a small country's width.
      const padX = Math.max(4, (box.east - box.west) * 0.25);
      const padY = Math.max(3, (box.north - box.south) * 0.25);
      moveTo({ west: Math.max(-180, box.west - padX), east: Math.min(180, box.east + padX), south: Math.max(MAP_SOUTH, box.south - padY), north: Math.min(MAP_NORTH, box.north + padY) }, ms);
    },
    clearAnswer() {
      answer = null;
      markers = [];
      schedule();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(tween);
      for (const fn of cleanup) fn();
      root.remove();
    },
  };
}

/** Starts fetching the outlines for the whole-world view, so the map is there the moment it opens. */
export function preloadWorldMap(): void {
  void loadLevel(0).catch(() => undefined);
}
