// Builds the street maps Pinpoint uses for its city games (Streets of Winnipeg, Streets of Brandon).
//
//   node scripts/build-street-data.mjs path/to/folder
//
// The streets, rivers, railways and city limits are OpenStreetMap's (© OpenStreetMap contributors, under the
// Open Database Licence: https://www.openstreetmap.org/copyright). They come from the Overpass API as JSON
// ("out tags geom"), saved in one folder as files whose names start with the city's file prefix below
// (brandon-streets.json, brandon-other.json, winnipeg-sw.json, …). For each city they hold:
//   rel(<relation>);out geom;                                                       the city limits
//   way(<box>)[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|…_link)$"];out tags geom;
//   way(<box>)[waterway~"^(river|canal)$"];out tags geom;
//   way(<box>)[railway=rail][!service];out tags geom;
// (A big city's streets can be fetched in several boxes: ways that come twice are kept once.)
// Those files are not kept in the repository. This writes:
//   apps/client/public/map/streets-<id>.json   every street, river and railway, and the city limits, for the client to draw
//   packages/core/src/lib/geo/streets-atlas.ts the streets that are asked for, for the room to deal and score against
// Positions are whole hundred-thousandths of a degree (about a metre), each after the first as a step from the one before.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = process.argv[2];
if (!source) throw new Error("Give the folder of Overpass JSON files");

/**
 * The cities. `box` is what the map draws (west, south, east, north); streets are asked for only inside the
 * city limits. `easy` are the streets everyone in the city knows, whatever OpenStreetMap ranks them; past those,
 * the main roads are easy, the other through roads and the long streets medium, and the rest hard.
 * `rivers` gives a river's width in metres, so it draws about as wide as it is (others are 20 m).
 */
const CITIES = {
  wpg: {
    file: "winnipeg",
    relation: 1790696,
    box: [-97.4, 49.68, -96.9, 50.02],
    easy: [
      "Portage Avenue", "Main Street", "Pembina Highway", "Kenaston Boulevard", "McPhillips Street", "Henderson Highway", "Regent Avenue West", "Saint Mary's Road",
      "Lagimodière Boulevard", "Osborne Street", "Corydon Avenue", "Broadway", "Grant Avenue", "Notre Dame Avenue", "Ellice Avenue",
      "Sargent Avenue", "Salter Street", "Marion Street", "Nairn Avenue", "Logan Avenue", "Waverley Street", "Chief Peguis Trail", "Inkster Boulevard",
      "Saint Anne's Road", "Dakota Street", "Fermor Avenue", "Academy Road", "Wellington Crescent", "Provencher Boulevard", "Taché Avenue", "Graham Avenue",
      "Saint James Street", "Sterling Lyon Parkway", "Plessis Road", "Roblin Boulevard", "Keewatin Street", "Selkirk Avenue", "Higgins Avenue", "Disraeli Freeway",
      "Arlington Street", "Maryland Street", "Sherbrook Street", "Isabel Street", "Donald Street", "Smith Street", "Fort Street", "Garry Street", "Princess Street",
      "Archibald Street", "Panet Road", "Day Street", "Jefferson Avenue", "Leila Avenue", "Burrows Avenue", "Mountain Avenue", "Redwood Avenue", "Raleigh Street",
      "Gateway Road", "Moray Street", "Ness Avenue", "Sturgeon Road", "Wilkes Avenue", "McGillivray Boulevard", "Abinojii Mikanah",
      "Waterfront Drive", "Assiniboine Avenue", "Stafford Street", "University Crescent", "Victoria Avenue West", "Jubilee Avenue", "Kildonan Drive",
    ],
    rivers: { "Red River of the North": 160, "Red River": 160, "Assiniboine River": 60, "Seine River": 14, "La Salle River": 14, "Red River Floodway": 90, "Sturgeon Creek": 8, "Omand's Creek": 6, "Bunn's Creek": 6, "Truro Creek": 5 },
  },
  bdn: {
    file: "brandon",
    relation: 11090856,
    box: [-100.06, 49.77, -99.76, 49.94],
    easy: [
      "18th Street", "18th Street North", "Victoria Avenue", "Richmond Avenue", "1st Street", "Rosser Avenue", "Princess Avenue", "Pacific Avenue", "34th Street",
      "Park Avenue", "McTavish Avenue", "26th Street", "Van Horne Avenue", "Middleton Avenue", "Kirkcaldy Drive", "Lorne Avenue", "Louise Avenue", "10th Street",
      "13th Street", "Victoria Avenue East", "Richmond Avenue East", "Queens Avenue", "Patricia Avenue", "Maryland Avenue", "Brandon Eastern Access Route",
    ],
    rivers: { "Assiniboine River": 45 },
  },
};

