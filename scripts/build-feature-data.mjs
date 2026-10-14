// Builds the rivers, lakes and cities Pinpoint draws on the map once a round's answer is out.
//
//   node scripts/build-feature-data.mjs path/to/folder
//
// The folder holds three of Natural Earth's 1:50m files (public domain), as GeoJSON, version 5.1.2:
//   https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/ne_50m_rivers_lake_centerlines.geojson
//   https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/ne_50m_lakes.geojson
//   https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/ne_50m_populated_places_simple.geojson
// They are not kept in the repository. This writes apps/client/public/map/features.json:
//   rivers  [name, rank, lines]     lines as flat lon, lat, …; rank 1 (the Amazon) to 6 (shown only close in)
//   lakes   [name, rank, polygons]  each polygon an outer ring then its holes; rank 0 (the largest) upwards
//   cities  [name, lat, lon, rank, capital]  rank 0 (the largest) upwards; capital is 1 for a country's capital
// Positions are to two decimal places, about a kilometre, like the region outlines.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = process.argv[2];
if (!source) throw new Error("Give the folder holding the three Natural Earth GeoJSON files");
const read = (name) => JSON.parse(readFileSync(join(source, `${name}.geojson`), "utf8")).features;

const round = (n) => Math.round(n * 100) / 100;
/** A line as flat lon, lat, … with repeated points dropped. */
function line(coords) {
  const out = [];
  for (const [lon, lat] of coords) {
    const x = round(lon);
    const y = round(lat);
    if (out.length >= 2 && out[out.length - 2] === x && out[out.length - 1] === y) continue;
    out.push(x, y);
  }
  return out;
}
/** A ring: a line without its closing point (rings are closed when drawn). */
function ring(coords) {
  const out = line(coords);
  if (out.length >= 4 && out[0] === out[out.length - 2] && out[1] === out[out.length - 1]) out.length -= 2;
  return out;
}

// A river comes in several stretches (and the lakes it runs through): one entry per name, at its most prominent rank.
const rivers = new Map();
let unnamed = 0;
for (const f of read("ne_50m_rivers_lake_centerlines")) {
  if (!f.geometry) continue;
  const name = f.properties.name_en || f.properties.name || "";
  const key = name || `#${unnamed++}`;
  const lines = (f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates).map(line).filter((l) => l.length >= 4);
  const entry = rivers.get(key) ?? [name, f.properties.scalerank, []];
  entry[1] = Math.min(entry[1], f.properties.scalerank);
  entry[2].push(...lines);
  rivers.set(key, entry);
}

const lakes = [];
for (const f of read("ne_50m_lakes")) {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  // A ring needs three points to enclose anything; rounding can leave a speck with fewer.
  const polygons = polys.map((p) => p.map(ring).filter((r) => r.length >= 6)).filter((p) => p.length > 0);
  if (polygons.length > 0) lakes.push([f.properties.name_en || f.properties.name || "", f.properties.scalerank, polygons]);
}

const cities = [];
for (const f of read("ne_50m_populated_places_simple")) {
  const p = f.properties;
  // Research stations and ruins are not cities.
  if (p.featurecla === "Scientific station" || p.featurecla === "Historic place") continue;
  cities.push([p.name.replace(/\s+/g, " "), round(p.latitude), round(p.longitude), p.scalerank, p.featurecla === "Admin-0 capital" ? 1 : 0]);
}

const byRank = (a, b) => a[1] - b[1] || a[0].localeCompare(b[0]);
const out = {
  rivers: [...rivers.values()].sort(byRank),
  lakes: lakes.sort(byRank),
  cities: cities.sort((a, b) => a[3] - b[3] || b[4] - a[4] || a[0].localeCompare(b[0])),
};
const text = JSON.stringify(out);
writeFileSync(join(root, "apps/client/public/map/features.json"), text);
console.log(`features.json: ${out.rivers.length} rivers, ${out.lakes.length} lakes, ${out.cities.length} cities, ${(text.length / 1024).toFixed(0)} KB`);
