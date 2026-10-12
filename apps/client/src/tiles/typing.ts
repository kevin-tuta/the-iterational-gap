import { TILES, type Tile } from "@dtg/protocol";
import { liftTile, placeTile, tileAt, type Layout } from "./layout.js";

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
const onBoard = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < TILES.board && y < TILES.board;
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
 * Types one letter at the cursor. Tiles already on the board in the way are stepped over, and one with
 * this very letter is used as it stands. On an empty square, a tile with the letter comes from the
 * player's loose tiles; with none to spare the letter still goes down, as a phantom (`missing`).
 * Nothing happens when the word would run off the board.
 *
 * The first letter typed with the cursor resting on a tile replaces that tile: it goes back to the
 * player's tiles and the typed letter takes its square (typing the tile's own letter keeps it).
 */
export function typeLetter(board: Board, typing: Typing, hand: readonly Tile[], letter: string): { board: Board; typing: Typing; missing: boolean } {
  const letters = new Map(hand.map((t) => [t.id, t.letter]));
  let cursor = typing.cursor;
  const run = typing.run.slice();
  const resting = run.length === 0 && onBoard(cursor.x, cursor.y) ? tileAt(board.layout, cursor.x, cursor.y) : null;
  if (resting !== null && letters.get(resting) !== letter) {
    const key = squareKey(cursor.x, cursor.y);
    const lifted = liftTile(board.layout, resting);
    const spare = hand.find((t) => t.letter === letter && !(t.id in lifted));
    run.push({ kind: "swap", id: spare?.id ?? null, old: resting, x: cursor.x, y: cursor.y });
    const next: Board = spare ? { layout: placeTile(lifted, spare.id, cursor.x, cursor.y), phantoms: board.phantoms } : { layout: lifted, phantoms: { ...board.phantoms, [key]: letter } };
    return { board: next, typing: { cursor: step(cursor, 1), run }, missing: !spare };
  }
  for (;;) {
    if (!onBoard(cursor.x, cursor.y)) return { board, typing, missing: false };
    const there = tileAt(board.layout, cursor.x, cursor.y);
    if (there === null) break;
    run.push({ kind: "over" });
    cursor = step(cursor, 1);
    if (letters.get(there) === letter) return { board, typing: { cursor, run }, missing: false };
  }
  const key = squareKey(cursor.x, cursor.y);
  const spare = hand.find((t) => t.letter === letter && !(t.id in board.layout));
  if (spare) {
    run.push({ kind: "tile", id: spare.id });
    return { board: { layout: placeTile(board.layout, spare.id, cursor.x, cursor.y), phantoms: without(board.phantoms, key) }, typing: { cursor: step(cursor, 1), run }, missing: false };
  }
  run.push({ kind: "phantom", key });
  return { board: { layout: board.layout, phantoms: { ...board.phantoms, [key]: letter } }, typing: { cursor: step(cursor, 1), run }, missing: true };
}

function undo(board: Board, entry: Entry): Board {
  if (entry.kind === "tile") return { ...board, layout: liftTile(board.layout, entry.id) };
  if (entry.kind === "phantom") return { ...board, phantoms: without(board.phantoms, entry.key) };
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
  return typing.run.reduce(undo, board);
}

/** Phantoms that can stay: a square that now holds a real tile loses its phantom. */
export function prunePhantoms(phantoms: Phantoms, layout: Layout): Phantoms {
  const taken = new Set(Object.values(layout).map((at) => squareKey(at.x, at.y)));
  const keys = Object.keys(phantoms);
  if (keys.every((k) => !taken.has(k))) return phantoms;
  return Object.fromEntries(keys.filter((k) => !taken.has(k)).map((k) => [k, phantoms[k]!]));
}
