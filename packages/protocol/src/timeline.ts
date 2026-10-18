import { z } from "zod";

/**
 * Then & Now: the room deals moments in history one at a time, and everyone works out when each happened.
 * Placing: say where it goes on the timeline built so far. Years: guess the year, and with bets on, then
 * bet on whose guess is closest. Every card dealt joins the timeline, with its date, for the rounds after.
 */
export const TIMELINE = {
  minPlayers: 1,
  maxPlayers: 25,
  minRounds: 3,
  maxRounds: 20,
  /** Choices for the time to guess, in seconds. */
  secondsOptions: [15, 20, 30, 45, 60, 90],
  /** Time to bet on a guess, once the guesses are in. */
  betSeconds: 20,
  /** Bets need this many players: with fewer there is next to nothing to choose between. */
  betPlayers: 3,
  /** The years a guess can be (negative is BC; there is no year 0). */
  minYear: -5000,
  maxYear: 2100,
  points: {
    /** Placing: on the right spot, and one spot off. */
    slot: 3,
    nearSlot: 1,
    /** Years: the closest guess, the next closest, and on top of that the exact year. */
    closest: 3,
    second: 1,
    exact: 2,
    /** Bets: backing a guess that turns out closest. */
    bet: 2,
  },
  /** Placing: one spot off scores only once the timeline has this many cards (before that there are too few spots for it to mean much). */
  nearFrom: 5,
  /** How far apart (in years) the cards of one game are kept, so two are never too close to tell apart. */
  minGap: { easy: 10, medium: 5, historian: 0 },
} as const;

export const TIMELINE_LEVELS = ["easy", "medium", "historian"] as const;
export const TimelineLevelSchema = z.enum(TIMELINE_LEVELS);
export type TimelineLevel = z.infer<typeof TimelineLevelSchema>;

/** Placing a card on the timeline, or guessing its year. */
export const TIMELINE_GUESSES = ["slot", "year"] as const;
export const TimelineGuessSchema = z.enum(TIMELINE_GUESSES);
export type TimelineGuess = z.infer<typeof TimelineGuessSchema>;

/** A card on the timeline: what happened, the date as written on the card, and the year it sorts by. */
export const TimelineCardSchema = z.object({ title: z.string(), date: z.string(), year: z.number().int() });
export type TimelineCard = z.infer<typeof TimelineCardSchema>;

export const TimelineYearSchema = z.number().int().min(TIMELINE.minYear).max(TIMELINE.maxYear);

/** A year as people write it: 1066, or 44 BC. */
export const yearLabel = (year: number): string => (year < 0 ? `${-year} BC` : String(year));

/** The spots a card of this year can go in a timeline (sorted by year): between two cards, or at either end. Equal years go either side. */
export function timelineSlots(line: readonly { year: number }[], year: number): number[] {
  const out: number[] = [];
  for (let k = 0; k <= line.length; k++) {
    const before = k === 0 || line[k - 1]!.year <= year;
    const after = k === line.length || year <= line[k]!.year;
    if (before && after) out.push(k);
  }
  return out;
}

/** How many spots a placing is from the nearest right one (0 when it is right). */
export const slotsOff = (right: readonly number[], slot: number): number => Math.min(...right.map((k) => Math.abs(k - slot)));
