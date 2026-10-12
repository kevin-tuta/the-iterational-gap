import { PROBE, PROBE_DOT, type ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Letter Probe: a bot hides a word, and on its turn asks someone who still has cards face
 * down for a letter nobody has asked them for yet, common letters first, and now and then for a dot. It
 * never guesses a whole word.
 */
export function probeBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.probe;
  if (!g || g.over || !g.players.includes(bot.id)) return null;
  if (state.phase === "probeWords") return bot.id in g.chosen ? null : { key: "pw", min: 2000, max: 6000 };
  if (state.phase !== "probe" || g.turn !== bot.id || g.pending) return null;
  // One task per question: the count of events tells them apart.
  return { key: `pa${g.seq}`, min: 2500, max: 6000 };
}

export function probeBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.probe;
  if (!g) return null;
  if (state.phase === "probeWords") {
    const word = BOT_WORDS[rng.int(BOT_WORDS.length)]!;
    const dots = Math.min(PROBE.maxDots, PROBE.slots - word.length, rng.int(4));
    const before = rng.int(dots + 1);
    return { type: "probeWord", word, before, after: dots - before };
  }
  const targets = g.players.filter((p) => p !== bot.id && g.racks[p]?.up.some((up) => !up));
  if (targets.length === 0) return null;
  const target = targets[rng.int(targets.length)]!;
  const rack = g.racks[target]!;
  const asked = new Set(g.asked[target] ?? []);
  const fresh = [...COMMON].filter((l) => !asked.has(l));
  // Dots sit only at the ends: worth a try now and then while an end card is still face down.
  const endHidden = !rack.up[0] || !rack.up.at(-1);
  if (endHidden && rng.next() < (fresh.length === 0 ? 0.5 : 0.12)) return { type: "probeAsk", target, letter: PROBE_DOT };
  if (fresh.length > 0) return { type: "probeAsk", target, letter: rng.next() < 0.7 ? fresh[0]! : fresh[rng.int(fresh.length)]! };
  // Every letter has been asked for once, so what is still face down repeats a letter already showing (or is a dot).
  const showing = rack.cards.filter((c, i) => rack.up[i] && c !== PROBE_DOT);
  return { type: "probeAsk", target, letter: showing[rng.int(showing.length)] ?? PROBE_DOT };
}

/** Letters by how often they turn up in English words. */
const COMMON = "ETAOINSRHLDCUMFPGWYBVKXJQZ";

export const BOT_WORDS: readonly string[] = ["PLANET", "BASKET", "WHISTLE", "ORANGE", "CANDLE", "BRIDGE", "POCKET", "SILVER", "MONKEY", "TRUMPET", "FOREST", "KITCHEN", "DRAGON", "PILLOW", "ANCHOR", "BUTTON", "GLACIER", "HAMMER", "JACKET", "MUSEUM"];
