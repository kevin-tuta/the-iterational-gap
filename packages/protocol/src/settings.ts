import { z } from "zod";
import { BLUFF } from "./bluff.js";
import { IMPOSTER, IMPOSTER_CATEGORY_MODES, IMPOSTER_SOURCES } from "./imposter.js";
import { LIMITS } from "./limits.js";
import { MAP, MAP_CONTINENTS, MAP_KINDS, MapContinentSchema, MapDeckSchema, MapDifficultySchema, MapPickedKindSchema, MapScoringSchema, MapTeamModeSchema, MapZoomSchema } from "./map.js";
import { PATCH, PATCH_GRIDS } from "./patch.js";
import { THINGS } from "./things.js";
import { TIMELINE, TimelineGuessSchema, TimelineLevelSchema } from "./timeline.js";
import { DIAL, DialDeckSchema } from "./dial.js";
import { SHADE } from "./shade.js";
import { HarvestLayoutSchema } from "./harvest.js";
import { TOWNS, TownsThemeSchema } from "./towns.js";

export const PROMPT_SOURCES = ["players", "packs", "mix"] as const;
export const VOTING_MODES = ["reactions", "favourite", "both", "none"] as const;
export const PROMPT_PACKS = ["classic", "silly", "animals"] as const;

export const SettingsSchema = z.object({
  /** Draw-and-guess pairs after the opening prompt: a story has 1 + 2 × generations steps, whatever the player count. */
  generations: z.number().int().min(LIMITS.minGenerations).max(LIMITS.maxGenerations),
  promptSeconds: z.number().int().min(15).max(180),
  drawSeconds: z.number().int().min(20).max(600),
  guessSeconds: z.number().int().min(10).max(180),
  promptSource: z.enum(PROMPT_SOURCES),
  pack: z.enum(PROMPT_PACKS),
  voting: z.enum(VOTING_MODES),
  familyMode: z.boolean(),
  /** Word Tiles: letters carry values and squares carry premiums; the highest score wins. */
  tilesScrabble: z.boolean(),
  /** Word Tiles: the big screen shows everyone's board while they play. */
  tilesShowBoards: z.boolean(),
  /** Imposter: rounds in a game (each has a new word and a new imposter). */
  imposterRounds: z.number().int().min(IMPOSTER.minRounds).max(IMPOSTER.maxRounds),
  /** Imposter: players pick each word's category from the list, or write their own. */
  imposterCategories: z.enum(IMPOSTER_CATEGORY_MODES),
  /** Imposter: categories from the list that the host has switched off. */
  imposterCategoriesOff: z.array(z.string().max(IMPOSTER.categoryMax)).max(400),
  /** Imposter: the big screen shows the vote as it stands while the round is on. */
  imposterShowVotes: z.boolean(),
  /** Imposter: players write the words, or the room deals a grid of sixteen on a topic. */
  imposterSource: z.enum(IMPOSTER_SOURCES),
  /** Imposter, with a word grid: an imposter who is found gets one guess at the secret word. */
  imposterGuess: z.boolean(),
  /** Letter Probe: when asking a player, letters they have already said no to are struck off the keyboard. */
  probeHideAsked: z.boolean(),
  /** Fake Definitions: words in a game. */
  bluffRounds: z.number().int().min(BLUFF.minRounds).max(BLUFF.maxRounds),
  /** Who Wrote That?: prompts in a game. */
  thingsRounds: z.number().int().min(THINGS.minRounds).max(THINGS.maxRounds),
  /** Patchwork: how each sheet is cut into squares (rows × columns). Every square takes one turn to draw. */
  patchGrid: z.enum(PATCH_GRIDS),
  /** Patchwork: time to draw a square. */
  patchDrawSeconds: z.number().int().min(PATCH.minDrawSeconds).max(PATCH.maxDrawSeconds),
  /** Patchwork: games played back to back, with the scores added up. */
  patchGames: z.number().int().min(PATCH.minGames).max(PATCH.maxGames),
  /** Pinpoint: places in a game. */
  mapRounds: z.number().int().min(MAP.minRounds).max(MAP.maxRounds),
  /** Pinpoint: time to drop a pin, once the map has opened. */
  mapSeconds: z.number().int().min(MAP.minSeconds).max(MAP.maxSeconds),
  /** Pinpoint: how long the prompt shows on its own before the map opens. */
  mapPauseSeconds: z.number().int().min(0).max(MAP.maxPauseSeconds),
  /** Pinpoint: a quick pin earns a bonus. Off, only how close the pin is counts; the time to pin still applies. */
  mapSpeedBonus: z.boolean(),
  /** Pinpoint: the kinds of place asked for, and the continents they come from. */
  mapKinds: z.array(MapPickedKindSchema).min(1).max(MAP_KINDS.length),
  mapContinents: z.array(MapContinentSchema).min(1).max(MAP_CONTINENTS.length),
  /** Pinpoint: the whole game on one continent or one country. */
  mapZoom: MapZoomSchema,
  /** Pinpoint: how hard the places are. */
  mapDifficulty: MapDifficultySchema,
  /** Pinpoint: a preset deck to play instead of the kinds, continents and difficulty above. */
  mapDeck: MapDeckSchema,
  /** Pinpoint: teams, and how a team's pins become its score. How many teams, and a number the host changes to deal them again. */
  mapTeams: MapTeamModeSchema,
  mapTeamCount: z.number().int().min(MAP.minTeams).max(MAP.maxTeams),
  mapTeamSeed: z.number().int().min(0).max(1_000_000),
  /** Pinpoint: every pin scores for how close it is, or only the closest pin scores. */
  mapScoring: MapScoringSchema,
  /** Pinpoint: the furthest pin each round is out, and the last player in wins. */
  mapElimination: z.boolean(),
  /** Pinpoint: the prompt starts vague and adds clues; a pin on an earlier clue is worth more. */
  mapHints: z.boolean(),
  /** Pinpoint: the map shows the borders between countries. Off, only the coastlines. */
  mapBorders: z.boolean(),
  /** Pinpoint: once the pins are in, everyone bets on the pin they think is closest. */
  mapBets: z.boolean(),
  /** In Sync: a higher card played up to this many milliseconds before a lower one still counts as in order. */
  mindGraceMs: z.number().int().min(0).max(500),
  /** Cover Names: seconds for a clue, and again for the guessing (0 is no clock). */
  codesTurnSeconds: z.number().int().min(0).max(300),
  /** Then & Now: cards in a game (each is a round), and the time to place one or guess its year. */
  timelineRounds: z.number().int().min(TIMELINE.minRounds).max(TIMELINE.maxRounds),
  timelineSeconds: z.number().int().min(10).max(120),
  /** Then & Now: how well known the moments are. */
  timelineLevel: TimelineLevelSchema,
  /** Then & Now: place each card on the timeline, or guess its year. */
  timelineGuess: TimelineGuessSchema,
  /** Then & Now, guessing years: once the guesses are in, everyone bets on the one they think is closest. */
  timelineBets: z.boolean(),
  /** On the Dial: rounds in a game (the reader changes every round), the time to turn the dial, and which scales are dealt. */
  dialRounds: z.number().int().min(DIAL.minRounds).max(DIAL.maxRounds),
  dialSeconds: z.number().int().min(10).max(120),
  dialDeck: DialDeckSchema,
  /** Shade Hunt: rounds in a game (the cue giver changes every round), the time to pick a square, and whether a second clue and pick follow the first. */
  shadeRounds: z.number().int().min(SHADE.minRounds).max(SHADE.maxRounds),
  shadeSeconds: z.number().int().min(10).max(120),
  shadeSecond: z.boolean(),
  /** Hex Harvest: the board, shuffled fairly each game or the beginner's layout (the same every game). */
  harvestLayout: HarvestLayoutSchema,
  /** Tile Towns: the river is laid first, and how the tiles are drawn. */
  townsRiver: z.boolean(),
  townsTheme: TownsThemeSchema,
  /** Tile Towns: how many sets of the base tiles (followers grow with it, more slowly), and whether each player holds a hand of tiles to choose from. */
  townsScale: z.number().int().refine((n) => (TOWNS.scales as readonly number[]).includes(n)),
  townsHand: z.boolean(),
  /** Tile Towns: power pieces (mason, bridge, saboteur, watchtower). */
  townsPowers: z.boolean(),
  /** Tile Towns: the seven city-gate tiles, one more set of them with each set of base tiles. */
  townsGates: z.boolean(),
});
export type Settings = z.infer<typeof SettingsSchema>;
export type PromptSource = Settings["promptSource"];
export type VotingMode = Settings["voting"];