/** OpenStreetMap's road types, by how the map draws them: 0 the highways, 1 main roads, 2 and 3 the lesser through roads, 4 the rest, 5 ramps. */
const CLASS = {
  motorway: 0, trunk: 0, primary: 1, secondary: 2, tertiary: 3, unclassified: 4, residential: 4, living_street: 4,
  motorway_link: 5, trunk_link: 5, primary_link: 5, secondary_link: 5, tertiary_link: 5,
};

/** Names that are numbers on a map, or a road's service lane, not street names anyone would be asked for. */
const NUMBERED = /^(provincial (trunk )?road|provincial trunk highway|highway|road|rd|pr|pth)\s*\d|^\d+\s*(highway|road)\b|frontage|\bTC$/i;

const KM_PER_DEG = 111.32;
const E5 = 1e5;

/** French and English for the same kind of street, where a bilingual sign gives both ("Rue Marion Street"). */
const BILINGUAL = /^(Rue|Avenue|Boulevard|Chemin|Promenade|Croissant|Place|Baie|Allée|Terrasse) (.+ (Street|Avenue|Boulevard|Road|Drive|Crescent|Place|Bay|Lane|Terrace))$/;

/**
 * A street's name as most people in the city would say it: "34 Street" as "34th Street" (as the signs and
 * the rest of the data have it), and the English half of a bilingual name ("Rue Marion Street" is Marion Street).
 */
function tidy(name) {
  const ordinal = (n) => (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd", "th", "th", "th", "th", "th", "th"][n % 10]);
  return name
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/^(\d+) (Street|Avenue)\b/, (_, n, kind) => `${n}${ordinal(Number(n))} ${kind}`)
    .replace(/\s+/g, " ")
    .trim()
    .replace(BILINGUAL, "$2");
}

