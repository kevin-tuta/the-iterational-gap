import { z } from "zod";
import type { GameId } from "./games.js";
import { MAP, MAP_DECKS, MAP_DIFFICULTIES, MAP_SCORINGS, MAP_TEAM_MODES, MAP_ZOOMS, ZOOM_CITIES } from "./map.js";
import type { Settings } from "./settings.js";
import { TIMELINE, TIMELINE_GUESSES, TIMELINE_LEVELS } from "./timeline.js";
import { DIAL_DECKS } from "./dial.js";
import { HARVEST_LAYOUTS } from "./harvest.js";
import { TOWNS } from "./towns.js";

/**
 * Modes: the settings that change how a game plays, each a switch or one of a few choices. In setup the
 * players vote on them and the host decides. Numbers (timers, round counts) and lists are not modes: those
 * are the host's alone. A game's modes are declared here once; the setup screen, the vote and the rules for
 * modes that don't go together all read this list.
 */
export const MODE_KEYS = ["promptSource", "voting", "tilesScrabble", "tilesShowBoards", "imposterSource", "imposterCategories", "imposterGuess", "imposterShowVotes", "probeHideAsked", "mapZoom", "mapDifficulty", "mapDeck", "mapTeams", "mapScoring", "mapElimination", "mapHints", "mapBorders", "mapSpeedBonus", "mapBets", "timelineLevel", "timelineGuess", "timelineBets", "dialDeck", "shadeSecond", "harvestLayout", "townsRiver", "townsHand", "townsPowers", "townsGates", "townsTheme"] as const satisfies readonly (keyof Settings)[];
export const ModeKeySchema = z.enum(MODE_KEYS);
export type ModeKey = z.infer<typeof ModeKeySchema>;
export type ModeValue = boolean | string;
export const ModeValueSchema = z.union([z.boolean(), z.string().max(40)]);

export interface Mode {
  key: ModeKey;
  /** What it can be set to, in the order shown. A switch is [true, false]. */
  values: readonly ModeValue[];
}

const SWITCH = [true, false] as const;

/** Each game's modes, in the order the setup screen shows them. */
export const GAME_MODES: Record<GameId, readonly Mode[]> = {
  telephone: [
    { key: "promptSource", values: ["players", "mix", "packs"] },
    { key: "voting", values: ["reactions", "both", "favourite", "none"] },
  ],
  tiles: [
    { key: "tilesScrabble", values: SWITCH },
    { key: "tilesShowBoards", values: SWITCH },
  ],
  imposter: [
    { key: "imposterSource", values: ["players", "grid"] },
    { key: "imposterCategories", values: ["list", "own"] },
    { key: "imposterGuess", values: SWITCH },
    { key: "imposterShowVotes", values: SWITCH },
  ],
  probe: [{ key: "probeHideAsked", values: SWITCH }],
  bluff: [],
  things: [],
  patch: [],
  map: [
    { key: "mapZoom", values: MAP_ZOOMS },
    { key: "mapDifficulty", values: MAP_DIFFICULTIES },
    { key: "mapDeck", values: MAP_DECKS },
    { key: "mapTeams", values: MAP_TEAM_MODES },
    { key: "mapScoring", values: MAP_SCORINGS },
    { key: "mapElimination", values: SWITCH },
    { key: "mapHints", values: SWITCH },
    { key: "mapBorders", values: SWITCH },
    { key: "mapSpeedBonus", values: SWITCH },
    { key: "mapBets", values: SWITCH },
  ],
  mind: [],
  codes: [],
  timeline: [
    { key: "timelineLevel", values: TIMELINE_LEVELS },
    { key: "timelineGuess", values: TIMELINE_GUESSES },
    { key: "timelineBets", values: SWITCH },
  ],
  dial: [{ key: "dialDeck", values: DIAL_DECKS }],
  shade: [{ key: "shadeSecond", values: SWITCH }],
  harvest: [{ key: "harvestLayout", values: HARVEST_LAYOUTS }],
  towns: [
    { key: "townsRiver", values: SWITCH },
    { key: "townsHand", values: SWITCH },
    { key: "townsPowers", values: SWITCH },
    { key: "townsGates", values: SWITCH },
    { key: "townsTheme", values: TOWNS.themes },
  ],
};

