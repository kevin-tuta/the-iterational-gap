import { type Rng, shuffle } from "../../shared/rng.js";
import { hungarian } from "./hungarian.js";
import { ODD_FULL_REPEATS, ODD_FULL_TABLES } from "./odd-tables.js";

/**
 * Routing schedule generator.
 *
 * A schedule is a list of rounds; each round maps chain id → player id (or null when the
 * chain sits a round out). Rules, in priority order:
 *
 *   hard  every active player works on at most one chain per round
 *   hard  no player touches the same chain twice
 *   hard  a chain is only given to someone when it has the content they need
 *         (a guesser needs a drawing to look at)
 *   soft  every player works every round and every chain advances every round
 *         (only breakable when players have left for good)
 *   soft  a player never receives work from the same predecessor twice
 *
 * Fresh games with an even player count use a Williams construction (a row-complete Latin
 * square), which has zero predecessor repeats by construction. Everything else — odd counts,
 * late joins, departures — uses a randomized search: each round is an optimal assignment
 * (Hungarian algorithm) under the costs below, and the whole remaining schedule is retried
 * with fresh randomness until it has no repeats or the attempt budget runs out.
 */

export type RoundKind = "prompt" | "draw" | "guess";

export interface ChainHistory {
  id: number;
  /** Every player who has written or drawn a step of this chain. */
  touched: readonly string[];
  /** Author of the most recent non-skipped step (the next worker's predecessor). */
  last: string | null;
  hasText: boolean;
  hasDrawing: boolean;
  /** Rounds this chain has sat out so far (spread evenly when players leave). */
  skips: number;
}

export interface PlanRequest {
  players: readonly string[];
  chains: readonly ChainHistory[];
  /** Predecessor pairs already used, as "from>to". */
  usedPairs: Iterable<string>;
  /** Kinds of the rounds to plan, in order. */
  rounds: readonly RoundKind[];
  rng: Rng;
  /** Maximum randomized attempts (default 16). */
  attempts?: number;
}

export type PlannedRound = Record<number, string | null>;

export interface PlanResult {
  rounds: PlannedRound[];
  /** Predecessor pairs that repeat (either within the plan or with history). */
  repeats: number;
  /** Chain-rounds with nobody assigned. */
  skips: number;
  /** Player-rounds with no chain. */
  idles: number;
}

const FORBID = 1e7;
const REPEAT = 50;
const SKIP = 1000;
const SKIP_AGAIN = 400;
const IDLE = 5000;

export const pairKey = (from: string, to: string): string => `${from}>${to}`;

function needsContent(kind: RoundKind, c: { hasText: boolean; hasDrawing: boolean }): boolean {
  return kind === "draw" ? c.hasText : kind === "guess" ? c.hasDrawing : true;
}

