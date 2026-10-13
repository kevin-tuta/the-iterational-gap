import { z } from "zod";
import type { GameId } from "./games.js";
import { MAP_DECKS, MAP_DIFFICULTIES } from "./map.js";
import type { Settings } from "./settings.js";

/**
 * Modes: the settings that change how a game plays, each a switch or one of a few choices. In setup the
 * players vote on them and the host decides. Numbers (timers, round counts) and lists are not modes: those
 * are the host's alone. A game's modes are declared here once; the setup screen, the vote and the rules for
 * modes that don't go together all read this list.
 */
export const MODE_KEYS = ["promptSource", "voting", "tilesScrabble", "tilesShowBoards", "imposterSource", "imposterCategories", "imposterGuess", "imposterShowVotes", "probeHideAsked", "mapDifficulty", "mapDeck", "mapSpeedBonus"] as const satisfies readonly (keyof Settings)[];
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
    { key: "mapDifficulty", values: MAP_DIFFICULTIES },
    { key: "mapDeck", values: MAP_DECKS },
    { key: "mapSpeedBonus", values: SWITCH },
  ],
  mind: [],
};

export const isSwitch = (mode: Mode): boolean => typeof mode.values[0] === "boolean";
export const modeOf = (game: GameId, key: ModeKey): Mode | undefined => GAME_MODES[game].find((m) => m.key === key);

/** Why a setting can't be changed just now. */
export const MODE_LOCKS = ["needsGrid", "gridDeals", "deckSets"] as const;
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
  // A preset deck is its own set of places: the host's kinds, continents and difficulty don't apply to it.
  ...(["mapKinds", "mapContinents", "mapDifficulty"] as const).map((key): ModeRule => ({ game: "map", key, when: (s) => s.mapDeck !== "none", reason: "deckSets" })),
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