export const isSwitch = (mode: Mode): boolean => typeof mode.values[0] === "boolean";
export const modeOf = (game: GameId, key: ModeKey): Mode | undefined => GAME_MODES[game].find((m) => m.key === key);

/** Why a setting can't be changed just now. */
export const MODE_LOCKS = ["needsGrid", "gridDeals", "deckSets", "needsThree", "lastIn", "closestOnly", "cluesReward", "needsFour", "teamsPlay", "averageNeeds", "teamVote", "zoomSets", "zoomOwn", "streetsOnly", "betsNeedYears", "betsNeedThree", "betsSolo"] as const;
export type ModeLock = (typeof MODE_LOCKS)[number];

/**
 * A rule for settings that don't go together: while `when` holds (for the settings as resolved so far, and
 * the number of players), `key` is locked, and held at `value` if the rule gives one. The key is usually a
 * mode, but a rule can lock any of the game's settings (a list the host picks from, say).
 */
export interface ModeRule {
  game: GameId;
  key: keyof Settings;
  when: (settings: Settings, players: number) => boolean;
  value?: ModeValue;
  reason: ModeLock;
}

export const MODE_RULES: readonly ModeRule[] = [
  // The guess at the secret word is picked from the grid, so there is none without one.
  { game: "imposter", key: "imposterGuess", when: (s) => s.imposterSource !== "grid", value: false, reason: "needsGrid" },
  // With a grid the room deals the words: nobody picks a category.
  { game: "imposter", key: "imposterCategories", when: (s) => s.imposterSource === "grid", reason: "gridDeals" },
  // A zoom says where the game is played, so the continents aren't the host's to pick. And the preset decks are of the
  // whole world, so there is none in a game zoomed in on a continent or a country.
  { game: "map", key: "mapContinents", when: (s) => s.mapZoom !== "none", reason: "zoomSets" },
  { game: "map", key: "mapDeck", when: (s) => s.mapZoom !== "none", value: "none", reason: "zoomOwn" },
  // A city's game asks for its streets, on a street map: there are no other kinds to pick, and no countries to draw borders between.
  { game: "map", key: "mapKinds", when: (s) => ZOOM_CITIES[s.mapZoom] !== undefined, reason: "streetsOnly" },
  { game: "map", key: "mapBorders", when: (s) => ZOOM_CITIES[s.mapZoom] !== undefined, reason: "streetsOnly" },
  // A preset deck is its own set of places: the host's kinds, continents and difficulty don't apply to it.
  ...(["mapKinds", "mapContinents", "mapDifficulty"] as const).map((key): ModeRule => ({ game: "map", key, when: (s) => s.mapDeck !== "none", reason: "deckSets" })),
  // Teams need two a side.
  { game: "map", key: "mapTeams", when: (_, players) => players < MAP.teamPlayers, value: "off", reason: "needsFour" },
  // Elimination needs someone to put out and someone to beat, and it is every player for themselves.
  { game: "map", key: "mapElimination", when: (_, players) => players < MAP.eliminationPlayers, value: false, reason: "needsThree" },
  { game: "map", key: "mapElimination", when: (s) => s.mapTeams !== "off", value: false, reason: "teamsPlay" },
  // A team's average is an average of points, so every pin has to score.
  { game: "map", key: "mapScoring", when: (s) => s.mapTeams === "average", value: "distance", reason: "averageNeeds" },
  // When a team votes on its pin, how soon each pin came in means nothing.
  { game: "map", key: "mapSpeedBonus", when: (s) => s.mapTeams === "vote", value: false, reason: "teamVote" },
  // In elimination the last player in wins: points for distance, the closest pin, clues or speed have nothing to count towards,
  // and the game lasts until one player is left, however many places were asked for.
  { game: "map", key: "mapScoring", when: (s) => s.mapElimination, value: "distance", reason: "lastIn" },
  { game: "map", key: "mapRounds", when: (s) => s.mapElimination, reason: "lastIn" },
  { game: "map", key: "mapHints", when: (s) => s.mapElimination, value: false, reason: "lastIn" },
  { game: "map", key: "mapSpeedBonus", when: (s) => s.mapElimination, value: false, reason: "lastIn" },
  // When only the closest pin scores, there are no points to multiply or add to (a tie goes to the earlier pin).
  { game: "map", key: "mapHints", when: (s) => s.mapScoring === "closest", value: false, reason: "closestOnly" },
  { game: "map", key: "mapSpeedBonus", when: (s) => s.mapScoring === "closest", value: false, reason: "closestOnly" },
  // With hints, pinning on an earlier clue is the reward for being quick.
  { game: "map", key: "mapSpeedBonus", when: (s) => s.mapHints, value: false, reason: "cluesReward" },
  // Bets are on whose pin is closest: they need a few pins to choose between, and every pin its own player's.
  { game: "map", key: "mapBets", when: (_, players) => players < MAP.betPlayers, value: false, reason: "betsNeedThree" },
  { game: "map", key: "mapBets", when: (s) => s.mapTeams !== "off", value: false, reason: "betsSolo" },
  { game: "map", key: "mapBets", when: (s) => s.mapElimination, value: false, reason: "lastIn" },
  // Bets are on whose year is closest, so they need years to bet on, and enough players to make a choice of it.
  { game: "timeline", key: "timelineBets", when: (s) => s.timelineGuess !== "year", value: false, reason: "betsNeedYears" },
  { game: "timeline", key: "timelineBets", when: (_, players) => players < TIMELINE.betPlayers, value: false, reason: "betsNeedThree" },
];

