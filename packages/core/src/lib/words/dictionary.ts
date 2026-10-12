import { WORDS } from "./enable.js";

/** True when `word` (any case) is in the word list. A binary search over that length's words, so nothing is built first. */
export function isWord(word: string): boolean {
  const w = word.toLowerCase();
  const n = w.length;
  const all = WORDS[n];
  if (!all) return false;
  let lo = 0;
  let hi = all.length / n - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const found = all.slice(mid * n, mid * n + n);
    if (found === w) return true;
    if (found < w) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

/** How many words there are of this length, and the i-th of them (in order). For bots looking for something to play. */
export function wordCount(length: number): number {
  const all = WORDS[length];
  return all ? all.length / length : 0;
}
export function wordAt(length: number, i: number): string {
  return WORDS[length]!.slice(i * length, i * length + length);
}
