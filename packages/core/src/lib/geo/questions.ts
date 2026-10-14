import { FLAG_CODES, FLAG_TWINS, MAP_KINDS, MAP_LEVELS, MAP_VIEWS, type GeoBox, ZOOM_CITIES, ZOOM_CONTINENTS, ZOOM_COUNTRIES, ZOOM_KINDS, flagPath, type MapZoom, type ZoomCountry, type MapContinent, type MapDeck, type MapDifficulty, type MapKind, mainBox } from "@dtg/protocol";
import type { Rng } from "../../shared/rng.js";
import type { MapQuestion } from "../../shared/types.js";
import { COUNTRIES, countryOf, shapeOf } from "./countries.js";
import { DECKS } from "./decks.js";
import { levelOf } from "./difficulty.js";
import { ANIMALS, CAPITALS, FOOD, NATURE, type Thing } from "./categories.js";
import { BUILDINGS, CITIES, EVENTS, PEOPLE, type Spot } from "./places.js";
import { regionsOf } from "./regions.js";
import { streetQuestionsOf } from "./streets.js";
import { ZOOM_PLACES } from "./zoom-places.js";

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
  countries: [],
  where: display(s[1]),
  atlas: s[1],
  image: null,
  level: levelOf(kind, s[0]),
  lat: s[2],
  lon: s[3],
  continents: continentsOf(s[1], s[4]),
  weight: 1,
});

/** Countries whose name takes "the" in a sentence. */
const ARTICLE = new Set(["Bahamas", "Central African Republic", "Democratic Republic of the Congo", "Dominican Republic", "Netherlands", "Philippines", "Republic of the Congo", "Solomon Islands", "United Arab Emirates", "United Kingdom", "United States"]);
const inSentence = (name: string): string => (name.startsWith("The ") ? `the ${name.slice(4)}` : ARTICLE.has(name) ? `the ${name}` : name);

/** "Peru", "Peru or Chile", "Fiji, Vanuatu or Tonga", and past three, "Fiji, Vanuatu, Tonga and 2 more". */
function namesOf(countries: readonly string[]): string {
  const names = countries.map(display);
  if (names.length <= 3) return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
}

/** A capital is asked for one of two ways: the city is named and the country is the answer, or the other way round. */
function capital(s: Spot): MapQuestion[] {
  const country = countryOf(s[1]);
  const shared = { kind: "capital" as const, image: null, level: country?.minor ? (3 as const) : levelOf("country", display(s[1])), continents: continentsOf(s[1], s[4]), weight: 1, group: `place:${s[0]}` };
  return [
    { ...shared, title: s[0], detail: "Pin the country it is the capital of", answer: display(s[1]), countries: [s[1]], ...centreOf(s[1]) },
    { ...shared, title: `The capital of ${inSentence(display(s[1]))}`, detail: "Pin the city", answer: `${s[0]}, ${display(s[1])}`, countries: [], where: display(s[1]), lat: s[2], lon: s[3] },
  ];
}

/** A dish or an animal: a pin in any of its countries is on it. */
const thing = (kind: MapKind, t: Thing): MapQuestion => ({
  kind,
  title: t[0],
  detail: t[1],
  answer: namesOf(t[2]),
  countries: t[2],
  image: null,
  level: levelOf(kind, t[0]),
  ...centreOf(t[2][0]!),
  continents: homeContinents(t[2]),
  weight: 1,
});

/**
 * The continents a dish or an animal of several countries is asked for on: those that hold at least half
 * of its countries. So the snow leopard, with one of its twelve countries in Europe, isn't asked for in a
 * game on Europe, where the answer would be a list of countries that aren't on the map.
 */
function homeContinents(countries: readonly string[]): MapContinent[] {
  const count = new Map<MapContinent, number>();
  for (const c of countries) for (const k of continentsOf(c)) count.set(k, (count.get(k) ?? 0) + 1);
  return [...count].filter(([, n]) => n * 2 >= countries.length).map(([k]) => k);
}

/** A flag for every country that has one here; flags that look alike are one question, and either country counts. */
function flags(): MapQuestion[] {
  const twin = new Map(FLAG_TWINS.flatMap(([a, b]) => [[a, [a, b]], [b, [a, b]]] as const));
  return COUNTRIES.filter((c) => !c.place && FLAG_CODES[c.atlas] !== undefined && (twin.get(c.atlas)?.[0] ?? c.atlas) === c.atlas).map((c) => {
    const countries = twin.get(c.atlas) ?? [c.atlas];
    return {
      kind: "flag" as const,
      // The name is for the game's own use (the answer, the difficulty lists); the prompt shows only the flag.
      title: countries.map(display).join(" / "),
      shown: "",
      detail: null,
      answer: namesOf(countries),
      countries,
      image: flagPath(FLAG_CODES[c.atlas]!),
      level: c.minor ? (3 as const) : levelOf("country", c.name),
      ...centreOf(c.atlas),
      continents: [...new Set(countries.flatMap((x) => countryOf(x)?.continents ?? []))],
      weight: c.minor ? 0.25 : 1,
    };
  });
}

