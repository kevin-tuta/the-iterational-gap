import { z } from "zod";

/**
 * Cover Names (the board game Codenames, under a working name). Twenty-five words lie on the table. Two
 * teams each have a spymaster who knows which words are theirs, and who gives one-word clues to get their
 * team to pick them out. One word is the assassin: pick it and the game is lost.
 */
export const CODES = {
  minPlayers: 4,
  maxPlayers: 12,
  /** Words on the table, and how they are split: the team that goes first has one more to find. */
  size: 25,
  first: 9,
  second: 8,
  neutral: 7,
  assassin: 1,
  clueMax: 24,
  /** A clue's number runs from 1 to this; the team may then guess one more than the number. */
  maxCount: 9,
  /** A guesser holds a word this long to pick it, so a stray tap doesn't cost the game. */
  holdMs: 800,
  /** Choices for the turn clock, in seconds (0 is none). */
  turnSeconds: [0, 60, 90, 120, 180],
} as const;

export const CODES_TEAMS = ["red", "blue"] as const;
export const CodesTeamSchema = z.enum(CODES_TEAMS);
export type CodesTeam = z.infer<typeof CodesTeamSchema>;
export const otherTeam = (t: CodesTeam): CodesTeam => (t === "red" ? "blue" : "red");

/** What a word turns out to be. */
export const CodesKindSchema = z.enum(["red", "blue", "neutral", "assassin"]);
export type CodesKind = z.infer<typeof CodesKindSchema>;

export const CodesClueSchema = z.object({ word: z.string(), count: z.number().int().min(1).max(CODES.maxCount) });
export type CodesClue = z.infer<typeof CodesClueSchema>;

/** What happened last: a clue given, a word picked (and what it was), a turn ended by choice, or the clock running out. */
export const CodesEventSchema = z.object({
  id: z.number().int().min(0),
  kind: z.enum(["clue", "guess", "pass", "timeout"]),
  team: CodesTeamSchema,
  by: z.string().nullable(),
  card: z.number().int().nullable(),
  result: CodesKindSchema.nullable(),
});
export type CodesEvent = z.infer<typeof CodesEventSchema>;

/** One turn in the game's record: the clue, and the words picked on it. */
export const CodesTurnSchema = z.object({
  team: CodesTeamSchema,
  clue: CodesClueSchema.nullable(),
  picks: z.array(z.object({ card: z.number().int(), result: CodesKindSchema })),
});
export type CodesTurn = z.infer<typeof CodesTurnSchema>;

/** A clue is one word: letters, with a hyphen or an apostrophe allowed inside it. */
export const isOneWord = (text: string): boolean => /^[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*$/u.test(text.trim());
