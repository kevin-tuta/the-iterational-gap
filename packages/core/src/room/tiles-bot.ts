import { TILES, type ClientMessageBody, type Tile, type TileCell } from "@dtg/protocol";
import { wordAt, wordCount } from "../lib/words/dictionary.js";
import { readGrid } from "../lib/words/grid.js";
import { shuffle, type Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * A testing bot's next move in the word tile game: peel when every tile is down, otherwise lay one
 * more short word across a letter already on its board, and dump a tile when nothing fits. Each move
 * is an ordinary message through the room's own handlers, so the bot plays by the real rules.
 */
export function tilesBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const t = state.tiles;
  if (!t) return null;
  const moves = (t.botMoves ??= {});
  moves[bot.id] = (moves[bot.id] ?? 0) + 1;
  const hand = t.hands[bot.id] ?? [];
  const grid = t.grids[bot.id] ?? [];
  const down = new Set(grid.map((c) => c.id));
  const loose = hand.filter((x) => !down.has(x.id));
  if (loose.length === 0) return hand.length > 0 ? { type: "tilesPeel", grid } : null;
  const next = addWord(hand, grid, loose, rng);
  if (next) return { type: "tilesGrid", grid: next };
  if (t.bunch.length >= TILES.dumpDraw) return { type: "tilesDump", tile: loose[rng.int(loose.length)]!.id };
  // Nothing fits and nothing to swap: clear the board and build it again another way.
  return grid.length > 0 ? { type: "tilesGrid", grid: [] } : null;
}

/** Longest words bots look for; short words keep the search cheap. */
const MAX_WORD = 6;
/** Board letters a bot tries to build off in one move, and layouts it checks per letter and length. */
const MAX_ANCHORS = 16;
const MAX_TRIES = 12;
/** Letters that are hard to get rid of, worst first: a bot plays these while it still has room to. */
const AWKWARD = "qjxzvkwfybhcmpg";

/** The grid with one more word on it, or null when no short word fits. */
function addWord(hand: readonly Tile[], grid: readonly TileCell[], loose: readonly Tile[], rng: Rng): TileCell[] | null {
  const letters = new Map(hand.map((x) => [x.id, x.letter.toLowerCase()]));
  const have = new Set(loose.map((x) => letters.get(x.id)));
  const awkward = [...AWKWARD].find((ch) => have.has(ch)) ?? null;
  // First a word that uses up the most awkward loose letter, then any word at all.
  for (const must of awkward ? [awkward, null] : [null]) {
    const next = grid.length === 0 ? firstWord(loose, letters, must, rng) : crossWord(grid, loose, letters, must, rng);
    if (next) return next;
  }
  return null;
}

function firstWord(loose: readonly Tile[], letters: ReadonlyMap<number, string>, must: string | null, rng: Rng): TileCell[] | null {
  for (let n = Math.min(MAX_WORD, loose.length); n >= 2; n--) {
    let cells: TileCell[] | null = null;
    findWord(n, loose, letters, null, must, rng, (use) => {
      const x0 = Math.floor(TILES.board / 2) - Math.floor(n / 2);
      cells = use.map((id, i) => ({ id, x: x0 + i, y: Math.floor(TILES.board / 2) }));
      return true;
    });
    if (cells) return cells;
  }
  return null;
}

function crossWord(grid: readonly TileCell[], loose: readonly Tile[], letters: ReadonlyMap<number, string>, must: string | null, rng: Rng): TileCell[] | null {
  const taken = new Set(grid.map((c) => `${c.x},${c.y}`));
  for (const anchor of shuffle(grid, rng).slice(0, MAX_ANCHORS)) {
    const letter = letters.get(anchor.id);
    if (!letter) continue;
    for (let n = Math.min(MAX_WORD, loose.length + 1); n >= 2; n--) {
      let tries = 0;
      let result: TileCell[] | null = null;
      findWord(n, loose, letters, letter, must, rng, (use, at) => {
        for (const [dx, dy] of rng.next() < 0.5 ? [[1, 0], [0, 1]] : [[0, 1], [1, 0]]) {
          if (++tries > MAX_TRIES) return true;
          const cells: TileCell[] = [];
          let fits = true;
          for (let i = 0, k = 0; i < n; i++) {
            if (i === at) continue;
            const x = anchor.x + (i - at) * dx!;
            const y = anchor.y + (i - at) * dy!;
            if (x < 0 || y < 0 || x >= TILES.board || y >= TILES.board || taken.has(`${x},${y}`)) {
              fits = false;
              break;
            }
            cells.push({ id: use[k++]!, x, y });
          }
          if (!fits) continue;
          const candidate = [...grid, ...cells];
          const report = readGrid(candidate.map((c) => ({ ...c, letter: letters.get(c.id) ?? "?" })));
          if (report.groups.length === 1 && report.words.every((w) => w.valid)) {
            result = candidate;
            return true;
          }
        }
        return false;
      });
      if (result) return result;
    }
  }
  return null;
}

const A = 97;

/**
 * Looks through the n-letter words, from a random place in the list, for ones the loose tiles can spell
 * (with `anchor`, a letter already on the board, standing in for one of its letters, and using a loose
 * `must` letter when one is asked for). `accept` is offered each find, with the tiles to use in order and
 * where the anchor falls, and stops the search by returning true.
 */
function findWord(
  n: number,
  loose: readonly Tile[],
  letters: ReadonlyMap<number, string>,
  anchor: string | null,
  must: string | null,
  rng: Rng,
  accept: (use: number[], anchorAt: number) => boolean,
): void {
  const total = wordCount(n);
  if (total === 0) return;
  const have = new Array<number>(26).fill(0);
  for (const x of loose) have[(letters.get(x.id) ?? "a").charCodeAt(0) - A]!++;
  const need = new Array<number>(26).fill(0);
  const start = rng.int(total);
  for (let k = 0; k < total; k++) {
    const word = wordAt(n, (start + k) % total);
    if (must !== null && !word.includes(must)) continue;
    if (anchor !== null && !word.includes(anchor)) continue;
    for (let at = anchor === null ? -1 : word.indexOf(anchor); at < n; at = anchor === null ? n : nextIndex(word, anchor, at)) {
      need.fill(0);
      let ok = true;
      for (let i = 0; i < n && ok; i++) {
        if (i === at) continue;
        const c = word.charCodeAt(i) - A;
        if (++need[c]! > have[c]!) ok = false;
      }
      if (!ok || (must !== null && need[must.charCodeAt(0) - A] === 0)) continue;
      const free = loose.slice();
      const use: number[] = [];
      for (let i = 0; i < n; i++) {
        if (i === at) continue;
        use.push(free.splice(free.findIndex((x) => letters.get(x.id) === word[i]), 1)[0]!.id);
      }
      if (accept(use, at)) return;
    }
  }
}

/** The next place `ch` appears in `word` after `from`, or past the end. */
function nextIndex(word: string, ch: string, from: number): number {
  const i = word.indexOf(ch, from + 1);
  return i < 0 ? word.length : i;
}