export const DEFAULT_SETTINGS: Settings = {
  generations: 3,
  promptSeconds: 45,
  drawSeconds: 90,
  guessSeconds: 40,
  promptSource: "mix",
  pack: "classic",
  // Thumbs (and match) on every step; the end-of-game favourite vote is the host's choice.
  voting: "reactions",
  familyMode: false,
  tilesScrabble: false,
  tilesShowBoards: false,
  imposterRounds: 5,
  imposterCategories: "list",
  imposterCategoriesOff: [],
  imposterShowVotes: false,
  imposterSource: "players",
  imposterGuess: true,
  probeHideAsked: false,
  bluffRounds: 5,
  thingsRounds: 5,
  patchGrid: "2x3",
  patchDrawSeconds: 60,
  patchGames: 1,
  mapRounds: 8,
  mapSeconds: 30,
  mapPauseSeconds: 2,
  mapSpeedBonus: true,
  mapKinds: [...MAP_KINDS],
  mapContinents: [...MAP_CONTINENTS],
  mapZoom: "none",
  mapDifficulty: "mixed",
  mapDeck: "none",
  mapTeams: "off",
  mapTeamCount: 2,
  mapTeamSeed: 0,
  mapScoring: "distance",
  mapElimination: false,
  mapHints: false,
  mapBorders: true,
  mapBets: false,
  mindGraceMs: 150,
  codesTurnSeconds: 0,
  timelineRounds: 8,
  timelineSeconds: 30,
  timelineLevel: "medium",
  timelineGuess: "slot",
  timelineBets: false,
  dialRounds: 8,
  dialSeconds: 30,
  dialDeck: "all",
  shadeRounds: 8,
  shadeSeconds: 30,
  shadeSecond: true,
  harvestLayout: "random",
  townsRiver: true,
  townsTheme: "painted",
  townsScale: 1,
  townsHand: false,
  townsPowers: false,
  townsGates: true,
};

/** Steps in each story (the opening prompt, then a drawing and a guess per generation). */
export function storyLength(generations: number): number {
  const g = Math.min(LIMITS.maxGenerations, Math.max(LIMITS.minGenerations, Math.round(generations)));
  return 1 + 2 * g;
}

export function votingHasReactions(v: VotingMode): boolean {
  return v === "reactions" || v === "both";
}
export function votingHasFavourite(v: VotingMode): boolean {
  return v === "favourite" || v === "both";
}
