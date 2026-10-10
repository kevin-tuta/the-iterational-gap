#!/usr/bin/env node
// Offline search for full-length schedules with odd player counts (3, 5, 7, 9), where every
// player touches every chain. Finds n×n Latin squares with the fewest repeated
// predecessor pairs down each column and prints them as a TypeScript table for
// packages/core/src/lib/schedule/odd-tables.ts.
//
// Usage: node scripts/search-odd-squares.mjs [secondsPerBudget=20]
// Row-complete squares do not exist for 3, 5 and 7, so a few repeats are unavoidable there.

const seconds = Number(process.argv[2] ?? 20);
let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

function search(n, budget, deadline) {
  const full = (1 << n) - 1;
  while (Date.now() < deadline) {
    const grid = [Array.from({ length: n }, (_, c) => c)];
    const colUsed = Array.from({ length: n }, (_, c) => 1 << c);
    const pairFrom = new Array(n).fill(0); // pairFrom[a] = mask of b with a>b used
    let repeats = 0;
    let nodes = 0;
    const limit = 50_000 + Math.floor(rand() * 200_000);

    const fillRow = (r) => {
      if (r === n) return true;
      const row = new Array(n).fill(-1);
      grid.push(row);
      const prev = grid[r - 1];
      const rec = (filled, rowUsed) => {
        if (filled === n) return fillRow(r + 1);
        if (++nodes > limit) return false;
        // MRV: pick the open column with the fewest candidates.
        let bestC = -1, bestMask = 0, bestCount = 99;
        for (let c = 0; c < n; c++) {
          if (row[c] !== -1) continue;
          let m = full & ~colUsed[c] & ~rowUsed;
          if (repeats >= budget) m &= ~pairFrom[prev[c]];
          let cnt = 0;
          for (let x = m; x; x &= x - 1) cnt++;
          if (cnt < bestCount) { bestCount = cnt; bestC = c; bestMask = m; if (cnt === 0) break; }
        }
        if (bestCount === 0) return false;
        const cands = [];
        for (let p = 0; p < n; p++) if (bestMask & (1 << p)) cands.push(p);
        // Prefer non-repeating choices, random order otherwise.
        cands.sort((a, b) => (((pairFrom[prev[bestC]] >> a) & 1) - ((pairFrom[prev[bestC]] >> b) & 1)) || rand() - 0.5);
        for (const p of cands) {
          const a = prev[bestC];
          const rep = (pairFrom[a] >> p) & 1;
          row[bestC] = p;
          colUsed[bestC] |= 1 << p;
          if (rep) repeats++; else pairFrom[a] |= 1 << p;
          if (rec(filled + 1, rowUsed | (1 << p))) return true;
          if (rep) repeats--; else pairFrom[a] &= ~(1 << p);
          colUsed[bestC] &= ~(1 << p);
          row[bestC] = -1;
        }
        return false;
      };
      if (rec(0, 0)) return true;
      grid.pop();
      return false;
    };
    if (fillRow(1)) return { grid, repeats };
  }
  return null;
}

function countRepeats(grid) {
  const n = grid.length, seen = new Set();
  let reps = 0;
  for (let c = 0; c < n; c++) for (let r = 1; r < n; r++) {
    const k = grid[r - 1][c] * n + grid[r][c];
    if (seen.has(k)) reps++; else seen.add(k);
  }
  return reps;
}

const out = {};
for (const n of [3, 5, 7, 9]) {
  for (let budget = 0; budget <= n; budget++) {
    const found = search(n, budget, Date.now() + seconds * 1000);
    if (found) {
      out[n] = found.grid;
      console.error(`n=${n}: found with ${countRepeats(found.grid)} repeats (budget ${budget})`);
      break;
    }
    console.error(`n=${n}: none with budget ${budget} in ${seconds}s`);
  }
}
console.log(JSON.stringify(out));
