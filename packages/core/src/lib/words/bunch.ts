import type { Rng } from "../../shared/rng.js";
import { shuffle } from "../../shared/rng.js";

/** The 144 tiles of one set, as in the tabletop game. */
const SET: Record<string, number> = {
  A: 13, B: 3, C: 3, D: 6, E: 18, F: 3, G: 4, H: 3, I: 12, J: 2, K: 2, L: 5, M: 3,
  N: 8, O: 11, P: 3, Q: 2, R: 9, S: 6, T: 9, U: 6, V: 3, W: 3, X: 2, Y: 3, Z: 2,
};
const SET_LETTERS: readonly string[] = Object.entries(SET).flatMap(([letter, n]) => Array.from({ length: n }, () => letter));
export const SET_SIZE = SET_LETTERS.length;

/** `count` letters, shuffled, from as many whole sets as it takes: the bunch a game draws from. */
export function drawBunch(count: number, rng: Rng): string[] {
  const sets = Math.max(1, Math.ceil(count / SET_SIZE));
  const all: string[] = [];
  for (let i = 0; i < sets; i++) all.push(...SET_LETTERS);
  return shuffle(all, rng).slice(0, count);
}
