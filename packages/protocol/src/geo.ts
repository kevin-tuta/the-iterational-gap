/**
 * Geography shared by the room (which scores a pin) and the client (which draws the map): reading the
 * country outlines, distances on the globe, and the map's projection. Positions are [longitude, latitude]
 * in degrees inside shapes, and `{ lat, lon }` everywhere else.
 */

export interface LatLon {
  lat: number;
  lon: number;
}

/** A box on the map, in degrees. */
export interface GeoBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/**
 * A closed outline as a flat list: lon, lat, lon, lat, … A ring that crosses the date line carries on past
 * 180° (to 190°, say) rather than jumping to the other side of the map, so its edges never span the world.
 */
export type GeoRing = number[];
/** An outer ring followed by any holes in it. */
export type GeoPolygon = GeoRing[];

export interface CountryShape {
  /** The name the outline data uses, e.g. "Dem. Rep. Congo". */
  name: string;
  polygons: GeoPolygon[];
}

/** The parts of a TopoJSON topology this reads (the format the outline files come in). */
export interface Topology {
  arcs: number[][][];
  transform?: { scale: [number, number]; translate: [number, number] };
  objects: Record<string, { geometries: { type: string; arcs?: unknown; properties?: { name?: string } }[] }>;
}

/** Every country in an outline file, as plain rings of longitude and latitude. */
export function decodeCountries(topo: Topology): CountryShape[] {
  const [sx, sy] = topo.transform?.scale ?? [1, 1];
  const [tx, ty] = topo.transform?.translate ?? [0, 0];
  // Arcs are stored as steps from the point before; undo that once.
  const arcs = topo.arcs.map((arc) => {
    const out = new Array<number>(arc.length * 2);
    let x = 0;
    let y = 0;
    for (let i = 0; i < arc.length; i++) {
      x += arc[i]![0]!;
      y += arc[i]![1]!;
      out[i * 2] = x * sx + tx;
      out[i * 2 + 1] = y * sy + ty;
    }
    return out;
  });
  // A ring is a chain of arcs; a negative index means that arc backwards. Each arc's first point repeats the last of the one before.
  const ring = (ids: number[]): GeoRing => {
    const out: number[] = [];
    for (const id of ids) {
      const arc = arcs[id < 0 ? ~id : id]!;
      const n = arc.length / 2;
      for (let k = out.length === 0 ? 0 : 1; k < n; k++) {
        const i = id < 0 ? n - 1 - k : k;
        out.push(arc[i * 2]!, arc[i * 2 + 1]!);
      }
    }
    // Across the date line the data jumps from 180° to −180°: carry on round instead.
    let turn = 0;
    for (let i = 2; i < out.length; i += 2) {
      const step = out[i]! + turn - out[i - 2]!;
      if (step > 180) turn -= 360;
      else if (step < -180) turn += 360;
      out[i] = out[i]! + turn;
    }
    return out;
  };
  const shapes: CountryShape[] = [];
  for (const g of topo.objects["countries"]?.geometries ?? []) {
    const name = g.properties?.name;
    if (!name) continue;
    const polygons = g.type === "Polygon" ? [g.arcs as number[][]] : g.type === "MultiPolygon" ? (g.arcs as number[][][]) : [];
    shapes.push({ name, polygons: polygons.map((p) => p.map(ring)) });
  }
  return shapes;
}

const RAD = Math.PI / 180;
const EARTH_KM = 6371;

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function inRing(ring: GeoRing, lon: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i]!;
    const yi = ring[i + 1]!;
    const xj = ring[j]!;
    const yj = ring[j + 1]!;
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether a point is inside a country (in one of its polygons and not in a hole). */
export function insideCountry(shape: CountryShape, p: LatLon): boolean {
  // A ring may run past 180°, so the point is tried a turn either way as well.
  return [0, 360, -360].some((turn) => {
    const lon = p.lon + turn;
    return shape.polygons.some((poly) => inRing(poly[0]!, lon, p.lat) && !poly.slice(1).some((hole) => inRing(hole, lon, p.lat)));
  });
}

/** The nearest point of a country's outline to `p`, and how far it is. */
export function nearestOnCountry(shape: CountryShape, p: LatLon): { km: number; at: LatLon } {
  // Around `p` the globe is flat enough to find the closest stretch of border on a local grid; the distance itself is then measured on the globe.
  const kx = Math.cos(p.lat * RAD);
  const wrap = (lon: number): number => {
    const d = lon - p.lon;
    return (d > 180 ? d - 360 : d < -180 ? d + 360 : d) * kx;
  };
  let best = Number.POSITIVE_INFINITY;
  let bx = 0;
  let by = 0;
  for (const poly of shape.polygons) {
    for (const ring of poly) {
      let ax = wrap(ring[0]!);
      let ay = ring[1]! - p.lat;
      for (let i = 2; i < ring.length; i += 2) {
        const cx = wrap(ring[i]!);
        const cy = ring[i + 1]! - p.lat;
        const dx = cx - ax;
        const dy = cy - ay;
        const len = dx * dx + dy * dy;
        const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
        const qx = ax + t * dx;
        const qy = ay + t * dy;
        const d = qx * qx + qy * qy;
        if (d < best) {
          best = d;
          bx = qx;
          by = qy;
        }
        ax = cx;
        ay = cy;
      }
    }
  }
  let lon = p.lon + (kx === 0 ? 0 : bx / kx);
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  const at = { lat: p.lat + by, lon };
  return { km: distanceKm(p, at), at };
}

/** The box around a country's largest piece (so France is France, not France and French Guiana). */
export function mainBox(shape: CountryShape): GeoBox {
  let best: GeoBox = { west: -180, south: -60, east: 180, north: 80 };
  let bestArea = -1;
  for (const poly of shape.polygons) {
    const ring = poly[0]!;
    const box: GeoBox = { west: 180, south: 90, east: -180, north: -90 };
    for (let i = 0; i < ring.length; i += 2) {
      box.west = Math.min(box.west, ring[i]!);
      box.east = Math.max(box.east, ring[i]!);
      box.south = Math.min(box.south, ring[i + 1]!);
      box.north = Math.max(box.north, ring[i + 1]!);
    }
    const area = (box.east - box.west) * (box.north - box.south);
    if (area > bestArea) {
      bestArea = area;
      best = box;
    }
  }
  // The map stops at the date line.
  return { ...best, west: Math.max(-180, best.west), east: Math.min(180, best.east) };
}

/* ------------------------------------------------------------------ the map's projection */

/** The map is Web Mercator, from 60° south (no Antarctica) to 84° north. */
export const MAP_SOUTH = -60;
export const MAP_NORTH = 84;

/** Longitude and latitude to map units: x from 0 (180° west) to 1 (180° east); y from 0 at the top, growing southwards. */
export function project(lon: number, lat: number): [number, number] {
  const phi = Math.max(-85, Math.min(85, lat)) * RAD;
  return [(lon + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / Math.PI) / 2];
}

export function unproject(x: number, y: number): LatLon {
  return { lon: x * 360 - 180, lat: (2 * Math.atan(Math.exp((1 - 2 * y) * Math.PI)) - Math.PI / 2) / RAD };
}