/**
 * A game's settings with its rules applied: the settings the game will play with, and the modes that are
 * locked and why. The host's own choices are left as they were wherever no rule holds, so a mode comes back
 * as it was set once whatever locked it is changed.
 */
export function resolveModes(game: GameId, settings: Settings, players: number, rules: readonly ModeRule[] = MODE_RULES): { settings: Settings; locked: Partial<Record<keyof Settings, ModeLock>> } {
  const mine = rules.filter((r) => r.game === game);
  let out: Settings = settings;
  let locked: Partial<Record<keyof Settings, ModeLock>> = {};
  // One rule's result can set another off, so go round until nothing changes (each pass starts from the host's settings).
  for (let pass = 0; pass <= mine.length; pass++) {
    const next: Record<string, unknown> = { ...settings };
    const locks: Partial<Record<keyof Settings, ModeLock>> = {};
    for (const r of mine) {
      if (r.key in locks || !r.when(out, players)) continue;
      locks[r.key] = r.reason;
      if (r.value !== undefined) next[r.key] = r.value;
    }
    const same = mine.every((r) => next[r.key] === (out as Record<string, unknown>)[r.key]);
    out = next as Settings;
    locked = locks;
    if (same) break;
  }
  return { settings: out, locked };
}

/** One value of a mode and the players who voted for it. */
export const ModeVoteSchema = z.object({ key: ModeKeySchema, value: ModeValueSchema, players: z.array(z.string()) });
export type ModeVote = z.infer<typeof ModeVoteSchema>;

/** The value most players voted for, or null when nobody voted or the lead is shared. */
export function modeWinner(mode: Mode, votes: readonly ModeVote[]): ModeValue | null {
  const counts = mode.values.map((v) => votes.find((x) => x.key === mode.key && x.value === v)?.players.length ?? 0);
  const top = Math.max(...counts);
  if (top === 0 || counts.filter((c) => c === top).length > 1) return null;
  return mode.values[counts.indexOf(top)]!;
}
