import { z } from "zod";

/**
 * Who Wrote That?: everyone answers a prompt without signing it, the answers go up for all to see, and
 * players take turns matching an answer to its writer. A writer who is matched is out of the round.
 */
export const THINGS = {
  minPlayers: 3,
  maxPlayers: 12,
  minRounds: 1,
  maxRounds: 15,
  answerMax: 100,
  /** Time to write an answer, and to make a guess. */
  writeSeconds: 90,
  turnSeconds: 45,
  /** Fewest answers a round needs for there to be anything to guess. */
  minAnswers: 3,
  points: {
    /** For matching an answer to its writer. */
    match: 1,
    /** To the last writer left unmatched. */
    last: 6,
  },
} as const;

/** What happened last in the guessing: who guessed that which answer was whose, and whether they were right (or ran out of time). */
export const ThingsEventSchema = z.object({
  id: z.number().int().min(0),
  kind: z.enum(["right", "wrong", "timeout", "left"]),
  by: z.string(),
  answer: z.number().int().nullable(),
  player: z.string().nullable(),
});
export type ThingsEvent = z.infer<typeof ThingsEventSchema>;
