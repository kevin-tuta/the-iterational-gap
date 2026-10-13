import { type MapContinent, type MapKind, mainBox } from "@dtg/protocol";
import type { Rng } from "../../shared/rng.js";
import type { MapQuestion } from "../../shared/types.js";
import { COUNTRIES, countryOf, shapeOf } from "./countries.js";
import { BUILDINGS, CITIES, EVENTS, PEOPLE, type Spot } from "./places.js";

const display = (atlas: string): string => countryOf(atlas)?.name ?? atlas;
const continentsOf = (atlas: string, override?: MapContinent): readonly MapContinent[] => (override ? [override] : (countryOf(atlas)?.continents.slice(0, 1) ?? []));

/** The middle of a country's largest piece: where the map centres on it. */
function centreOf(atlas: string): { lat: number; lon: number } {
  const shape = shapeOf(atlas);
  if (!shape) return { lat: 0, lon: 0 };
  const box = mainBox(shape);
  return { lat: (box.south + box.north) / 2, lon: (box.west + box.east) / 2 };
}

const spot = (kind: MapKind, s: Spot): MapQuestion => ({
  kind,
  title: s[0],
  detail: null,
  answer: s[0] === display(s[1]) ? s[0] : `${s[0]}, ${display(s[1])}`,
  country: null,
  lat: s[2],
  lon: s[3],
  continents: continentsOf(s[1], s[4]),
  weight: 1,
});

/** Every question of one kind. */
export function questionsOf(kind: MapKind): MapQuestion[] {
  if (kind === "city") return CITIES.map((s) => spot("city", s));
  if (kind === "building") return BUILDINGS.map((s) => spot("building", s));
  if (kind === "event") {
    return EVENTS.map((e) => ({ kind, title: e[0], detail: e[1], answer: display(e[2]), country: null, lat: e[3], lon: e[4], continents: continentsOf(e[2], e[5]), weight: 1 }));
  }
  if (kind === "person") {
    return PEOPLE.map((p) => ({ kind, title: p[0], detail: p[1], answer: display(p[2]), country: p[2], ...centreOf(p[2]), continents: countryOf(p[2])?.continents ?? [], weight: 1 }));
  }
  return COUNTRIES.filter((c) => !c.place).map((c) => ({ kind, title: c.name, detail: null, answer: c.name, country: c.atlas, ...centreOf(c.atlas), continents: c.continents, weight: c.minor ? 0.25 : 1 }));
}

/**
 * The places for a game: `count` of them, the kinds taken in turn (in a shuffled order) so a game has a mix,
 * each from the continents in play, none twice. Fewer come back only if the kinds and continents chosen
 * don't hold that many.
 */
export function dealQuestions(count: number, kinds: readonly MapKind[], continents: readonly MapContinent[], rng: Rng): MapQuestion[] {
  const pools = new Map(kinds.map((k) => [k, questionsOf(k).filter((q) => q.continents.some((c) => continents.includes(c)))]));
  const out: MapQuestion[] = [];
  let order: MapKind[] = [];
  while (out.length < count) {
    if (order.length === 0) {
      order = kinds.filter((k) => (pools.get(k)?.length ?? 0) > 0);
      if (order.length === 0) break;
      for (let i = order.length - 1; i > 0; i--) {
        const j = rng.int(i + 1);
        [order[i], order[j]] = [order[j]!, order[i]!];
      }
    }
    const pool = pools.get(order.pop()!)!;
    if (pool.length === 0) continue;
    let roll = rng.next() * pool.reduce((sum, q) => sum + q.weight, 0);
    let pick = 0;
    for (; pick < pool.length - 1; pick++) {
      roll -= pool[pick]!.weight;
      if (roll < 0) break;
    }
    out.push(pool.splice(pick, 1)[0]!);
  }
  return out;
}