/** Douglas–Peucker on [lon, lat] points, `tol` in km, measured on a local flat grid. */
function simplify(points, tol) {
  if (points.length <= 2) return points;
  const kx = Math.cos((points[0][1] * Math.PI) / 180) * KM_PER_DEG;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = points[a][0] * kx, ay = points[a][1] * KM_PER_DEG;
    const bx = points[b][0] * kx, by = points[b][1] * KM_PER_DEG;
    const dx = bx - ax, dy = by - ay;
    const len = dx * dx + dy * dy;
    let worst = -1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] * kx - ax, py = points[i][1] * KM_PER_DEG - ay;
      const t = len === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / len));
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > worst) [worst, at] = [d, i];
    }
    if (worst > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const lengthKm = (points) => {
  let km = 0;
  for (let i = 1; i < points.length; i++) {
    const kx = Math.cos((points[i][1] * Math.PI) / 180) * KM_PER_DEG;
    km += Math.hypot((points[i][0] - points[i - 1][0]) * kx, (points[i][1] - points[i - 1][1]) * KM_PER_DEG);
  }
  return km;
};

/** Joins lines that meet end to end into longer ones (so a street is a few long lines, not dozens of short ways). */
function merge(lines) {
  const key = (p) => `${p[0]},${p[1]}`;
  const out = lines.map((l) => [...l]);
  const alive = out.map(() => true);
  let joined = true;
  while (joined) {
    joined = false;
    const ends = new Map();
    out.forEach((l, i) => {
      if (!alive[i]) return;
      for (const p of [l[0], l[l.length - 1]]) {
        const k = key(p);
        if (!ends.has(k)) ends.set(k, []);
        ends.get(k).push(i);
      }
    });
    for (const [k, ids] of ends) {
      const live = ids.filter((i) => alive[i]);
      if (live.length !== 2 || live[0] === live[1]) continue;
      let [a, b] = live.map((i) => out[i]);
      // Turn both so a ends at the shared point and b starts there.
      if (key(a[0]) === k) a.reverse();
      if (key(b[b.length - 1]) === k) b.reverse();
      if (key(a[a.length - 1]) !== k || key(b[0]) !== k) continue;
      out[live[0]] = [...a, ...b.slice(1)];
      alive[live[1]] = false;
      joined = true;
    }
  }
  return out.filter((_, i) => alive[i]);
}

/** A line as whole hundred-thousandths of a degree: the first point, then each as a step from the one before. */
function encode(points) {
  const out = [];
  let px = 0, py = 0;
  for (const [lon, lat] of points) {
    const x = Math.round(lon * E5), y = Math.round(lat * E5);
    if (out.length > 0 && x === px && y === py) continue;
    out.push(x - px, y - py);
    px = x;
    py = y;
  }
  return out;
}

/** Joins the city limits' outer ways into closed rings. */
function rings(relation) {
  const parts = relation.members.filter((m) => m.type === "way" && m.role !== "inner" && m.geometry).map((m) => m.geometry.map((g) => [g.lon, g.lat]));
  const done = [];
  const key = (p) => `${p[0]},${p[1]}`;
  while (parts.length) {
    let ring = parts.shift();
    let grew = true;
    while (key(ring[0]) !== key(ring[ring.length - 1]) && grew) {
      grew = false;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const end = key(ring[ring.length - 1]);
        if (key(p[0]) === end) ring = [...ring, ...p.slice(1)];
        else if (key(p[p.length - 1]) === end) ring = [...ring, ...p.slice(0, -1).reverse()];
        else continue;
        parts.splice(i, 1);
        grew = true;
        break;
      }
    }
    done.push(ring);
  }
  return done;
}

function inRing(ring, lon, lat) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The point of a street's stretch inside the city nearest the middle of the box around that stretch: where the map centres on it. */
function middle(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const kx = Math.cos((my * Math.PI) / 180);
  let best = points[0];
  for (const p of points) if (((p[0] - mx) * kx) ** 2 + (p[1] - my) ** 2 < ((best[0] - mx) * kx) ** 2 + (best[1] - my) ** 2) best = p;
  return [Math.round(best[0] * E5), Math.round(best[1] * E5)];
}