function planOnce(req: PlanRequest, rng: Rng): PlanResult {
  const players = req.players;
  const chains = req.chains.map((c) => ({ ...c, touched: new Set(c.touched) }));
  const used = new Set(req.usedPairs);
  const out: PlannedRound[] = [];
  let repeats = 0;
  let skips = 0;
  let idles = 0;

  for (const kind of req.rounds) {
    const P = players.length;
    const C = chains.length;
    const n = Math.max(P, C);
    // Rows are players (plus "skip" dummies), columns are chains (plus "idle" dummies).
    const cost: number[][] = [];
    for (let i = 0; i < n; i++) {
      const row: number[] = new Array<number>(n);
      for (let j = 0; j < n; j++) {
        const noise = rng.next();
        if (i < P && j < C) {
          const pl = players[i]!;
          const ch = chains[j]!;
          if (ch.touched.has(pl) || !needsContent(kind, ch)) row[j] = FORBID;
          else row[j] = (ch.last !== null && used.has(pairKey(ch.last, pl)) ? REPEAT : 0) + noise;
        } else if (i >= P && j < C) {
          row[j] = SKIP + SKIP_AGAIN * chains[j]!.skips + noise;
        } else if (i < P && j >= C) {
          row[j] = IDLE + noise;
        } else {
          row[j] = 0;
        }
      }
      cost.push(row);
    }
    const assign = hungarian(cost);
    const round: PlannedRound = {};
    const busy = new Set<string>();
    for (let i = 0; i < P; i++) {
      const j = assign[i]!;
      if (j >= C || cost[i]![j]! >= FORBID) continue;
      const pl = players[i]!;
      const ch = chains[j]!;
      round[ch.id] = pl;
      busy.add(pl);
      if (ch.last !== null) {
        const k = pairKey(ch.last, pl);
        if (used.has(k)) repeats++;
        used.add(k);
      }
      ch.touched.add(pl);
      ch.last = pl;
      if (kind === "draw") ch.hasDrawing = true;
      else ch.hasText = true;
    }
    for (const ch of chains) {
      if (!(ch.id in round)) {
        round[ch.id] = null;
        ch.skips++;
        skips++;
      }
    }
    idles += P - busy.size;
    out.push(round);
  }
  return { rounds: out, repeats, skips, idles };
}

const score = (r: PlanResult): number => r.idles * 1e6 + r.skips * 1e3 + r.repeats;

/** Plans the given rounds, keeping the best of several randomized attempts. */
export function planRounds(req: PlanRequest): PlanResult {
  const attempts = req.attempts ?? 16;
  let best: PlanResult | null = null;
  for (let a = 0; a < attempts; a++) {
    const r = planOnce(req, req.rng);
    if (best === null || score(r) < score(best)) best = r;
    if (best.repeats === 0 && best.idles === 0 && best.skips <= minimumSkips(req)) break;
  }
  return best!;
}

/** Skips that cannot be avoided because there are fewer players than chains. */
function minimumSkips(req: PlanRequest): number {
  return Math.max(0, req.chains.length - req.players.length) * req.rounds.length;
}

/** Williams sequence for even n: 0, 1, n-1, 2, n-2, … (all consecutive differences distinct mod n). */
export function williamsSequence(n: number): number[] {
  const seq = [0];
  for (let k = 1; seq.length < n; k++) {
    seq.push(k);
    if (seq.length < n) seq.push(n - k);
  }
  return seq;
}

export interface FreshSchedule {
  /** rounds[r][chain] = player. Round 0 is the prompt round; rounds[0][c] is chain c's originator. */
  rounds: PlannedRound[];
  repeats: number;
}

export function roundKind(round: number): RoundKind {
  return round === 0 ? "prompt" : round % 2 === 1 ? "draw" : "guess";
}

/**
 * A partial sequencing of Z_n: `length` distinct elements whose consecutive differences are
 * distinct and non-zero. Exists for every n when length ≤ n − 1 (and length = n when n is even).
 */
export function partialSequencing(n: number, length: number, rng: Rng): number[] | null {
  const seq: number[] = [0];
  const usedEl = new Set<number>([0]);
  const usedDiff = new Set<number>();
  let nodes = 0;
  const dfs = (): boolean => {
    if (seq.length === length) return true;
    if (++nodes > 200_000) return false;
    const last = seq[seq.length - 1]!;
    for (const d of shuffle(Array.from({ length: n - 1 }, (_, i) => i + 1), rng)) {
      if (usedDiff.has(d)) continue;
      const nx = (last + d) % n;
      if (usedEl.has(nx)) continue;
      seq.push(nx);
      usedEl.add(nx);
      usedDiff.add(d);
      if (dfs()) return true;
      seq.pop();
      usedEl.delete(nx);
      usedDiff.delete(d);
    }
    return false;
  };
  return dfs() ? seq : null;
}

