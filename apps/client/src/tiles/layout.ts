import type { Tile, TileCell } from "@dtg/protocol";

/** Where a player has put their tiles: tile id → square. Tiles not listed are still in the rack. */
export type Layout = Readonly<Record<number, { x: number; y: number }>>;

export function layoutFromGrid(grid: readonly TileCell[]): Layout {
  return Object.fromEntries(grid.map((c) => [c.id, { x: c.x, y: c.y }]));
}

/** The layout as the room wants it, with only tiles this player still holds. */
export function gridFromLayout(layout: Layout, hand: readonly Tile[]): TileCell[] {
  return hand.flatMap((t) => {
    const at = layout[t.id];
    return at ? [{ id: t.id, x: at.x, y: at.y }] : [];
  });
}

export function tileAt(layout: Layout, x: number, y: number): number | null {
  for (const [id, at] of Object.entries(layout)) if (at.x === x && at.y === y) return Number(id);
  return null;
}

/**
 * Puts a tile on a square. A tile already there swaps places with it: onto the square the moved tile
 * came from, or back to the rack if it came from the rack.
 */
export function placeTile(layout: Layout, id: number, x: number, y: number): Layout {
  const from = layout[id];
  const there = tileAt(layout, x, y);
  if (there === id) return layout;
  const next: Record<number, { x: number; y: number }> = { ...layout, [id]: { x, y } };
  if (there !== null) {
    if (from) next[there] = from;
    else delete next[there];
  }
  return next;
}

export function liftTile(layout: Layout, id: number): Layout {
  if (!(id in layout)) return layout;
  const next: Record<number, { x: number; y: number }> = { ...layout };
  delete next[id];
  return next;
}

/** Drops squares for tiles the player no longer holds (dumped). */
export function keepHeld(layout: Layout, hand: readonly Tile[]): Layout {
  const held = new Set(hand.map((t) => t.id));
  const ids = Object.keys(layout).map(Number);
  if (ids.every((id) => held.has(id))) return layout;
  return Object.fromEntries(ids.filter((id) => held.has(id)).map((id) => [id, layout[id]!]));
}

/** A run of two or more letters on a board, across or down, in reading order. */
export interface Run {
  text: string;
  ids: number[];
  down: boolean;
}

/** Every run of two or more letters on a board. */
export function runsOf(grid: readonly TileCell[], hand: readonly Tile[]): Run[] {
  const letters = new Map(hand.map((t) => [t.id, t.letter]));
  const at = new Map(grid.map((c) => [`${c.x},${c.y}`, c]));
  const runs: Run[] = [];
  for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    for (const c of grid) {
      if (at.has(`${c.x - dx},${c.y - dy}`)) continue;
      const run: TileCell[] = [];
      for (let n: TileCell | undefined = c; n; n = at.get(`${n.x + dx},${n.y + dy}`)) run.push(n);
      if (run.length >= 2) runs.push({ text: run.map((r) => letters.get(r.id) ?? "").join(""), ids: run.map((r) => r.id), down: dy === 1 });
    }
  }
  return runs;
}

/**
 * Ids of the tiles in any run that spells one of `words`. The room says which runs aren't words; this
 * finds them on the board to mark them.
 */
export function tilesInWords(grid: readonly TileCell[], hand: readonly Tile[], words: readonly string[]): Set<number> {
  return unknownWords(grid, hand, words).tiles;
}

/**
 * The runs that spell one of `words` (the ones the room doesn't know): every tile in them, and for each
 * run the tile that carries its question mark: the right-most of a word across, the top-most of a word down.
 */
export function unknownWords(grid: readonly TileCell[], hand: readonly Tile[], words: readonly string[]): { tiles: Set<number>; flags: Set<number> } {
  const wanted = new Set(words);
  const tiles = new Set<number>();
  const flags = new Set<number>();
  if (wanted.size === 0) return { tiles, flags };
  for (const run of runsOf(grid, hand)) {
    if (!wanted.has(run.text)) continue;
    run.ids.forEach((id) => tiles.add(id));
    flags.add(run.down ? run.ids[0]! : run.ids.at(-1)!);
  }
  return { tiles, flags };
}

/** The tiles in line with the one on a square, across or down: the word it is part of that way (just itself when it stands alone). */
export function wordAt(layout: Layout, x: number, y: number, down: boolean): number[] {
  if (tileAt(layout, x, y) === null) return [];
  const [dx, dy] = down ? [0, 1] : [1, 0];
  let sx = x;
  let sy = y;
  while (tileAt(layout, sx - dx, sy - dy) !== null) {
    sx -= dx;
    sy -= dy;
  }
  const ids: number[] = [];
  for (let id = tileAt(layout, sx, sy); id !== null; id = tileAt(layout, sx, sy)) {
    ids.push(id);
    sx += dx;
    sy += dy;
  }
  return ids;
}

/** The tiles of a word that belong to it alone: a letter that another word crosses stays where it is. */
export function ownTiles(layout: Layout, ids: readonly number[], down: boolean): number[] {
  if (ids.length < 2) return ids.slice();
  const [dx, dy] = down ? [1, 0] : [0, 1];
  return ids.filter((id) => {
    const at = layout[id];
    return !!at && tileAt(layout, at.x - dx, at.y - dy) === null && tileAt(layout, at.x + dx, at.y + dy) === null;
  });
}

/** Lifts several tiles back to the rack. */
export function liftTiles(layout: Layout, ids: readonly number[]): Layout {
  return ids.reduce(liftTile, layout);
}

/**
 * Slides several tiles by the same number of squares. Null when one would leave the board (`size` squares
 * a side) or land on a tile that isn't moving with them.
 */
export function shiftTiles(layout: Layout, ids: readonly number[], dx: number, dy: number, size: number): Layout | null {
  if (dx === 0 && dy === 0) return layout;
  const moving = new Set(ids);
  const next: Record<number, { x: number; y: number }> = { ...layout };
  for (const id of ids) {
    const at = layout[id];
    if (!at) continue;
    const x = at.x + dx;
    const y = at.y + dy;
    if (x < 0 || y < 0 || x >= size || y >= size) return null;
    const there = tileAt(layout, x, y);
    if (there !== null && !moving.has(there)) return null;
    next[id] = { x, y };
  }
  return next;
}

/** The smallest rectangle around the tiles on a board, or null for an empty one. */
export function bounds(grid: readonly TileCell[]): { x: number; y: number; w: number; h: number } | null {
  if (grid.length === 0) return null;
  const xs = grid.map((c) => c.x);
  const ys = grid.map((c) => c.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
}