const files = readdirSync(source);
const atlas = {};
for (const [id, city] of Object.entries(CITIES)) {
  const ways = new Map();
  let limits = null;
  const mine = files.filter((n) => n.startsWith(`${city.file}-`) && n.endsWith(".json"));
  if (mine.length === 0) throw new Error(`No files for ${id}: expected ${city.file}-*.json in ${source}`);
  for (const f of mine) {
    for (const e of JSON.parse(readFileSync(join(source, f), "utf8")).elements) {
      if (e.type === "relation" && e.id === city.relation) limits = rings(e);
      else if (e.type === "way" && e.geometry) ways.set(e.id, e);
    }
  }
  if (!limits) throw new Error(`No city limits for ${id}: fetch rel(${city.relation});out geom;`);
  const [west, south, east, north] = city.box;
  const inBox = (pts) => pts.some(([lon, lat]) => lon >= west && lon <= east && lat >= south && lat <= north);
  const inCity = (lon, lat) => limits.filter((r) => inRing(r, lon, lat)).length % 2 === 1;

  // Streets, by name and class.
  const streets = new Map();
  const rivers = new Map();
  const rail = [];
  for (const w of ways.values()) {
    const pts = w.geometry.map((g) => [g.lon, g.lat]);
    if (!inBox(pts)) continue;
    const t = w.tags ?? {};
    if (t.highway in CLASS) {
      const name = t.name ? tidy(t.name) : "";
      const k = `${CLASS[t.highway]}|${name}`;
      if (!streets.has(k)) streets.set(k, { name, cls: CLASS[t.highway], lines: [] });
      streets.get(k).lines.push(pts);
    } else if (t.waterway) {
      const name = t.name ?? "";
      if (!rivers.has(name)) rivers.set(name, []);
      rivers.get(name).push(pts);
    } else if (t.railway === "rail") {
      rail.push(pts);
    }
  }

  // What the client draws: every street (simplified to about 2.5 m), river and railway.
  const drawn = [...streets.values()]
    .sort((a, b) => a.cls - b.cls || a.name.localeCompare(b.name))
    .map((s) => [s.name, s.cls, merge(s.lines).map((l) => encode(simplify(l, 0.0025)))]);
  const water = [...rivers.entries()].map(([name, lines]) => [name, city.rivers[name] ?? 20, merge(lines).map((l) => encode(simplify(l, 0.004)))]);
  const client = {
    box: city.box,
    limits: limits.map((r) => encode(simplify(r, 0.005))),
    streets: drawn,
    rivers: water,
    rail: merge(rail).map((l) => encode(simplify(l, 0.004))),
  };
  const text = JSON.stringify(client);
  writeFileSync(join(root, `apps/client/public/map/streets-${id}.json`), text);

  // What the room asks for: named streets (not numbered highways) with at least 400 m inside the city limits.
  const byName = new Map();
  for (const s of streets.values()) {
    if (!s.name || s.cls === 5 || NUMBERED.test(s.name)) continue;
    const e = byName.get(s.name) ?? { name: s.name, cls: s.cls, lines: [], inside: 0, points: [] };
    e.cls = Math.min(e.cls, s.cls);
    for (const l of s.lines) {
      e.lines.push(l);
      for (let i = 1; i < l.length; i++) {
        const mid = [(l[i][0] + l[i - 1][0]) / 2, (l[i][1] + l[i - 1][1]) / 2];
        if (!inCity(mid[0], mid[1])) continue;
        e.inside += lengthKm([l[i - 1], l[i]]);
        e.points.push(l[i - 1], l[i]);
      }
    }
    byName.set(s.name, e);
  }
  const easy = new Set(city.easy);
  const asked = [...byName.values()]
    .filter((e) => e.inside >= 0.4 || easy.has(e.name))
    .map((e) => {
      const level = easy.has(e.name) || (e.cls <= 1 && e.inside >= 2) ? 1 : e.cls <= 3 || e.inside >= 1.5 ? 2 : 3;
      return [e.name, level, merge(e.lines).map((l) => encode(simplify(l, 0.005))), ...middle(e.points)];
    })
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  const missing = city.easy.filter((n) => !byName.has(n));
  if (missing.length) console.warn(`${id}: easy streets not in the data: ${missing.join(", ")}`);
  atlas[id] = asked;
  const count = (lv) => asked.filter((a) => a[1] === lv).length;
  console.log(`streets-${id}.json: ${drawn.length} streets drawn, ${(text.length / 1024).toFixed(0)} KB; asked for: ${count(1)} easy, ${count(2)} medium, ${count(3)} hard`);
}

const all = JSON.stringify(atlas);
const out = [
  "// Generated by scripts/build-street-data.mjs from OpenStreetMap (© OpenStreetMap contributors, ODbL). Do not edit.",
  "// The streets each city game asks for, by the city's id: [name, level, lines, lon, lat], each line as whole hundred-thousandths",
  "// of a degree (lon, lat), every point after the first a step from the one before, then the middle of its stretch inside the city. Kept as text so nothing is parsed until a game needs it.",
  `export const STREETS: string = ${JSON.stringify(all)};`,
  "",
].join("\n");
writeFileSync(join(root, "packages/core/src/lib/geo/streets-atlas.ts"), out);
console.log(`streets-atlas.ts: ${(out.length / 1024).toFixed(0)} KB`);