/** Cyclic schedule from a sequence: seat (seq[r] + c) mod n works on chain c in round r. */
function cyclicRounds(seats: readonly string[], seq: readonly number[]): PlannedRound[] {
  const n = seats.length;
  return seq.map((a) => {
    const row: PlannedRound = {};
    for (let c = 0; c < n; c++) row[c] = seats[(a + c) % n]!;
    return row;
  });
}

/**
 * Randomized backtracking for a full n×n schedule (only needed when n is odd and every player
 * touches every chain, which forces at least one repeat). Tries a growing repeat budget.
 */
/**
 * Builds the whole schedule for a new game: one chain per player, `generations` rounds.
 * A hidden random seating order keeps the pattern unguessable.
 *
 *  - even n: Williams construction, zero repeats.
 *  - odd n with generations ≤ n − 1: cyclic partial sequencing, zero repeats.
 *  - odd n with generations = n (3, 5, 7 or 9 players playing full chains): a precomputed
 *    table with the fewest repeats found (3, 5, 5 and 6 respectively — a perfect schedule is
 *    impossible for 3, 5 and 7 players).
 */
export function freshSchedule(players: readonly string[], generations: number, rng: Rng): FreshSchedule {
  const n = players.length;
  if (generations > n) throw new Error(`generations (${generations}) cannot exceed players (${n})`);
  const seats = shuffle(players, rng);
  if (n % 2 === 0) return { rounds: cyclicRounds(seats, williamsSequence(n).slice(0, generations)), repeats: 0 };
  if (generations <= n - 1) {
    const seq = partialSequencing(n, generations, rng);
    if (seq) return { rounds: cyclicRounds(seats, seq), repeats: 0 };
  }
  const table = ODD_FULL_TABLES[n];
  if (table) {
    // Relabel chains randomly too; seats are already shuffled.
    const cols = shuffle(Array.from({ length: n }, (_, c) => c), rng);
    const rounds = table.slice(0, generations).map((row) => {
      const out: PlannedRound = {};
      cols.forEach((src, c) => (out[c] = seats[row[src]!]!));
      return out;
    });
    return { rounds, repeats: ODD_FULL_REPEATS[n] ?? 0 };
  }
  // Not reachable with the 10-generation cap (odd n ≥ 11 always has generations ≤ n − 1),
  // but kept so the generator never fails: greedy optimal-assignment planning.
  const row0: PlannedRound = {};
  seats.forEach((p, c) => (row0[c] = p));
  const chains: ChainHistory[] = seats.map((p, c) => ({ id: c, touched: [p], last: p, hasText: true, hasDrawing: false, skips: 0 }));
  const kinds: RoundKind[] = [];
  for (let r = 1; r < generations; r++) kinds.push(roundKind(r));
  const plan = planRounds({ players: seats, chains, usedPairs: [], rounds: kinds, rng, attempts: 200 });
  return { rounds: [row0, ...plan.rounds], repeats: plan.repeats };
}

/** Counts predecessor repeats and rule violations in a complete schedule (used by tests and simulations). */
export function auditSchedule(rounds: readonly PlannedRound[]): {
  doubleTouches: number;
  doubleBookings: number;
  repeats: number;
} {
  const touched = new Map<number, Set<string>>();
  const last = new Map<number, string>();
  const pairs = new Set<string>();
  let doubleTouches = 0;
  let doubleBookings = 0;
  let repeats = 0;
  for (const round of rounds) {
    const busy = new Set<string>();
    for (const [cs, p] of Object.entries(round)) {
      if (p === null) continue;
      const c = Number(cs);
      if (busy.has(p)) doubleBookings++;
      busy.add(p);
      const t = touched.get(c) ?? new Set<string>();
      if (t.has(p)) doubleTouches++;
      t.add(p);
      touched.set(c, t);
      const prev = last.get(c);
      if (prev !== undefined) {
        const k = pairKey(prev, p);
        if (pairs.has(k)) repeats++;
        pairs.add(k);
      }
      last.set(c, p);
    }
  }
  return { doubleTouches, doubleBookings, repeats };
}
