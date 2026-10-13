import { z } from "zod";

/**
 * In Sync: everyone holds numbered cards and the room must play them all in rising order, without a word
 * or a signal about what anyone holds. Each level deals one more card each. Playing a card while someone
 * holds a lower one costs a life.
 */
export const MIND = {
  minPlayers: 2,
  maxPlayers: 8,
  /** Cards run from 1 to this. */
  cards: 100,
  /** Levels in a game, by the number of players it starts with: fewer with more players, so a game stays about as long. */
  levels: { 2: 12, 3: 10, 4: 8, 5: 6, 6: 5, 7: 4, 8: 4 } as Record<number, number>,
  /** Lives the room starts with are one a player, up to this; it is also the most it can hold. */
  maxLives: 5,
  startStars: 1,
  maxStars: 3,
  /** Finishing these levels earns a throwing star, or a life. */
  starLevels: [2, 5, 8],
  lifeLevels: [3, 6, 9],
  /** A play is timed from when it was tapped, as long as that is no more than this before it arrived. */
  backMs: 200,
  /** How forgiving the room can be about two cards played almost together, in milliseconds; the default is the middle one. */
  graceOptions: [0, 150, 300],
  /** After a mistake, and when a level is dealt, nobody can play for this long. */
  pauseMs: 3500,
  dealPauseMs: 3000,
  /** Cards of the pile sent to every device, newest last. */
  pileShown: 6,
} as const;

/** Levels in a game that starts with this many players. */
export const mindLevels = (players: number): number => MIND.levels[Math.max(MIND.minPlayers, Math.min(MIND.maxPlayers, players))]!;
/** Lives a game starts with. */
export const mindLives = (players: number): number => Math.max(MIND.minPlayers, Math.min(MIND.maxLives, players));
/** What finishing a level earns, if anything. */
export const mindReward = (level: number): "star" | "life" | null =>
  (MIND.starLevels as readonly number[]).includes(level) ? "star" : (MIND.lifeLevels as readonly number[]).includes(level) ? "life" : null;

/**
 * What happened last, for every device to show. `caught` lists cards that left hands without being played:
 * on a mistake, everything lower than the card played; with a throwing star, each player's lowest card;
 * when a player leaves, their hand.
 */
export const MindEventSchema = z.object({
  id: z.number().int().min(0),
  kind: z.enum(["deal", "play", "mistake", "star", "left"]),
  /** Who played (or left); null for a deal or a star. */
  by: z.string().nullable(),
  card: z.number().int().nullable(),
  caught: z.array(z.object({ player: z.string(), cards: z.array(z.number().int()) })),
  /** Server time it happened. */
  at: z.number(),
});
export type MindEvent = z.infer<typeof MindEventSchema>;
