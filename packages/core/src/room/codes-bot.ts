import type { ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Cover Names. A bot spymaster gives a stock clue for one or two words. A bot guesser
 * usually picks one of its team's words (it peeks, so that a game against bots ends), sometimes anything,
 * and often stops after a pick or two.
 */
export function codesBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.codes;
  if (!g || state.phase !== "codes" || g.teams[bot.id] !== g.turn) return null;
  const spy = g.spymaster[g.turn] === bot.id;
  if (g.stage === "clue") return spy ? { key: `cc${g.seq}`, min: 3000, max: 7000 } : null;
  return spy ? null : { key: `cg${g.seq}`, min: 2500, max: 6000 };
}

export function codesBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.codes;
  if (!g) return null;
  if (g.stage === "clue") {
    const free = CLUES.filter((c) => !g.words.includes(c) && !g.turns.some((t) => t.clue?.word === c));
    return { type: "codesClue", word: free[rng.int(free.length)] ?? "thing", count: 1 + rng.int(2) };
  }
  if (g.picksMade > 0 && rng.next() < 0.35) return { type: "codesPass" };
  const down = g.words.map((_, i) => i).filter((i) => !g.shown[i]);
  const own = down.filter((i) => g.key[i] === g.teams[bot.id]);
  const from = own.length > 0 && rng.next() < 0.6 ? own : down.filter((i) => g.key[i] !== "assassin" || rng.next() < 0.3);
  const pick = (from.length > 0 ? from : down)[rng.int((from.length > 0 ? from : down).length)];
  return pick === undefined ? null : { type: "codesGuess", card: pick };
}

const CLUES: readonly string[] = ["nature", "metal", "travel", "music", "kitchen", "weather", "animal", "building", "sport", "clothes", "tool", "food", "story", "night", "round", "sharp", "cold", "royal", "small", "loud"];
