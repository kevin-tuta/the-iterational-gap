import { describe, expect, it } from "vitest";
import { createRng } from "../../shared/rng.js";
import { hungarian } from "./hungarian.js";
import { ODD_FULL_REPEATS, ODD_FULL_TABLES } from "./odd-tables.js";
import { auditSchedule, freshSchedule, planRounds, roundKind, williamsSequence, type ChainHistory } from "./generate.js";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

describe("hungarian", () => {
  it("finds the optimal assignment", () => {
    const cost = [
      [4, 1, 3],
      [2, 0, 5],
      [3, 2, 2],
    ];
    const a = hungarian(cost);
    const total = a.reduce((s, j, i) => s + cost[i]![j]!, 0);
    expect(total).toBe(5);
    expect(new Set(a).size).toBe(3);
  });
});

describe("williams sequence", () => {
  it.each([2, 4, 6, 8, 10, 20])("has distinct differences for n=%i", (n) => {
    const w = williamsSequence(n);
    const diffs = new Set<number>();
    for (let i = 0; i + 1 < n; i++) diffs.add((((w[i + 1]! - w[i]!) % n) + n) % n);
    expect(diffs.size).toBe(n - 1);
  });
});

/** Repeats accepted for a fresh game at max generations: zero, except full-length odd games (see odd-tables.ts). */
const allowedRepeats = (n: number): number => (n <= 10 && n % 2 === 1 ? ODD_FULL_REPEATS[n]! : 0);

