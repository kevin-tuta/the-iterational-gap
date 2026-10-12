import { isWord } from "./dictionary.js";

/** A letter on a board. */
export interface Placed {
  id: number;
  letter: string;
  x: number;
  y: number;
}

export interface GridWord {
  text: string;
  /** Ids of the tiles that spell it, in reading order. */
  tiles: number[];
  valid: boolean;
}

export interface GridReport {
  /** Every run of two or more letters, across and down. */
  words: GridWord[];
  /** Groups of tiles that touch (side to side or top to bottom), biggest first. */
  groups: number[][];
  /** Tiles that count: in the biggest group, and only in real words. */
  good: number[];
}

const key = (x: number, y: number): string => `${x},${y}`;

/**
 * Reads a board the way the tabletop game is judged: every run of letters across and down must be a
 * word, and all the tiles must join up into one grid. Two tiles on one cell are never good.
 */
export function readGrid(placed: readonly Placed[]): GridReport {
  const at = new Map<string, Placed>();
  const clash = new Set<number>();
  for (const p of placed) {
    const k = key(p.x, p.y);
    const there = at.get(k);
    if (there) {
      clash.add(there.id);
      clash.add(p.id);
    } else at.set(k, p);
  }

  const words: GridWord[] = [];
  for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    for (const p of at.values()) {
      if (at.has(key(p.x - dx, p.y - dy))) continue; // not the start of a run
      const run: Placed[] = [];
      for (let c: Placed | undefined = p; c; c = at.get(key(c.x + dx, c.y + dy))) run.push(c);
      if (run.length < 2) continue;
      const text = run.map((c) => c.letter).join("");
      words.push({ text, tiles: run.map((c) => c.id), valid: isWord(text) });
    }
  }

  const seen = new Set<number>();
  const groups: number[][] = [];
  for (const start of at.values()) {
    if (seen.has(start.id)) continue;
    const group: number[] = [];
    const todo = [start];
    seen.add(start.id);
    while (todo.length) {
      const c = todo.pop()!;
      group.push(c.id);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const n = at.get(key(c.x + dx, c.y + dy));
        if (n && !seen.has(n.id)) {
          seen.add(n.id);
          todo.push(n);
        }
      }
    }
    groups.push(group);
  }
  groups.sort((a, b) => b.length - a.length);

  const inBad = new Set<number>(clash);
  const inWord = new Set<number>();
  for (const w of words) for (const id of w.tiles) (w.valid ? inWord : inBad).add(id);
  const good = (groups[0] ?? []).filter((id) => inWord.has(id) && !inBad.has(id));
  return { words, groups, good };
}
