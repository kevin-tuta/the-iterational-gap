import { describe, expect, it } from "vitest";
import { backspace, cancelTyping, prunePhantoms, startTyping, turn, typeLetter, type Board, type Typing } from "./typing.js";

const hand = [{ id: 1, letter: "C" }, { id: 2, letter: "A" }, { id: 3, letter: "T" }, { id: 4, letter: "A" }, { id: 5, letter: "S" }];
const empty: Board = { layout: {}, phantoms: {} };

function type(board: Board, typing: Typing, text: string): { board: Board; typing: Typing; missing: boolean[] } {
  const missing: boolean[] = [];
  for (const letter of text) {
    const r = typeLetter(board, typing, hand, letter);
    board = r.board;
    typing = r.typing;
    missing.push(r.missing);
  }
  return { board, typing, missing };
}

describe("typing tiles onto the board", () => {
  it("lays a word from the player's tiles, across or down", () => {
    const across = type(empty, startTyping(5, 5), "CAT");
    expect(across.board.layout).toEqual({ 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 }, 3: { x: 7, y: 5 } });
    expect(across.typing.cursor).toEqual({ x: 8, y: 5, dir: "across" });
    const down = type(empty, turn(startTyping(5, 5)), "AS");
    expect(down.board.layout).toEqual({ 2: { x: 5, y: 5 }, 5: { x: 5, y: 6 } });
    expect(turn(turn(startTyping(1, 1))).cursor.dir).toBe("across");
  });

  it("a letter the player has no tile for still goes down, as a phantom", () => {
    const r = type(empty, startTyping(5, 5), "CAB");
    expect(r.missing).toEqual([false, false, true]);
    expect(r.board.phantoms).toEqual({ "7,5": "B" });
    expect(Object.keys(r.board.layout)).toHaveLength(2);
    // Both As are used up by the third one.
    expect(type(empty, startTyping(0, 0), "AAA").missing).toEqual([false, false, true]);
  });

  it("uses a matching tile already on the board and steps over others", () => {
    const start: Board = { layout: { 2: { x: 6, y: 5 } }, phantoms: {} };
    const through = type(start, startTyping(5, 5), "CAT");
    expect(through.board.layout).toEqual({ 2: { x: 6, y: 5 }, 1: { x: 5, y: 5 }, 3: { x: 7, y: 5 } });
    // Starting on a tile with its own letter builds off it.
    const off = type(start, startTyping(6, 5), "AT");
    expect(off.board.layout).toEqual({ 2: { x: 6, y: 5 }, 3: { x: 7, y: 5 } });
  });

  it("stops at the edge of the board", () => {
    const r = type(empty, startTyping(31, 0), "CA");
    expect(r.board.layout).toEqual({ 1: { x: 31, y: 0 } });
    expect(r.typing.cursor.x).toBe(32);
  });

  it("backspace takes the last square back; escape takes the whole word back", () => {
    const start: Board = { layout: { 5: { x: 6, y: 5 } }, phantoms: {} };
    const typed = type(start, startTyping(5, 5), "CSAB");
    expect(typed.board.phantoms).toEqual({ "8,5": "B" });
    const one = backspace(typed.board, typed.typing);
    expect(one.board.phantoms).toEqual({});
    expect(one.typing.cursor.x).toBe(8);
    const two = backspace(one.board, one.typing);
    expect(two.board.layout).toEqual({ 5: { x: 6, y: 5 }, 1: { x: 5, y: 5 } });
    // The S was there before the word: stepping back over it leaves it alone.
    const three = backspace(two.board, two.typing);
    expect(three.board.layout[5]).toEqual({ x: 6, y: 5 });
    expect(cancelTyping(typed.board, typed.typing)).toEqual(start);
    // Backspace stops where the word started: it never walks back onto earlier tiles.
    const done = backspace(three.board, three.typing);
    expect(done.typing.cursor).toEqual({ x: 5, y: 5, dir: "across" });
    const again = backspace(done.board, done.typing);
    expect(again).toEqual(done);
    const idle = backspace(start, startTyping(7, 5));
    expect(idle.board).toBe(start);
    expect(idle.typing.cursor).toEqual({ x: 7, y: 5, dir: "across" });
  });

  it("the first letter typed on a tile replaces it; its own letter keeps it", () => {
    const start: Board = { layout: { 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 } }, phantoms: {} };
    const swapped = type(start, startTyping(5, 5), "S");
    expect(swapped.board.layout).toEqual({ 5: { x: 5, y: 5 }, 2: { x: 6, y: 5 } });
    expect(swapped.typing.cursor.x).toBe(6);
    // Typing on carries on as usual: the A in the way is stepped over.
    expect(type(swapped.board, swapped.typing, "T").board.layout[3]).toEqual({ x: 7, y: 5 });
    expect(backspace(swapped.board, swapped.typing).board).toEqual(start);
    expect(cancelTyping(swapped.board, swapped.typing)).toEqual(start);
    const kept = type(start, startTyping(5, 5), "C");
    expect(kept.board).toBe(start);
    // No tile for the letter: the old tile still leaves, and a phantom stands in.
    const none = type(start, startTyping(5, 5), "Q");
    expect(none.missing).toEqual([true]);
    expect(none.board).toEqual({ layout: { 2: { x: 6, y: 5 } }, phantoms: { "5,5": "Q" } });
    expect(cancelTyping(none.board, none.typing)).toEqual(start);
  });

  it("a real tile on a phantom's square replaces it", () => {
    const phantoms = { "5,5": "B", "9,9": "Q" };
    expect(prunePhantoms(phantoms, { 1: { x: 5, y: 5 } })).toEqual({ "9,9": "Q" });
    expect(prunePhantoms(phantoms, {})).toBe(phantoms);
  });
});
