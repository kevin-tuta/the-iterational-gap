import type { CountryShape, MapLevel, ZoomCity } from "@dtg/protocol";
import type { MapQuestion } from "../../shared/types.js";
import { STREETS } from "./streets-atlas.js";

/**
 * The streets a city's game asks for (built by scripts/build-street-data.mjs from OpenStreetMap). Each is
 * every stretch with that name: a pin is measured to the nearest of them. A street is filed under its city
 * ("wpg:Portage Avenue"), and its stretches are kept as a shape whose rings are open lines, so the distance
 * to it is found the way the distance to a border is.
 */

/** A street: its name, how hard it is, its lines, and the middle of its stretch inside the city (where the map centres on it, and a bot aims). */
type Row = [name: string, level: MapLevel, lines: number[][], lon: number, lat: number];

let rows: Record<string, Row[]> | null = null;
const shapes = new Map<string, CountryShape>();

/** A line from whole hundred-thousandths of a degree, each point after the first a step from the one before, to lon, lat, … */
function decode(line: readonly number[]): number[] {
  const out = new Array<number>(line.length);
  let x = 0;
  let y = 0;
  for (let i = 0; i < line.length; i += 2) {
    x += line[i]!;
    y += line[i + 1]!;
    out[i] = x / 1e5;
    out[i + 1] = y / 1e5;
  }
  return out;
}

function rowsOf(id: string): Row[] {
  rows ??= JSON.parse(STREETS) as Record<string, Row[]>;
  return rows[id] ?? [];
}

/** A street's stretches, by its name in the street data ("wpg:Portage Avenue"). Undefined for anything else. */
export function streetShapeOf(name: string): CountryShape | undefined {
  const known = shapes.get(name);
  if (known) return known;
  const at = name.indexOf(":");
  const row = at < 0 ? undefined : rowsOf(name.slice(0, at)).find((r) => r[0] === name.slice(at + 1));
  if (!row) return undefined;
  const shape: CountryShape = { name, polygons: row[2].map((line) => [decode(line)]) };
  shapes.set(name, shape);
  return shape;
}

/** Every street a city's game can ask for. */
export function streetQuestionsOf(city: ZoomCity): MapQuestion[] {
  return rowsOf(city.id).map(([name, level, , lon, lat]) => {
    const atlas = `${city.id}:${name}`;
    return {
      kind: "street" as const,
      title: name,
      detail: null,
      answer: name,
      countries: [atlas],
      image: null,
      level,
      lat: lat / 1e5,
      lon: lon / 1e5,
      continents: [],
      weight: 1,
      local: `A street in ${city.name}`,
    };
  });
}
