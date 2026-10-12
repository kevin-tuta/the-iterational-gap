import { TILES, type Tile } from "@dtg/protocol";
import { liftTile, liftTiles, placeTile, shiftTiles, tileAt, type Layout } from "./layout.js";

export type Direction = "across" | "down";

/** The square typed letters go to next, and which way the word runs. */
export interface Cursor {
  x: number;
  y: number;
  dir: Direction;
}

/** Letters typed that the player has no tile for, by square ("x,y"). They show on the board but are not tiles. */
export type Phantoms = Readonly<Record<string, string>>;

/**
 * One square the cursor moved over while typing: a tile put down, a phantom letter, a tile that was already
 * there, or a tile that was swapped out (`old`) for another (`id`, or a phantom when it is null).
 */
export type Entry =
  | { kind: "tile"; id: number }
  | { kind: "phantom"; key: string }
  | { kind: "over" }
  | { kind: "swap"; id: number | null; old: number; x: number; y: number };

/** The word being typed: where the cursor is and what has gone down since typing started there. */
export interface Typing {
  cursor: Cursor;
  run: readonly Entry[];
}

export interface Board {
  layout: Layout;
  phantoms: Phantoms;
}

export const squareKey = (x: number, y: number): string => `${x},${y}`;
const onBoard = (x: number, y: number, size: number): boolean => x >= 0 && y >= 0 && x < size && y < size;
const step = (c: Cursor, by: number): Cursor => (c.dir === "across" ? { ...c, x: c.x + by } : { ...c, y: c.y + by });

export const startTyping = (x: number, y: number, dir: Direction = "across"): Typing => ({ cursor: { x, y, dir }, run: [] });
export const turn = (t: Typing): Typing => ({ ...t, cursor: { ...t.cursor, dir: t.cursor.dir === "across" ? "down" : "across" } });

function without(phantoms: Phantoms, key: string): Phantoms {
  if (!(key in phantoms)) return phantoms;
  const next = { ...phantoms };
  delete next[key];
  return next;
}

/**
 * Types one letter at the cursor, over whatever is there. A tile with this very letter is kept as it
 * stands. Any other tile is replaced: it goes back to the player's tiles and the typed letter takes its
 * square, so a word can be typed straight over another (DUDS becomes DUDES by typing DUDES from its D).
 * The letter comes from the player's loose tiles, the one just sent back included; with none to spare
 * it still goes down, as a phantom (`missing`). Nothing happens when the word would run off the board
 * (`size` squares a side).
 */
export function typeLetter(board: Board, typing: Typing, hand: readonly Tile[], letter: string, size: number = TILES.board): { board: Board; typing: Typing; missing: boolean } {
  const { cursor } = typing;
  if (!onBoard(cursor.x, cursor.y, size)) return { board, typing, missing: false };
  const run = typing.run.slice();
  const key = squareKey(cursor.x, cursor.y);
  const there = tileAt(board.layout, cursor.x, cursor.y);
  const moved = step(cursor, 1);
  if (there !== null) {
    if (hand.find((t) => t.id === there)?.letter === letter) {
      run.push({ kind: "over" });
      return { board, typing: { cursor: moved, run }, missing: false };
    }
    const lifted = liftTile(board.layout, there);
    const spare = hand.find((t) => t.letter === letter && !(t.id in lifted));
    run.push({ kind: "swap", id: spare?.id ?? null, old: there, x: cursor.x, y: cursor.y });
    const next: Board = spare ? { layout: placeTile(lifted, spare.id, cursor.x, cursor.y), phantoms: board.phantoms } : { layout: lifted, phantoms: { ...board.phantoms, [key]: letter } };
    return { board: next, typing: { cursor: moved, run }, missing: !spare };
  }
  const spare = hand.find((t) => t.letter === letter && !(t.id in board.layout));
  if (spare) {
    run.push({ kind: "tile", id: spare.id });
    return { board: { layout: placeTile(board.layout, spare.id, cursor.x, cursor.y), phantoms: without(board.phantoms, key) }, typing: { cursor: moved, run }, missing: false };
  }
  run.push({ kind: "phantom", key });
  return { board: { layout: board.layout, phantoms: { ...board.phantoms, [key]: letter } }, typing: { cursor: moved, run }, missing: true };
}

/** A square's coordinates from its key. */
const squareOf = (key: string): { x: number; y: number } => {
  const [x, y] = key.split(",").map(Number) as [number, number];
  return { x, y };
};

/**
 * Fills phantoms from the player's loose tiles: wherever a letter is missing and a tile with that letter
 * is now spare (sent back from the board, or just drawn), the tile goes there. Oldest phantom first.
 */