/** Every question of one kind. */
export function questionsOf(kind: MapKind): MapQuestion[] {
  // Streets belong to a city's game (streets.ts), not to the world's.
  if (kind === "street") return [];
  if (kind === "flag") return flags();
  if (kind === "city") return CITIES.map((s) => ({ ...spot("city", s), group: `place:${s[0]}` }));
  if (kind === "capital") return CAPITALS.flatMap(capital);
  if (kind === "nature") return NATURE.map((s) => spot("nature", s));
  if (kind === "food") return FOOD.map((t) => thing("food", t));
  if (kind === "animal") return ANIMALS.map((t) => thing("animal", t));
  if (kind === "building") return BUILDINGS.map((s) => spot("building", s));
  if (kind === "event") {
    return EVENTS.map((e) => ({ kind, title: e[0], detail: e[1], answer: display(e[2]), countries: [], where: display(e[2]), atlas: e[2], image: null, level: levelOf(kind, e[0]), lat: e[3], lon: e[4], continents: continentsOf(e[2], e[5]), weight: 1 }));
  }
  if (kind === "person") {
    return PEOPLE.map((p) => ({ kind, title: p[0], detail: p[1], answer: display(p[2]), countries: [p[2]], image: null, level: levelOf(kind, p[0]), ...centreOf(p[2]), continents: countryOf(p[2])?.continents ?? [], weight: 1 }));
  }
  return COUNTRIES.filter((c) => !c.place).map((c) => ({
    kind,
    title: c.name,
    detail: null,
    answer: c.name,
    countries: [c.atlas],
    image: null,
    // The very small states and island nations are hard to find whatever else is said of them.
    level: c.minor ? 3 : levelOf(kind, c.name),
    ...centreOf(c.atlas),
    continents: c.continents,
    weight: c.minor ? 0.25 : 1,
  }));
}

/** A phrase for a first clue in a game zoomed in on a country: "A city in Canada". */
const LOCAL: Partial<Record<MapKind, string>> = { city: "A city in", building: "A building or landmark in", nature: "A natural feature in", event: "Something that happened in" };

/**
 * One kind's questions in a game zoomed in on a country. "country" there means its states or provinces.
 * The spots are those of the world lists that are in the country, and the country's own deeper list. The
 * kinds a single country has nothing of (people, dishes, animals, flags, capitals) have no questions.
 */
export function zoomQuestionsOf(zoom: ZoomCountry, kind: MapKind): MapQuestion[] {
  const country = inSentence(display(zoom.atlas));
  if (kind === "country") {
    const { ask, clue, regions } = regionsOf(zoom.id);
    return regions.map((r) => {
      const box = mainBox(shapeOf(r.name)!);
      return { kind, title: r.shown, detail: null, answer: r.shown, countries: [r.name], image: null, level: r.level, lat: (box.south + box.north) / 2, lon: (box.west + box.east) / 2, continents: [], weight: 1, ask, local: clue };
    });
  }
  if (kind !== "city" && kind !== "building" && kind !== "nature" && kind !== "event") return [];
  const world = questionsOf(kind).filter((q) => q.atlas === zoom.atlas);
  const known = new Set(world.map((q) => q.title));
  // The country's own list: one or two steps harder than the famous places the world lists have.
  const more = kind === "event" ? [] : (ZOOM_PLACES[zoom.id]?.[kind] ?? []).filter((s) => !known.has(s[0])).map((s) => ({ ...spot(kind, s), level: 2 as const }));
  // Everyone knows which country it is in, so the answer and the clues don't say.
  return [...world, ...more].map((q) => ({ ...q, answer: q.title, local: `${LOCAL[kind]} ${country}` }));
}

/** Every question there is, of every kind. */
export const allQuestions = (): MapQuestion[] => MAP_KINDS.flatMap(questionsOf);

/** The places in a preset deck. */
export function deckQuestions(deck: Exclude<MapDeck, "none">): MapQuestion[] {
  const titles = new Set(DECKS[deck]);
  return allQuestions().filter((q) => titles.has(q.title));
}

export interface DealOptions {
  kinds: readonly MapKind[];
  continents: readonly MapContinent[];
  difficulty?: MapDifficulty;
  deck?: MapDeck;
  zoom?: MapZoom;
}

