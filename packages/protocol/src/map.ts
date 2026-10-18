import { z } from "zod";
import type { GeoBox } from "./geo.js";

/**
 * What a round asks for: a country, the country a famous person was born in, a city, where an event happened,
 * a building, a capital (the city, or the country it is the capital of), a natural feature, the country a
 * dish or drink comes from, a country an animal lives in, and the country a flag belongs to. These are the
 * kinds the host picks from. A game on a city's streets asks for streets, and nothing else.
 */
export const MAP_KINDS = ["country", "person", "city", "event", "building", "capital", "nature", "food", "animal", "flag"] as const;
export const MapPickedKindSchema = z.enum(MAP_KINDS);
export type MapPickedKind = z.infer<typeof MapPickedKindSchema>;
export const MapKindSchema = z.enum([...MAP_KINDS, "street"]);
export type MapKind = z.infer<typeof MapKindSchema>;

/** How hard a place is to find: 1 easy, 2 medium, 3 hard. */
export type MapLevel = 1 | 2 | 3;
/** Which places a game draws on, by how hard they are. "mixed" is all of them. */
export const MAP_DIFFICULTIES = ["mixed", "easy", "medium", "hard"] as const;
export const MapDifficultySchema = z.enum(MAP_DIFFICULTIES);
export type MapDifficulty = z.infer<typeof MapDifficultySchema>;
/**
 * The levels a difficulty draws on, and the ones it widens to, in order, when the kinds and continents
 * chosen don't hold enough places for the game.
 */
export const MAP_LEVELS: Record<MapDifficulty, readonly (readonly MapLevel[])[]> = {
  mixed: [[1, 2, 3]],
  easy: [[1], [1, 2], [1, 2, 3]],
  medium: [[2], [1, 2, 3]],
  hard: [[3], [2, 3], [1, 2, 3]],
};

/** Preset decks: a themed set of places that takes the place of the host's kinds, continents and difficulty. */
export const MAP_DECKS = ["none", "ancient", "battles", "sport", "science", "arts"] as const;
export const MapDeckSchema = z.enum(MAP_DECKS);
export type MapDeck = z.infer<typeof MapDeckSchema>;

/** How a round is scored: every pin for how close it is, or only the closest pin. */
export const MAP_SCORINGS = ["distance", "closest"] as const;
export const MapScoringSchema = z.enum(MAP_SCORINGS);
export type MapScoring = z.infer<typeof MapScoringSchema>;

/**
 * Teams: off, or how a team's pins become its score for a round. "nearest": its closest pin counts.
 * "average": the average of its members' points. "vote": the members pin, then vote on which pin counts.
 */
export const MAP_TEAM_MODES = ["off", "nearest", "average", "vote"] as const;
export const MapTeamModeSchema = z.enum(MAP_TEAM_MODES);
export type MapTeamMode = z.infer<typeof MapTeamModeSchema>;

/**
 * Zooming in: the whole game on one continent, or on one country, where the places are its states or
 * provinces and its own cities, sights and natural features, or on one city's streets.
 */
export const MAP_ZOOMS = ["none", "europe", "africa", "unitedStates", "canada", "china", "russia", "australia", "winnipeg", "brandon"] as const;
export const MapZoomSchema = z.enum(MAP_ZOOMS);
export type MapZoom = z.infer<typeof MapZoomSchema>;

export const MAP_CONTINENTS = ["africa", "asia", "europe", "northAmerica", "southAmerica", "oceania"] as const;
export const MapContinentSchema = z.enum(MAP_CONTINENTS);
export type MapContinent = z.infer<typeof MapContinentSchema>;

/**
 * Pinpoint: the room names a place, and everyone drops a pin on a blank map of the world. The closer the
 * pin, and (unless the host switches it off) the sooner it is in, the more it scores.
 */
