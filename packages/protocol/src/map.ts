import { z } from "zod";
import type { GeoBox } from "./geo.js";

/** What a round asks for: a country, the country a famous person was born in, a city, where an event happened, a building. */
export const MAP_KINDS = ["country", "person", "city", "event", "building"] as const;
export const MapKindSchema = z.enum(MAP_KINDS);
export type MapKind = z.infer<typeof MapKindSchema>;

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
  /** A pin this close (to the spot, or to a country's border) counts as on it. */
  freeKm: 25,
  /** The distance at which a pin has lost about 63% of its points: with the whole world in play, and with one continent. */
  worldScaleKm: 2000,
  scaleKm: { africa: 1200, asia: 1500, europe: 600, northAmerica: 1200, southAmerica: 1000, oceania: 1500 } satisfies Record<MapContinent, number>,
} as const;

/** The map each continent's rounds open on (the whole map when more than one is in play). */
export const MAP_VIEWS: Record<MapContinent | "world", GeoBox> = {
  world: { west: -170, south: -56, east: 180, north: 78 },
  africa: { west: -22, south: -37, east: 54, north: 39 },
  asia: { west: 24, south: -12, east: 150, north: 62 },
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
 */
export function mapPoints(km: number, scaleKm: number, elapsedMs: number, limitMs: number): { distance: number; speed: number } {
  const closeness = Math.exp(-Math.max(0, km - MAP.freeKm) / scaleKm);
  const left = limitMs <= 0 ? 0 : Math.max(0, Math.min(1, 1 - elapsedMs / limitMs));
  return { distance: Math.round(MAP.points * closeness), speed: Math.round(MAP.speedBonus * closeness * left) };
}

export const LatLonSchema = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
export const GeoBoxSchema = z.object({ west: z.number(), south: z.number(), east: z.number(), north: z.number() });

/** What the room shows for a round: the name to find, and a line about it (a person's trade, an event's year). */
export const MapPromptSchema = z.object({ kind: MapKindSchema, title: z.string(), detail: z.string().nullable() });
export type MapPrompt = z.infer<typeof MapPromptSchema>;
