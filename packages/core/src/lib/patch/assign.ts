import { patchNeighbours } from "@dtg/protocol";
import type { Rng } from "../../shared/rng.js";
import { hungarian } from "../schedule/hungarian.js";

/** What the planner needs to know about a sheet: whose prompt it is, and who drew each square (undefined = not drawn yet). */
export interface SheetPlan {
  id: number;
  author: string;
  /** Per square: undefined while empty, otherwise who drew it (null for one left blank). */
  drawn: (string | null | undefined)[];
}

const SIT_OUT = 1e6;
const OWN_FIRST = 1e5;
const SAME_AS_LAST = 5000;
const DREW_BEFORE = 1000;
const PER_EMPTY = 100;

/**
 * Who draws on which sheet this turn: at most one player per sheet, only sheets with a square left.
 * On the first turn everyone starts on their own sheet. After that a player gets a sheet other than the
 * one they just drew on, and the one they have drawn on least; when there are more sheets than players
 * the emptiest sheets go first. A player with no sheet left to take sits the turn out.
 */
export function assignSheets(players: readonly string[], sheets: readonly SheetPlan[], last: Readonly<Record<string, number>>, firstTurn: boolean, rng: Rng): Record<string, number> {
  const open = sheets.filter((s) => s.drawn.some((d) => d === undefined));
  const n = Math.max(players.length, open.length);
  const out: Record<string, number> = {};
  if (players.length === 0 || open.length === 0) return out;
  const cost: number[][] = [];
  for (let i = 0; i < n; i++) {
    const p = players[i];
    const row: number[] = [];
    for (let j = 0; j < n; j++) {
      const s = open[j];
      if (p === undefined) row.push(0);
      else if (s === undefined) row.push(SIT_OUT);
      else {
        let c = rng.next();
        if (firstTurn && s.author !== p) c += OWN_FIRST;
        if (last[p] === s.id) c += SAME_AS_LAST;
        c += DREW_BEFORE * s.drawn.filter((d) => d === p).length;
        c -= PER_EMPTY * s.drawn.filter((d) => d === undefined).length;
        row.push(c);
      }
    }
    cost.push(row);
  }
  const match = hungarian(cost);
  players.forEach((p, i) => {
    const s = open[match[i]!];
    if (s) out[p] = s.id;
  });
  return out;
}

/**
 * The square of a sheet to draw next: an empty one touching the most squares already drawn, so there are
 * edges to line up with (any empty square on a blank sheet). Ties are settled at random.
 */
export function pickSquare(drawn: readonly unknown[], cols: number, rows: number, rng: Rng): number | null {
  let best: number[] = [];
  let bestTouch = -1;
  drawn.forEach((d, i) => {
    if (d !== undefined) return;
    const touch = Object.values(patchNeighbours(i, cols, rows)).filter((n) => drawn[n] !== undefined).length;
    if (touch > bestTouch) {
      best = [i];
      bestTouch = touch;
    } else if (touch === bestTouch) best.push(i);
  });
  return best.length === 0 ? null : best[rng.int(best.length)]!;
}
