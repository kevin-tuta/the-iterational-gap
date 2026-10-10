/**
 * Precomputed full-length schedules for odd player counts where every player touches every
 * chain (generations = players). A perfect schedule (a row-complete Latin square) does not
 * exist for 3, 5 or 7 players, so these are the best found by scripts/search-odd-squares.mjs
 * and a randomized search; rows are rounds, columns are chains, values are seat numbers.
 * Seats and chains are randomly relabelled per game, which keeps the repeat count but hides
 * the pattern.
 */
export const ODD_FULL_TABLES: Readonly<Record<number, readonly (readonly number[])[]>> = {
  // 3 players: 3 repeated predecessor pairs out of 6
  3: [
    [2, 0, 1],
    [1, 2, 0],
    [0, 1, 2],
  ],
  // 5 players: 5 repeated predecessor pairs out of 20
  5: [
    [4, 3, 0, 1, 2],
    [3, 1, 2, 0, 4],
    [0, 2, 1, 4, 3],
    [1, 4, 3, 2, 0],
    [2, 0, 4, 3, 1],
  ],
  // 7 players: 5 repeated predecessor pairs out of 42
  7: [
    [0, 4, 6, 5, 1, 2, 3],
    [1, 3, 5, 6, 2, 0, 4],
    [3, 0, 2, 4, 5, 6, 1],
    [6, 2, 3, 0, 4, 1, 5],
    [2, 5, 1, 3, 6, 4, 0],
    [4, 1, 0, 2, 3, 5, 6],
    [5, 6, 4, 1, 0, 3, 2],
  ],
  // 9 players: 6 repeated predecessor pairs out of 72
  9: [
    [2, 7, 6, 0, 1, 4, 3, 5, 8],
    [3, 4, 8, 7, 6, 5, 1, 0, 2],
    [4, 2, 5, 6, 7, 1, 8, 3, 0],
    [1, 5, 4, 2, 8, 3, 0, 7, 6],
    [0, 8, 7, 1, 3, 6, 4, 2, 5],
    [8, 1, 3, 5, 2, 0, 6, 4, 7],
    [7, 6, 0, 3, 4, 2, 5, 8, 1],
    [5, 3, 1, 8, 0, 7, 2, 6, 4],
    [6, 0, 2, 4, 5, 8, 7, 1, 3],
  ],
};

/** Repeats each table contains (kept in sync by the tests). */
export const ODD_FULL_REPEATS: Readonly<Record<number, number>> = { 3: 3, 5: 5, 7: 5, 9: 6 };
