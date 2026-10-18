import { TIMELINE, type TimelineCard, type TimelineLevel } from "@dtg/protocol";
import { shuffle, type Rng } from "../../shared/rng.js";
import { MOMENTS, type Moment } from "./moments.js";

/** The levels of moment each game level deals from: a harder game keeps some better-known moments among the obscure ones. */
const POOLS: Record<TimelineLevel, readonly Moment[3][]> = { easy: [1], medium: [1, 2], historian: [2, 3] };

const card = (m: Moment): TimelineCard => ({ title: m[0], date: m[1], year: m[2] });

/**
 * A game's cards: the one the timeline starts with (always a well-known one, to get the room's bearings),
 * then one for each round. Cards are kept at least the level's gap apart in years where the pool allows;
 * if it runs short, the rest are dealt without the gap.
 */
export function dealMoments(level: TimelineLevel, rounds: number, rng: Rng): { start: TimelineCard; cards: TimelineCard[] } {
  const gap = TIMELINE.minGap[level];
  const levels = POOLS[level];
  const pool = shuffle(MOMENTS.filter((m) => levels.includes(m[3])), rng);
  const firsts = shuffle(MOMENTS.filter((m) => m[3] === 1), rng);
  const start = firsts.find((m) => !pool.includes(m)) ?? firsts[0]!;
  const taken: Moment[] = [start];
  const fits = (m: Moment): boolean => taken.every((t) => (gap === 0 ? t !== m : Math.abs(t[2] - m[2]) >= gap));
  for (const m of pool) if (taken.length <= rounds && fits(m)) taken.push(m);
  for (const m of pool) if (taken.length <= rounds && !taken.includes(m)) taken.push(m);
  return { start: card(start), cards: taken.slice(1).map(card) };
}