/** The questions each kind in play has to offer: from the world, one continent, one country, or one city's streets. */
function poolsFor(opts: DealOptions): Map<MapKind, MapQuestion[]> {
  // A city's game asks for its streets, whatever kinds the host had picked.
  const city = ZOOM_CITIES[opts.zoom ?? "none"];
  if (city) return new Map([["street", streetQuestionsOf(city)]]);
  const country = ZOOM_COUNTRIES[opts.zoom ?? "none"];
  if (country) {
    // The kinds a country has of its own, among those the host picked; all of them if the host picked none of them.
    const usable = opts.kinds.filter((k) => ZOOM_KINDS.includes(k));
    return new Map((usable.length > 0 ? usable : ZOOM_KINDS).map((k) => [k, zoomQuestionsOf(country, k)]));
  }
  const continent = ZOOM_CONTINENTS[opts.zoom ?? "none"];
  const continents = continent ? [continent] : opts.continents;
  // A game on one continent opens on that continent's map, so what isn't on it is left out.
  const view = continents.length === 1 ? MAP_VIEWS[continents[0]!] : null;
  return new Map(
    opts.kinds.map((k) => [
      k,
      questionsOf(k)
        .filter((q) => q.continents.some((c) => continents.includes(c)))
        .map((q) => (q.kind === "flag" ? flagIn(q, continents) : q))
        .filter((q) => !view || onMap(q, view)),
    ]),
  );
}

/**
 * Whether a question can be answered on a map: its spot is on it, or some of one of its countries is.
 * Kiribati, Samoa and Tonga are not on Oceania's: they lie past the date line, where the map ends, at the
 * far side of the world from the rest of the continent. They are asked for in games on several continents.
 */
const boxes = new Map<string, GeoBox>();
function onMap(q: MapQuestion, view: GeoBox): boolean {
  if (q.countries.length === 0) return q.lon >= view.west && q.lon <= view.east && q.lat >= view.south && q.lat <= view.north;
  return q.countries.some((c) => {
    let box = boxes.get(c);
    if (!box) {
      const shape = shapeOf(c);
      if (!shape) return false;
      boxes.set(c, (box = mainBox(shape)));
    }
    return box.west <= view.east && box.east >= view.west && box.south <= view.north && box.north >= view.south;
  });
}

/**
 * A flag two countries share (Chad's and Romania's), in a game on only one of their continents: the answer
 * is the country that is in play, and the map goes to it rather than to both.
 */
function flagIn(q: MapQuestion, continents: readonly MapContinent[]): MapQuestion {
  const here = q.countries.filter((c) => countryOf(c)?.continents.some((k) => continents.includes(k)));
  if (here.length === 0 || here.length === q.countries.length) return q;
  return { ...q, countries: here, answer: namesOf(here), ...centreOf(here[0]!), continents: q.continents.filter((k) => continents.includes(k)) };
}

/**
 * The places for a game: `count` of them, none twice. From a preset deck they are drawn from the whole
 * deck. Otherwise the kinds are taken in turn (in a shuffled order) so a game has a mix, each from the
 * continents in play and of the difficulty asked for; when those don't hold `count` places, harder or easier
 * ones are let in. Fewer come back only if the kinds and continents chosen don't hold that many at all.
 */
export function dealQuestions(count: number, opts: DealOptions, rng: Rng): MapQuestion[] {
  const deck = opts.deck ?? "none";
  // A deck is of the whole world, so it is not played zoomed in (the settings switch it off there; this is the same rule, kept here too).
  if (deck !== "none" && (opts.zoom ?? "none") === "none") return deal(count, new Map([["deck", deckQuestions(deck)]]), rng);
  const inPlay = poolsFor(opts);
  const widenings = MAP_LEVELS[opts.difficulty ?? "mixed"];
  for (const levels of widenings) {
    const pools = new Map([...inPlay].map(([k, qs]) => [k, qs.filter((q) => levels.includes(q.level))]));
    const enough = [...pools.values()].reduce((sum, qs) => sum + qs.length, 0) >= count;
    if (enough || levels === widenings[widenings.length - 1]) return deal(count, pools, rng);
  }
  return [];
}

/** Draws `count` questions from the pools, taking the pools in turn (in a shuffled order, reshuffled each time round) and weighing each pool's questions. */
function deal<K>(count: number, pools: Map<K, MapQuestion[]>, rng: Rng): MapQuestion[] {
  const out: MapQuestion[] = [];
  let order: K[] = [];
  while (out.length < count) {
    if (order.length === 0) {
      order = [...pools.keys()].filter((k) => (pools.get(k)?.length ?? 0) > 0);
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
    const chosen = pool.splice(pick, 1)[0]!;
    out.push(chosen);
    // Whatever would give this one away (or be given away by it) is out of the game too.
    if (chosen.group !== undefined) for (const [k, qs] of pools) pools.set(k, qs.filter((q) => q.group !== chosen.group));
  }
  return out;
}
