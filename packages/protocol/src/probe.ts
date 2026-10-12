import { z } from "zod";

/**
 * Letter Probe: everyone hides a word on a rack of face-down cards and takes turns asking the others for
 * letters. A letter that is there is turned face up and scores its slot's value; a miss ends the turn.
 */
export const PROBE = {
  minPlayers: 2,
  maxPlayers: 8,
  minWord: 4,
  maxWord: 12,
  /** Cards a rack holds: the word, plus any dots. */
  slots: 12,
  /** Most blank "dot" cards a player may add, at either end of the word, to hide its length. */
  maxDots: 5,
  /** What each slot of a rack is worth to whoever turns its card over, left to right. */
  values: [5, 10, 15, 15, 10, 5, 5, 10, 15, 15, 10, 5],
  /** Time to choose a word, to ask for a letter, and to choose which of several matching cards to turn over. */
  wordSeconds: 120,
  turnSeconds: 45,
  chooseSeconds: 15,
  /** A whole word may be guessed while this many of its cards are still face down. */
  guessMinHidden: 5,
  /** Turns each other player gets once only one word still has cards face down. */
  finalTurns: 2,
  points: {
    /** For guessing a whole word, on top of the cards it turns over; and the cost of guessing wrong. */
    wordRight: 100,
    wordWrong: 50,
    /** The cost of asking for a dot that isn't there. */
    dotWrong: 50,
    /** For turning over a word's last face-down card. */
    lastCard: 50,
    /** To the player whose word outlasts the rest, and more when this many cards (`guessMinHidden`) stayed hidden. */
    survivor: 50,
    survivorHidden: 100,
  },
} as const;

/** A dot card: a blank at either end of a word, to hide its length. */
export const PROBE_DOT = ".";

/** A letter that can be asked for: A to Z, or a dot. */
export const ProbeAskSchema = z.string().regex(/^[A-Z.]$/);

export const probeSlotValue = (slot: number): number => PROBE.values[slot] ?? 0;

/** The cards of a rack: the dots before, the word's letters, the dots after. */
export function probeCards(word: string, before: number, after: number): string[] {
  return [...PROBE_DOT.repeat(before), ...word.toUpperCase(), ...PROBE_DOT.repeat(after)];
}

/** Why a word and its dots can't go on a rack, or null when they can. (Whether it is a real word is the room's to say.) */
export function probeRackProblem(word: string, before: number, after: number): "letters" | "length" | "dots" | "slots" | null {
  if (!/^[A-Za-z]*$/.test(word)) return "letters";
  if (word.length < PROBE.minWord || word.length > PROBE.maxWord) return "length";
  if (before < 0 || after < 0 || before + after > PROBE.maxDots) return "dots";
  if (word.length + before + after > PROBE.slots) return "slots";
  return null;
}

/** What happened last in a game of Letter Probe, for everyone to see. */
export const PROBE_EVENTS = ["hit", "miss", "dotMiss", "guessRight", "guessWrong", "timeout", "left", "final"] as const;
export const ProbeEventSchema = z.object({
  /** Counts up with every event, so a repeat of the same one still shows as new. */
  id: z.number().int().min(0),
  kind: z.enum(PROBE_EVENTS),
  /** Who asked or guessed (who ran out of time, who left, whose word is the last standing). */
  by: z.string().nullable(),
  target: z.string().nullable(),
  /** The letter asked for, or the whole word guessed. */
  text: z.string().nullable(),
  points: z.number().int(),
});
export type ProbeEvent = z.infer<typeof ProbeEventSchema>;