export const MAP = {
  minPlayers: 1,
  maxPlayers: 25,
  minRounds: 3,
  maxRounds: 20,
  minSeconds: 10,
  maxSeconds: 60,
  /** The longest the prompt can show before the map opens. */
  maxPauseSeconds: 10,
  /** A perfect pin, before the bonus for speed. */
  points: 1000,
  /** The most a pin can earn for speed: all of it for an instant perfect pin, none at the deadline. */
  speedBonus: 100,
  /** Hints over time: a round's clues, and what a pin's distance points are multiplied by on each. */
  clueWorth: [3, 2, 1],
  /** Closest wins: what the closest pin scores. Elimination: what staying in for a round scores. */
  roundPoint: 1,
  /** Elimination needs this many players. */
  eliminationPlayers: 3,
  /** Teams: how many there can be, the fewest players a team game needs, and how long a team has to vote on its pin. */
  minTeams: 2,
  maxTeams: 4,
  teamPlayers: 4,
  teamVoteSeconds: 20,
  /** Bets: once the pins are in, everyone backs the pin they think is closest. How long they have, the players it needs, and what backing the closest pin earns (with closest wins, a round's point instead). */
  betSeconds: 20,
  betPlayers: 3,
  betPoints: 250,
  /** A pin this close (to the spot, or to a country's border) counts as on it. */
  freeKm: 25,
  /** The distance at which a pin has lost about 63% of its points: with the whole world in play, and with one continent. */
  worldScaleKm: 2000,
  scaleKm: { africa: 1200, asia: 1500, europe: 600, northAmerica: 1200, southAmerica: 1000, oceania: 1500 } satisfies Record<MapContinent, number>,
} as const;

/** The map each continent's rounds open on (the whole map when more than one is in play). */
export const MAP_VIEWS: Record<MapContinent | "world", GeoBox> = {
  world: { west: -180, south: -56, east: 180, north: 78 },
  africa: { west: -27, south: -37, east: 60, north: 39 },
  asia: { west: 24, south: -12, east: 165, north: 62 },
  europe: { west: -26, south: 33, east: 48, north: 72 },
  northAmerica: { west: -170, south: 5, east: -50, north: 75 },
  southAmerica: { west: -93, south: -57, east: -30, north: 15 },
  oceania: { west: 108, south: -50, east: 180, north: 8 },
};

/** The one continent in play, or "world" when there are several. */
export const mapRegion = (continents: readonly MapContinent[]): MapContinent | "world" => (continents.length === 1 ? continents[0]! : "world");

/** How fast points fall away with distance, for the continents in play. */
export const mapScaleKm = (continents: readonly MapContinent[]): number => {
  const region = mapRegion(continents);
  return region === "world" ? MAP.worldScaleKm : MAP.scaleKm[region];
};

/**
 * Points for a pin `km` from the answer, sent `elapsedMs` after the map opened with `limitMs` to guess in.
 * Distance points halve about every 0.7 × `scaleKm`; the speed bonus is scaled by them, so a fast wild guess earns little.
 * A pin within `freeKm` of the answer counts as on it.
 */
export function mapPoints(km: number, scaleKm: number, elapsedMs: number, limitMs: number, freeKm: number = MAP.freeKm): { distance: number; speed: number } {
  const closeness = Math.exp(-Math.max(0, km - freeKm) / scaleKm);
  const left = limitMs <= 0 ? 0 : Math.max(0, Math.min(1, 1 - elapsedMs / limitMs));
  return { distance: Math.round(MAP.points * closeness), speed: Math.round(MAP.speedBonus * closeness * left) };
}

export const LatLonSchema = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
export const GeoBoxSchema = z.object({ west: z.number(), south: z.number(), east: z.number(), north: z.number() });

/**
 * What the room shows for a round: the name to find (empty when the picture is the whole question, as with
 * a flag), a line about it (a person's trade, an event's year), and a picture when the question has one (a
 * path on this site).
 */