describe("fresh schedules, 3 to 20 players", () => {
  for (let n = 3; n <= 20; n++) {
    it(`n=${n}: rules hold over 60 seeds; repeats minimized`, () => {
      const generations = Math.min(n, 10);
      let worst = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const s = freshSchedule(ids(n), generations, createRng(seed * 7919 + n));
        expect(s.rounds).toHaveLength(generations);
        for (const row of s.rounds) {
          const ps = Object.values(row);
          expect(ps.filter((p) => p !== null)).toHaveLength(n); // everyone works every round
          expect(new Set(ps).size).toBe(n);
        }
        const audit = auditSchedule(s.rounds);
        expect(audit.doubleTouches).toBe(0);
        expect(audit.doubleBookings).toBe(0);
        expect(audit.repeats).toBe(s.repeats);
        worst = Math.max(worst, audit.repeats);
      }
      expect(worst).toBeLessThanOrEqual(allowedRepeats(n));
    });
  }

  it("odd counts below full length have zero repeats", () => {
    for (const n of [3, 5, 7, 9, 11, 13, 15, 17, 19]) {
      for (let g = 3; g <= Math.min(n - 1, 10); g++) {
        for (let seed = 1; seed <= 10; seed++) {
          const s = freshSchedule(ids(n), g, createRng(seed + 100 * g + n));
          const a = auditSchedule(s.rounds);
          expect(a).toEqual({ doubleTouches: 0, doubleBookings: 0, repeats: 0, selfFollows: 0 });
        }
      }
    }
  });

  it("odd tables are Latin squares with the stated repeats", () => {
    for (const [ns, grid] of Object.entries(ODD_FULL_TABLES)) {
      const n = Number(ns);
      const rounds = grid.map((row) => Object.fromEntries(row.map((p, c) => [c, `p${p}`])));
      const a = auditSchedule(rounds);
      expect(a.doubleTouches).toBe(0);
      expect(a.doubleBookings).toBe(0);
      expect(a.repeats).toBe(ODD_FULL_REPEATS[n]);
    }
  });

  it("runs in milliseconds", () => {
    const t0 = performance.now();
    for (let n = 3; n <= 20; n++) freshSchedule(ids(n), Math.min(n, 10), createRng(n));
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe("regeneration", () => {
  it("covers a departure by skipping the fewest chain-rounds and never double-touching", () => {
    const rng = createRng(42);
    const players = ids(8);
    const s = freshSchedule(players, 8, rng);
    // Play rounds 0..2, then p3 leaves for good.
    const done = s.rounds.slice(0, 3);
    const history = new Map<number, ChainHistory>();
    for (let c = 0; c < 8; c++) {
      const authors = done.map((r) => r[c]!).filter((p): p is string => p !== null);
      history.set(c, { id: c, touched: authors, last: authors.at(-1)!, hasText: true, hasDrawing: true, skips: 0 });
    }
    const used: string[] = [];
    for (let c = 0; c < 8; c++) for (let r = 1; r < 3; r++) used.push(`${done[r - 1]![c]}>${done[r]![c]}`);
    const remaining = players.filter((p) => p !== "p3");
    const kinds = [3, 4, 5, 6, 7].map(roundKind);
    const plan = planRounds({ players: remaining, chains: [...history.values()], usedPairs: used, rounds: kinds, rng });
    const audit = auditSchedule([...done, ...plan.rounds]);
    expect(audit.doubleTouches).toBe(0);
    expect(audit.doubleBookings).toBe(0);
    expect(plan.idles).toBe(0);
    expect(plan.skips).toBeGreaterThanOrEqual(5); // 7 players, 8 chains → one chain sits out each round
    // Skips are spread across chains rather than starving one.
    const perChain = new Map<number, number>();
    for (const r of plan.rounds) for (const [c, p] of Object.entries(r)) if (p === null) perChain.set(Number(c), (perChain.get(Number(c)) ?? 0) + 1);
    expect(Math.max(...perChain.values())).toBeLessThanOrEqual(2);
  });

  it("adds a late joiner's chain without breaking the rules", () => {
    const rng = createRng(7);
    const players = ids(6);
    const s = freshSchedule(players, 6, rng);
    const done = s.rounds.slice(0, 3); // prompt, draw, guess(round 2) in progress — joiner writes a prompt in round 2
    const chains: ChainHistory[] = [];
    for (let c = 0; c < 6; c++) {
      const authors = done.map((r) => r[c]!).filter((p): p is string => p !== null);
      chains.push({ id: c, touched: authors, last: authors.at(-1)!, hasText: true, hasDrawing: true, skips: 0 });
    }
    chains.push({ id: 6, touched: ["late"], last: "late", hasText: true, hasDrawing: false, skips: 0 });
    const plan = planRounds({ players: [...players, "late"], chains, usedPairs: [], rounds: [3, 4, 5].map(roundKind), rng });
    const lateRound2: Record<number, string | null> = { ...done[2]!, 6: "late" };
    const audit = auditSchedule([done[0]!, done[1]!, lateRound2, ...plan.rounds]);
    expect(audit.doubleTouches).toBe(0);
    expect(audit.doubleBookings).toBe(0);
    expect(plan.skips).toBe(0);
    expect(plan.idles).toBe(0);
  });

  it("never hands a guesser a chain with no drawing", () => {
    const rng = createRng(3);
    const chains: ChainHistory[] = [
      { id: 0, touched: ["a"], last: "a", hasText: true, hasDrawing: false, skips: 1 },
      { id: 1, touched: ["b", "c"], last: "c", hasText: true, hasDrawing: true, skips: 0 },
    ];
    const plan = planRounds({ players: ["a", "b", "d"], chains, usedPairs: [], rounds: ["guess"], rng });
    expect(plan.rounds[0]![0]).toBeNull();
    expect(plan.rounds[0]![1]).not.toBeNull();
  });
});

describe("stories longer than the player count", () => {
  it("3–8 players, up to 13 steps: everyone works every round, nobody follows themselves", () => {
    for (let n = 3; n <= 8; n++) {
      for (const steps of [n + 1, 9, 13]) {
        if (steps <= n) continue;
        for (let seed = 1; seed <= 15; seed++) {
          const s = freshSchedule(ids(n), steps, createRng(seed * 31 + n * 7 + steps));
          expect(s.rounds).toHaveLength(steps);
          const a = auditSchedule(s.rounds);
          expect(a.doubleBookings).toBe(0);
          expect(a.selfFollows).toBe(0);
          for (const round of s.rounds) {
            expect(Object.values(round).filter((p) => p !== null)).toHaveLength(n);
          }
          // The first n rounds still touch every chain once each.
          expect(auditSchedule(s.rounds.slice(0, n)).doubleTouches).toBe(0);
        }
      }
    }
  });
});