export function fillPhantoms(board: Board, hand: readonly Tile[]): Board {
  let { layout, phantoms } = board;
  for (const [key, letter] of Object.entries(board.phantoms)) {
    const { x, y } = squareOf(key);
    if (tileAt(layout, x, y) === null) {
      const spare = hand.find((t) => t.letter === letter && !(t.id in layout));
      if (!spare) continue;
      layout = placeTile(layout, spare.id, x, y);
    }
    phantoms = without(phantoms, key);
  }
  return layout === board.layout && phantoms === board.phantoms ? board : { layout, phantoms };
}

/** A group picked on the board: tiles, and the squares of missing (red) letters picked with them. */
export interface Group {
  ids: readonly number[];
  keys: readonly string[];
}

/** The missing letters inside a rectangle of squares (corners in any order), by square key. */
export function phantomsIn(phantoms: Phantoms, a: { x: number; y: number }, b: { x: number; y: number }): string[] {
  return Object.keys(phantoms).filter((key) => {
    const { x, y } = squareOf(key);
    return x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x) && y >= Math.min(a.y, b.y) && y <= Math.max(a.y, b.y);
  });
}

/** Sends a group's tiles back to the player's tiles and takes its missing letters off the board. */
export function clearGroup(board: Board, group: Group): Board {
  const gone = new Set(group.keys);
  return { layout: liftTiles(board.layout, group.ids), phantoms: Object.fromEntries(Object.entries(board.phantoms).filter(([k]) => !gone.has(k))) };
}

/**
 * Slides a group by the same number of squares, missing letters and all. Null when any of it would leave
 * the board (`size` squares a side) or land on a letter that isn't moving with it.
 */
export function shiftGroup(board: Board, group: Group, dx: number, dy: number, size: number): { board: Board; group: Group } | null {
  if (dx === 0 && dy === 0) return { board, group };
  const layout = shiftTiles(board.layout, group.ids, dx, dy, size);
  if (!layout) return null;
  const moving = new Set(group.keys);
  const stays = (key: string): boolean => key in board.phantoms && !moving.has(key);
  for (const id of group.ids) {
    const at = layout[id];
    if (at && stays(squareKey(at.x, at.y))) return null;
  }
  const phantoms: Record<string, string> = Object.fromEntries(Object.entries(board.phantoms).filter(([k]) => !moving.has(k)));
  const keys: string[] = [];
  for (const key of group.keys) {
    const from = squareOf(key);
    const x = from.x + dx;
    const y = from.y + dy;
    const to = squareKey(x, y);
    if (!onBoard(x, y, size) || tileAt(layout, x, y) !== null || stays(to)) return null;
    phantoms[to] = board.phantoms[key]!;
    keys.push(to);
  }
  return { board: { layout, phantoms }, group: { ids: group.ids, keys } };
}

function undo(board: Board, entry: Entry): Board {
  if (entry.kind === "tile") return { ...board, layout: liftTile(board.layout, entry.id) };
  if (entry.kind === "phantom") {
    // A phantom that has since been filled by a real tile takes that tile off with it.
    const { x, y } = squareOf(entry.key);
    const filled = tileAt(board.layout, x, y);
    return { layout: filled === null ? board.layout : liftTile(board.layout, filled), phantoms: without(board.phantoms, entry.key) };
  }
  if (entry.kind === "swap") {
    const cleared = entry.id === null ? board.layout : liftTile(board.layout, entry.id);
    return { layout: placeTile(cleared, entry.old, entry.x, entry.y), phantoms: without(board.phantoms, squareKey(entry.x, entry.y)) };
  }
  return board;
}

/**
 * Takes back the last square typed (the tile returns to the player's tiles). It stops at the start of the
 * word being typed: with nothing typed, nothing happens, so it never eats into tiles that were there before.
 */
export function backspace(board: Board, typing: Typing): { board: Board; typing: Typing } {
  const last = typing.run.at(-1);
  if (!last) return { board, typing };
  return { board: undo(board, last), typing: { cursor: step(typing.cursor, -1), run: typing.run.slice(0, -1) } };
}

/** Cancels the word being typed: every tile it put down goes back to the player's tiles and its phantoms go. */
export function cancelTyping(board: Board, typing: Typing): Board {
  // Newest first: a tile sent back by one letter may have been put down again by a later one.
  return typing.run.reduceRight(undo, board);
}

/** Phantoms that can stay: a square that now holds a real tile loses its phantom. */
export function prunePhantoms(phantoms: Phantoms, layout: Layout): Phantoms {
  const taken = new Set(Object.values(layout).map((at) => squareKey(at.x, at.y)));
  const keys = Object.keys(phantoms);
  if (keys.every((k) => !taken.has(k))) return phantoms;
  return Object.fromEntries(keys.filter((k) => !taken.has(k)).map((k) => [k, phantoms[k]!]));
}
