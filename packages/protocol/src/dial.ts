import { z } from "zod";

/**
 * On the Dial: each round one player, the reader, sees where a hidden target sits on a scale between two
 * opposites (cold to hot, say) and gives a clue. Everyone else turns a dial to where they think the clue
 * puts it. The closer the dial, the more it scores; the reader scores for how well the room did.
 */
export const DIAL = {
  minPlayers: 2,
  maxPlayers: 25,
  minRounds: 3,
  maxRounds: 20,
  /** The dial runs from 0 (the left end) to this (the right end). */
  max: 100,
  /** Time for the reader to give a clue. */
  clueSeconds: 60,
  /** Choices for the time to turn the dial, in seconds. */
  secondsOptions: [15, 20, 30, 45, 60],
  clueMax: 40,
  /** What a dial scores by how far it is from the target, nearest band first; further off scores nothing. */
  bands: [
    { within: 3, points: 4 },
    { within: 8, points: 3 },
    { within: 13, points: 2 },
  ],
  /** The target never sits right at an end, so a clue has room either side. */
  edge: 5,
} as const;

export const DIAL_DECKS = ["classic", "silly", "all"] as const;
export const DialDeckSchema = z.enum(DIAL_DECKS);
export type DialDeck = z.infer<typeof DialDeckSchema>;

export const DialValueSchema = z.number().int().min(0).max(DIAL.max);

/** What a dial this far from the target scores. */
export function dialPoints(off: number): number {
  for (const b of DIAL.bands) if (off <= b.within) return b.points;
  return 0;
}
