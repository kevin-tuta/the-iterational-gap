import { DIAL, type ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in On the Dial: a reading bot says how far towards one end the target is ("Fairly hot"), and a
 * guessing bot reads that back, or, for a person's clue it can't read, lands somewhere near the target.
 */
export function dialBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.dial;
  if (!g) return null;
  if (state.phase === "dialClue") return g.reader === bot.id && g.clue === null ? { key: `dc${g.round}`, min: 3000, max: 9000 } : null;
  if (state.phase === "dialGuess") return g.players.includes(bot.id) && !(bot.id in g.dials) ? { key: `dg${g.round}`, min: 2500, max: 9000 } : null;
  return null;
}

/** Where along the scale each of a bot's clues puts the target, and the words for it. */
const READINGS: readonly { at: number; clue: (left: string, right: string) => string }[] = [
  { at: 10, clue: (l) => `Very ${l.toLowerCase()}` },
  { at: 30, clue: (l) => `Fairly ${l.toLowerCase()}` },
  { at: 50, clue: () => "Right in the middle" },
  { at: 70, clue: (_, r) => `Fairly ${r.toLowerCase()}` },
  { at: 90, clue: (_, r) => `Very ${r.toLowerCase()}` },
];

export function dialBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.dial;
  const scale = g?.scales[g.round];
  if (!g || !scale) return null;
  const [left, right] = scale;
  if (state.phase === "dialClue") {
    const nearest = [...READINGS].sort((a, b) => Math.abs(a.at - g.target) - Math.abs(b.at - g.target))[0]!;
    return { type: "dialClue", round: g.round, text: nearest.clue(left, right) };
  }
  const read = READINGS.find((r) => g.clue === r.clue(left, right));
  const aim = read ? read.at : g.target;
  const dial = Math.round(aim + (rng.next() - 0.5) * 2 * (read ? 8 : 15));
  return bot.id === g.reader ? null : { type: "dialGuess", round: g.round, dial: Math.max(0, Math.min(DIAL.max, dial)) };
}
