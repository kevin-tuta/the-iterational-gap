import { describe, expect, it } from "vitest";
import { ODD_FULL_REPEATS } from "../lib/schedule/odd-tables.js";
import { simulate, type SimOptions } from "./simulate.js";

/**
 * Thousands of seeded random games, 3 to 20 players, with slow players, drops and rejoins,
 * late joins, leavers and kicks. Every game must reach the results without stalling, and the
 * routing rules must hold. A failure prints its options so it can be replayed exactly.
 */

function run(opts: SimOptions) {
  const r = simulate(opts);
  if (!r.finished || r.violations.length) {
    throw new Error(`replay with ${JSON.stringify(opts)}: finished=${r.finished} after ${r.ticks} ticks; ${r.violations.slice(0, 5).join("; ")}`);
  }
  return r;
}

/** Repeats allowed for a story of `steps` steps: none, except full-length odd games, and anything once players come back to stories. */
const allowedRepeats = (n: number, steps: number) => (steps > n ? Number.MAX_SAFE_INTEGER : n % 2 === 1 && steps >= n ? (ODD_FULL_REPEATS[n] ?? n) : 0);

/** One test per player count, so no single test holds the worker for long (see vitest.setup.ts). */
const PLAYER_COUNTS = Array.from({ length: 18 }, (_, i) => i + 3);

describe("undisturbed games, 3–20 players × 40 seeds: rules hold and repeats are minimal", () => {
  it.each(PLAYER_COUNTS)("%i players", (n) => {
    for (let seed = 1; seed <= 40; seed++) {
      const generations = 1 + ((seed * 7 + n) % 6);
      const r = run({ seed: seed * 1000 + n, players: n, generations, withDisplay: seed % 3 === 0, promptSource: (["players", "packs", "mix"] as const)[seed % 3] });
      expect(r.repeats).toBeLessThanOrEqual(allowedRepeats(n, 1 + 2 * generations));
      expect(r.room.state.game!.totalRounds).toBe(1 + 2 * generations);
    }
  });
});

describe("disrupted games, 3–20 players × 80 seeds: drops, rejoins, late joins, leavers and kicks", () => {
  let games = 0;
  let lateEntered = 0;

  it.each(PLAYER_COUNTS)("%i players", (n) => {
    for (let seed = 1; seed <= 80; seed++) {
      const r = run({
        seed: seed * 7919 + n,
        players: n,
        generations: 1 + (seed % 6),
        dropRate: (seed % 4) * 0.01,
        rejoinRate: 0.2,
        lateJoiners: seed % 3,
        leavers: n > 4 ? seed % 2 : 0,
        kicks: n > 5 && seed % 5 === 0 ? 1 : 0,
        voting: (["both", "reactions", "favourite", "none"] as const)[seed % 4],
        diligence: 0.2 + (seed % 5) * 0.15,
      });
      lateEntered += r.room.state.game!.chains.filter((c) => c.startRound > 0).length;
      games++;
    }
  });

  // Adds up the tests above, so it only passes when they all ran.
  it("late joiners got stories of their own", () => {
    expect(games).toBe(1440);
    expect(lateEntered).toBeGreaterThan(100);
  });
});
