import type { MapContinent, MapKind } from "@dtg/protocol";
import type { MapQuestion } from "../../shared/types.js";
import { countryOf } from "./countries.js";

/** What a clue shows in place of the question's own name and line. */
export interface Clue {
  title: string;
  detail: string | null;
  image: string | null;
}

const CONTINENT: Record<MapContinent, string> = { africa: "Africa", asia: "Asia", europe: "Europe", northAmerica: "North America", southAmerica: "South America", oceania: "Oceania" };

/** What each kind is called before it is named: "A city in Asia", "Someone born in Europe". */
const OPENING: Record<MapKind, (where: string) => string> = {
  country: (w) => `A country in ${w}`,
  flag: (w) => `The flag of a country in ${w}`,
  person: (w) => `Someone born in ${w}`,
  food: (w) => `A dish or drink from ${w}`,
  animal: (w) => `An animal that lives in ${w}`,
  event: (w) => `Something that happened in ${w}`,
  city: (w) => `A city in ${w}`,
  building: (w) => `A building or landmark in ${w}`,
  nature: (w) => `A natural feature in ${w}`,
  capital: (w) => `A capital city in ${w}`,
  street: (w) => `A street in ${w}`,
};

const initial = (name: string): string => name.replace(/^The /, "").charAt(0).toUpperCase();

/**
 * The clues for a question with hints over time, vaguest first; the last is the question as it is usually
 * asked. They are made from what the game already knows: first the continent, then something narrower (the
 * country a spot is in, the first letter of a country's name, a person's trade, an event's year), then the name.
 */
export function cluesOf(q: MapQuestion): Clue[] {
  if (q.local !== undefined) {
    // In a game zoomed in on one country, the continent and the country are no clue: what it is, then its first letter.
    const what: Clue = { title: q.local, detail: null, image: null };
    return [what, { ...what, detail: `Its name starts with ${initial(q.title)}` }, { title: q.shown ?? q.title, detail: q.detail, image: q.image }];
  }
  const where = q.continents.map((c) => CONTINENT[c]).join(" or ");
  const first: Clue = { title: OPENING[q.kind](where), detail: null, image: null };
  const last: Clue = { title: q.shown ?? q.title, detail: q.detail, image: q.image };
  const country = q.countries[0] === undefined ? undefined : (countryOf(q.countries[0])?.name ?? q.countries[0]);

  let second: Clue;
  if (q.kind === "person" || q.kind === "food" || q.kind === "animal" || q.kind === "event") {
    // The line that goes with the name (a trade, what a dish is, a year) comes before the name does.
    second = { ...first, detail: q.detail };
  } else if (q.kind === "capital" && q.countries.length === 0) {
    // The city is the answer: its first letter, then its country.
    first.detail = "Pin the city";
    second = { ...first, detail: `Its name starts with ${initial(q.answer)}` };
  } else if (country !== undefined) {
    // A country is the answer (a country, a flag, a capital's country): the first letter of its name.
    // (For a capital asked by its city, the opening clue speaks of the country too, since that is what to pin.)
    if (q.kind === "capital") Object.assign(first, { title: OPENING.country(where), detail: "Pin the country" });
    second = { ...first, detail: `Its name starts with ${initial(country)}` };
  } else {
    // A spot: the country it is in.
    second = { title: OPENING[q.kind](q.where ?? where), detail: null, image: null };
  }
  return [first, second, last];
}
