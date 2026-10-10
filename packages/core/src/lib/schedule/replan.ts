import type { Rng } from "../../shared/rng.js";
import type { GameState } from "../../shared/types.js";
import { type ChainHistory, type RoundKind, pairKey, planRounds, roundKind } from "./generate.js";

/**
 * Regenerates the schedule for rounds `fromRound` … end, keeping everything before it.
 * Used when a late joiner adds a chain or a player leaves for good. All routing rules hold;
 * steps already created (including the current round's) count as history.
 */
export function replanGame(game: GameState, fromRound: number, rng: Rng): { repeats: number; skips: number; idles: number } {
  const extraPairs: string[] = [];
  const history: ChainHistory[] = game.chains.map((ch) => {
    const touched: string[] = [];
    let last: string | null = null;
    let hasText = false;
    let hasDrawing = false;
    let skips = 0;
    for (const st of ch.steps) {
      if (st.round >= fromRound) continue;
      if (st.author) touched.push(st.author);
      if (st.skipped) {
        skips++;
        continue;
      }
      last = st.author;
      if (st.kind === "drawing") hasDrawing = true;
      else hasText = true;
    }
    // The round just before `fromRound` may be planned but not yet turned into steps
    // (a late joiner entering as the round opens): count its assignments as history.
    const prevRound = fromRound - 1;
    const planned = game.plan[prevRound]?.[String(ch.id)];
    if (planned !== undefined && !ch.steps.some((st) => st.round === prevRound)) {
      if (planned === null) skips++;
      else {
        touched.push(planned);
        if (last !== null) extraPairs.push(pairKey(last, planned));
        last = planned;
        if (ch.startRound === prevRound || roundKind(prevRound) !== "draw") hasText = true;
        else hasDrawing = true;
      }
    }
    return { id: ch.id, touched, last, hasText, hasDrawing, skips };
  });
  const kinds: RoundKind[] = [];
  for (let r = fromRound; r < game.totalRounds; r++) kinds.push(roundKind(r));
  game.plan = game.plan.slice(0, fromRound);
  if (kinds.length === 0) return { repeats: 0, skips: 0, idles: 0 };
  const plan = planRounds({ players: game.active, chains: history, usedPairs: [...game.usedPairs, ...extraPairs], rounds: kinds, rng, revisit: game.revisit === true });
  for (const row of plan.rounds) {
    const rec: Record<string, string | null> = {};
    for (const [c, p] of Object.entries(row)) rec[c] = p;
    game.plan.push(rec);
  }
  return { repeats: plan.repeats, skips: plan.skips, idles: plan.idles };
}
