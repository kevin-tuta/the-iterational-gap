import { TIMELINE, timelineSlots, type ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Then & Now: a bot knows its history about as well as a person does. It places a card on
 * the right spot about half the time and is usually close otherwise; its years are off by more the further
 * back the moment is. It backs the middle guess.
 */
export function timelineBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.timeline;
  if (!g || !g.players.includes(bot.id)) return null;
  if (state.phase === "timelineGuess") return bot.id in g.slots || bot.id in g.years ? null : { key: `tg${g.round}`, min: 3000, max: 12_000 };
  if (state.phase === "timelineBet") return bot.id in g.backs ? null : { key: `tb${g.round}`, min: 2000, max: 8000 };
  return null;
}

export function timelineBotMove(state: RoomState, _bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.timeline;
  const card = g?.cards[g.round];
  if (!g || !card) return null;
  if (state.phase === "timelineBet") {
    const years = [...new Set(Object.values(g.years))].sort((a, b) => a - b);
    return years.length === 0 ? null : { type: "timelineBet", round: g.round, year: years[Math.floor((years.length - 1) / 2)]! };
  }
  if (g.guess === "slot") {
    const right = timelineSlots(g.line, card.year);
    const roll = rng.next();
    const near = right[0]! + (rng.next() < 0.5 ? -1 : right.length);
    const slot = roll < 0.5 ? right[rng.int(right.length)]! : roll < 0.85 ? near : rng.int(g.line.length + 1);
    return { type: "timelinePlace", round: g.round, slot: Math.max(0, Math.min(g.line.length, slot)) };
  }
  // About a tenth of how long ago it was, either way (a few years at least), now and then far more.
  const spread = Math.max(4, (2025 - card.year) / 10) * (rng.next() < 0.15 ? 4 : 1);
  const year = Math.round(card.year + (rng.next() + rng.next() - 1) * spread);
  return { type: "timelineYear", round: g.round, year: Math.max(TIMELINE.minYear, Math.min(TIMELINE.maxYear, year)) };
}
