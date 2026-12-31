import { z } from "zod";
import { BLUFF } from "./bluff.js";
import { CODES } from "./codes.js";
import { LIMITS } from "./limits.js";
import { MAP } from "./map.js";
import { MIND } from "./mind.js";
import { PATCH } from "./patch.js";
import { PROBE } from "./probe.js";
import { THINGS } from "./things.js";
import { TIMELINE } from "./timeline.js";
import { DIAL } from "./dial.js";
import { SHADE } from "./shade.js";
import { HARVEST } from "./harvest.js";
import { TOWNS } from "./towns.js";

/** The games a room can play, in menu order. The host picks one in the lobby. */
export const GAMES = ["telephone", "tiles", "imposter", "probe", "bluff", "things", "patch", "map", "mind", "codes", "timeline", "dial", "shade", "harvest", "towns"] as const;
export const GameIdSchema = z.enum(GAMES);
export type GameId = z.infer<typeof GameIdSchema>;

/** Fewest players each game can start with (testing bots count). */
export const GAME_MIN_PLAYERS: Record<GameId, number> = {
  telephone: LIMITS.minPlayers,
  tiles: 1,
  imposter: 3,
  probe: PROBE.minPlayers,
  bluff: BLUFF.minPlayers,
  things: THINGS.minPlayers,
  patch: PATCH.minPlayers,
  map: MAP.minPlayers,
  mind: MIND.minPlayers,
  codes: CODES.minPlayers,
  timeline: TIMELINE.minPlayers,
  dial: DIAL.minPlayers,
  shade: SHADE.minPlayers,
  harvest: HARVEST.minPlayers,
  towns: TOWNS.minPlayers,
};

/** Most players each game can start with. */
export const GAME_MAX_PLAYERS: Record<GameId, number> = {
  telephone: LIMITS.maxPlayers,
  tiles: LIMITS.maxPlayers,
  imposter: LIMITS.maxPlayers,
  probe: PROBE.maxPlayers,
  bluff: BLUFF.maxPlayers,
  things: THINGS.maxPlayers,
  patch: PATCH.maxPlayers,
  map: MAP.maxPlayers,
  mind: MIND.maxPlayers,
  codes: CODES.maxPlayers,
  timeline: TIMELINE.maxPlayers,
  dial: DIAL.maxPlayers,
  shade: SHADE.maxPlayers,
  harvest: HARVEST.maxPlayers,
  towns: TOWNS.maxPlayers,
};

/** Whether a game can start with this many players. */
export const gameFits = (game: GameId, players: number): boolean => players >= GAME_MIN_PLAYERS[game] && players <= GAME_MAX_PLAYERS[game];

/** The game a room starts out with, until the host picks another. */
export const DEFAULT_GAME: GameId = GAMES[0];