export const MapPromptSchema = z.object({
  kind: MapKindSchema,
  title: z.string(),
  detail: z.string().nullable(),
  image: z.string().regex(/^\/[\w./-]{1,120}$/).nullable(),
  /** What to call the thing asked for, when the kind's own question doesn't fit ("Where is this state?"). */
  ask: z.string().nullable(),
  /** With hints over time: which clue this is (1-based), of how many, and what a pin is worth on it. Null otherwise, and on the answer. */
  clue: z.object({ stage: z.number().int().min(1), of: z.number().int().min(1), worth: z.number().int().min(1) }).nullable(),
});
export type MapPrompt = z.infer<typeof MapPromptSchema>;

/** How many teams a room of `players` can make when `wanted` are asked for: at least two, and no team of one. */
export const teamCount = (players: number, wanted: number): number => Math.max(MAP.minTeams, Math.min(wanted, MAP.maxTeams, Math.floor(players / 2)));

/**
 * Deals players into teams, as evenly as they go. The deal depends only on who is playing, how many teams
 * are wanted and `seed`, so the room and every device work out the same teams, and the host reshuffles by
 * changing the seed.
 */
export function dealTeams(players: readonly string[], wanted: number, seed: number): string[][] {
  const order = [...players].sort();
  // A small seeded generator (mulberry32), so the shuffle is the same everywhere.
  let t = (seed >>> 0) + 0x9e3779b9;
  const next = (): number => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const teams: string[][] = Array.from({ length: teamCount(order.length, wanted) }, () => []);
  order.forEach((p, i) => teams[i % teams.length]!.push(p));
  return teams;
}

/** A country a game can zoom in on. */
export interface ZoomCountry {
  /** Short id: the prefix of its regions' names in the outline data ("us:Texas") and the name of the client's file of them. */
  id: string;
  /** The country's name in the outline data. */
  atlas: string;
  /** The map every round opens on, and how fast points fall away with distance. */
  view: GeoBox;
  scaleKm: number;
}

/** The countries among the zooms. (Europe and Africa are continents: they use the continent's own map and scale.) */
export const ZOOM_COUNTRIES: Partial<Record<MapZoom, ZoomCountry>> = {
  unitedStates: { id: "us", atlas: "United States of America", view: { west: -126, south: 23, east: -65, north: 51 }, scaleKm: 500 },
  canada: { id: "ca", atlas: "Canada", view: { west: -142, south: 41, east: -51, north: 75 }, scaleKm: 700 },
  china: { id: "cn", atlas: "China", view: { west: 72, south: 17, east: 136, north: 55 }, scaleKm: 500 },
  russia: { id: "ru", atlas: "Russia", view: { west: 18, south: 40, east: 180, north: 79 }, scaleKm: 1000 },
  australia: { id: "au", atlas: "Australia", view: { west: 111, south: -45, east: 156, north: -9 }, scaleKm: 500 },
};

/** The continent a zoom plays on, when it is a continent. */
export const ZOOM_CONTINENTS: Partial<Record<MapZoom, MapContinent>> = { europe: "europe", africa: "africa" };

/** The kinds of place a country has of its own: its regions (asked for as "country"), and spots inside it. */
export const ZOOM_KINDS: readonly MapKind[] = ["country", "city", "building", "nature", "event"];

/**
 * A city a game can be played in: every round names one of its streets, on a street map with no names on it.
 * A pin on any stretch of a street with that name is on it.
 */
export interface ZoomCity {
  /** Short id: the prefix of its streets' names in the street data ("wpg:Portage Avenue") and the name of the client's file of them. */
  id: string;
  name: string;
  /** The map every round opens on: the city limits. */
  view: GeoBox;
  /** How fast points fall away with distance, and how close to a street counts as on it (about half a road's width, and a fingertip). */
  scaleKm: number;
  freeKm: number;
}

export const ZOOM_CITIES: Partial<Record<MapZoom, ZoomCity>> = {
  winnipeg: { id: "wpg", name: "Winnipeg", view: { west: -97.35, south: 49.713, east: -96.956, north: 49.994 }, scaleKm: 1.5, freeKm: 0.03 },
  brandon: { id: "bdn", name: "Brandon", view: { west: -100.0, south: 49.81, east: -99.86, north: 49.89 }, scaleKm: 0.8, freeKm: 0.03 },
};
