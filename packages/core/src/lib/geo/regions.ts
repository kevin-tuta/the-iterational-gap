import { type CountryShape, type MapLevel, ZOOM_COUNTRIES } from "@dtg/protocol";
import { REGIONS_50M } from "./regions-atlas.js";

/**
 * The states and provinces Pinpoint asks for when a game zooms in on one country. `name` is the name the
 * outline data uses; `shown` is what players see when that differs. Regions not listed are still drawn on
 * the map, but never asked for: all of Russia's 83 would be a quiz for specialists, so it has the better-known.
 *
 * Left out: the District of Columbia and Jervis Bay (too small to pin), and Crimea and Sevastopol, which
 * the outline data lists under Russia (disputed; the game doesn't rule on it, and they are not drawn either).
 */
export interface Region {
  name: string;
  shown: string;
  level: MapLevel;
}

interface RegionList {
  /** "Where is this state?", and what a clue calls one: "A state of the United States". */
  ask: string;
  clue: string;
  easy: readonly string[];
  hard: readonly string[];
  /** Everything else asked for: medium. An entry is the outline's name, or [that, the name to show]. */
  medium: readonly (string | readonly [string, string])[];
  /** Names to show for easy or hard regions whose outline name differs. */
  shown?: Readonly<Record<string, string>>;
}

const LISTS: Record<string, RegionList> = {
  us: {
    ask: "Where is this state?",
    clue: "A state of the United States",
    easy: ["Alaska", "California", "Florida", "Hawaii", "New York", "Texas", "Washington"],
    hard: ["Arkansas", "Connecticut", "Delaware", "Maryland", "Mississippi", "New Hampshire", "Rhode Island", "Vermont", "West Virginia"],
    medium: [
      "Alabama", "Arizona", "Colorado", "Georgia", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Massachusetts", "Michigan",
      "Minnesota", "Missouri", "Montana", "Nebraska", "Nevada", "New Jersey", "New Mexico", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon",
      "Pennsylvania", "South Carolina", "South Dakota", "Tennessee", "Utah", "Virginia", "Wisconsin", "Wyoming",
    ],
  },
  ca: {
    ask: "Where is this province or territory?",
    clue: "A province or territory of Canada",
    easy: ["Alberta", "British Columbia", "Ontario", "Québec"],
    hard: ["New Brunswick", "Prince Edward Island"],
    medium: ["Manitoba", "Newfoundland and Labrador", "Northwest Territories", "Nova Scotia", "Nunavut", "Saskatchewan", "Yukon"],
    shown: { Québec: "Quebec" },
  },
  au: {
    ask: "Where is this state or territory?",
    clue: "A state or territory of Australia",
    easy: ["New South Wales", "Queensland", "Tasmania", "Victoria", "Western Australia"],
    hard: ["Australian Capital Territory"],
    medium: ["Northern Territory", "South Australia"],
  },
  cn: {
    ask: "Where is this province or region?",
    clue: "A province or region of China",
    easy: ["Beijing", "Shanghai", "Xizang", "Xinjiang", "Inner Mongol", "Hainan", "Sichuan"],
    hard: ["Anhui", "Chongqing", "Guangxi", "Guizhou", "Hebei", "Henan", "Hunan", "Jiangxi", "Jilin", "Liaoning", "Ningxia", "Shanxi", "Tianjin"],
    medium: ["Fujian", "Gansu", "Guangdong", "Heilongjiang", "Hubei", "Jiangsu", "Qinghai", "Shaanxi", "Shandong", "Yunnan", "Zhejiang"],
    shown: { Xizang: "Tibet", "Inner Mongol": "Inner Mongolia" },
  },
  ru: {
    ask: "Where is this region?",
    clue: "A region of Russia",
    easy: ["Kamchatka", "Sakhalin", "Kaliningrad", "Chukchi Autonomous Okrug"],
    hard: [
      "Arkhangel'sk", "Altay", "Bashkortostan", "Buryat", "Chelyabinsk", "Khabarovsk", "Komi", "Omsk", "Primor'ye", "Rostov", "Samara", "Sverdlovsk", "Tomsk",
      "Tuva", "Volgograd", "Yamal-Nenets",
    ],
    medium: ["Chechnya", "Dagestan", "Irkutsk", "Karelia", "Krasnodar", "Krasnoyarsk", "Murmansk", "Novosibirsk", "Sakha (Yakutia)", "Tatarstan"],
    shown: { "Chukchi Autonomous Okrug": "Chukotka", "Arkhangel'sk": "Arkhangelsk", Altay: "Altai Krai", Buryat: "Buryatia", "Primor'ye": "Primorye" },
  },
};

/** The regions asked for in one country (by its zoom id), and what to call them. */
export function regionsOf(id: string): { ask: string; clue: string; regions: Region[] } {
  const list = LISTS[id];
  if (!list) return { ask: "", clue: "", regions: [] };
  const region = (entry: string | readonly [string, string], level: MapLevel): Region => {
    const name = typeof entry === "string" ? entry : entry[0];
    return { name: `${id}:${name}`, shown: typeof entry === "string" ? (list.shown?.[name] ?? name) : entry[1], level };
  };
  return { ask: list.ask, clue: list.clue, regions: [...list.easy.map((n) => region(n, 1)), ...list.medium.map((n) => region(n, 2)), ...list.hard.map((n) => region(n, 3))] };
}

/** The zoom ids that have regions. */
export const REGION_IDS: readonly string[] = Object.values(ZOOM_COUNTRIES).map((z) => z.id);

let shapes: Map<string, CountryShape> | null = null;

/** A region's outline, by its name in the outline data ("us:Texas"). The outlines are read the first time one is asked for. */
export function regionShapeOf(name: string): CountryShape | undefined {
  shapes ??= new Map((JSON.parse(REGIONS_50M) as CountryShape[]).map((s) => [s.name, s]));
  return shapes.get(name);
}

/** Every region drawn for one country, asked for or not. */
export function regionShapes(id: string): CountryShape[] {
  regionShapeOf("");
  return [...shapes!.values()].filter((s) => s.name.startsWith(`${id}:`));
}
