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

const allowedRepeats = (n: number, generations: number) => (n % 2 === 1 && generations >= n ? ODD_FULL_REPEATS[n]! : 0);

describe("simulated games", () => {
  it("undisturbed games, 3–20 players × 40 seeds: rules hold and repeats are minimal", () => {
    let games = 0;
    for (let n = 3; n <= 20; n++) {
      for (let seed = 1; seed <= 40; seed++) {
        const generations = 3 + ((seed * 7 + n) % 8);
        const r = run({ seed: seed * 1000 + n, players: n, generations, withDisplay: seed % 3 === 0, promptSource: (["players", "packs", "mix"] as const)[seed % 3] });
        expect(r.repeats).toBeLessThanOrEqual(allowedRepeats(n, Math.min(generations, n)));
        games++;
      }
    }
    expect(games).toBe(720);
  });

  it("disrupted games, 3–20 players × 80 seeds: drops, rejoins, late joins, leavers and kicks", () => {
    let games = 0;
    let lateEntered = 0;
    for (let n = 3; n <= 20; n++) {
      for (let seed = 1; seed <= 80; seed++) {
        const r = run({
          seed: seed * 7919 + n,
          players: n,
          generations: 10,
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
    }
    expect(games).toBe(1440);
    expect(lateEntered).toBeGreaterThan(100);
  });

  it("long absences, 3–20 players × 30 seeds: players dropped for missing rounds come back as themselves", () => {
    let games = 0;
    let returned = 0;
    for (let n = 3; n <= 20; n++) {
      for (let seed = 1; seed <= 30; seed++) {
        const r = run({ seed: seed * 7919 + n, players: n, generations: 3 + ((seed + n) % 8), dropRate: 0.004, rejoinRate: 0.004, withDisplay: seed % 2 === 0 });
        returned += r.returned;
        games++;
      }
    }
    expect(games).toBe(540);
    expect(returned).toBeGreaterThan(50);
  });
});
