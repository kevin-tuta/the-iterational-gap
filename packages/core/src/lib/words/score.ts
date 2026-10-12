import { TILE_VALUES, premiumAt } from "@dtg/protocol";
import type { GridReport, Placed } from "./grid.js";

/**
 * What a board is worth in Scrabble mode. Every real word in the main grid scores its letters (doubled or
 * tripled on a letter premium), times any word premiums under it, so a letter in two words counts in both.
 * Tiles that aren't in the main grid of real words, on the board or off it, cost their face value.
 */
export function scoreBoard(hand: readonly { id: number; letter: string }[], placed: readonly Placed[], report: GridReport): number {
  const good = new Set(report.good);
  const at = new Map(placed.map((p) => [p.id, p]));
  let score = 0;
  for (const word of report.words) {
    if (!word.valid || !word.tiles.every((id) => good.has(id))) continue;
    let sum = 0;
    let times = 1;
    for (const id of word.tiles) {
      const p = at.get(id)!;
      const premium = premiumAt(p.x, p.y);
      sum += (TILE_VALUES[p.letter] ?? 0) * (premium === "DL" ? 2 : premium === "TL" ? 3 : 1);
      if (premium === "DW") times *= 2;
      else if (premium === "TW") times *= 3;
    }
    score += sum * times;
  }
  for (const tile of hand) if (!good.has(tile.id)) score -= TILE_VALUES[tile.letter] ?? 0;
  return score;
}
