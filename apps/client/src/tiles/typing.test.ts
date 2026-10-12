import { describe, expect, it } from "vitest";
import { backspace, cancelTyping, clearGroup, fillPhantoms, phantomsIn, prunePhantoms, shiftGroup, startTyping, turn, typeLetter, type Board, type Typing } from "./typing.js";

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

  it("keeps a matching tile already on the board", () => {
    const start: Board = { layout: { 2: { x: 6, y: 5 } }, phantoms: {} };
    const through = type(start, startTyping(5, 5), "CAT");
    expect(through.board.layout).toEqual({ 2: { x: 6, y: 5 }, 1: { x: 5, y: 5 }, 3: { x: 7, y: 5 } });
    // Starting on a tile with its own letter builds off it.
    const off = type(start, startTyping(6, 5), "AT");
    expect(off.board.layout).toEqual({ 2: { x: 6, y: 5 }, 3: { x: 7, y: 5 } });
  });

  it("stops at the edge of the board, however big the board is", () => {
    const r = type(empty, startTyping(31, 0), "CA");
    expect(r.board.layout).toEqual({ 1: { x: 31, y: 0 } });
    expect(r.typing.cursor.x).toBe(32);
    const open = typeLetter(r.board, r.typing, hand, "A", 512);
    expect(open.board.layout[2]).toEqual({ x: 32, y: 0 });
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

  it("a letter typed on a tile replaces it; its own letter keeps it", () => {
    const start: Board = { layout: { 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 } }, phantoms: {} };
    const swapped = type(start, startTyping(5, 5), "S");
    expect(swapped.board.layout).toEqual({ 5: { x: 5, y: 5 }, 2: { x: 6, y: 5 } });
    expect(swapped.typing.cursor.x).toBe(6);
    // Typing on writes over the next tile too: the A goes back and the T takes its square.
    const on = type(swapped.board, swapped.typing, "T");
    expect(on.board.layout).toEqual({ 5: { x: 5, y: 5 }, 3: { x: 6, y: 5 } });
    expect(backspace(on.board, on.typing).board).toEqual(swapped.board);
    expect(cancelTyping(on.board, on.typing)).toEqual(start);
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

  it("typing over a word changes it: DUDS becomes DUDES", () => {
    const tiles = [{ id: 1, letter: "D" }, { id: 2, letter: "U" }, { id: 3, letter: "D" }, { id: 4, letter: "S" }, { id: 5, letter: "E" }, { id: 6, letter: "X" }];
    const duds: Board = { layout: { 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 }, 3: { x: 7, y: 5 }, 4: { x: 8, y: 5 } }, phantoms: {} };
    let board = duds;
    let typing = startTyping(5, 5);
    for (const letter of "DUDES") ({ board, typing } = typeLetter(board, typing, tiles, letter));
    // The E takes the S's square, and the S it sent back goes on the end.
    expect(board).toEqual({ layout: { 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 }, 3: { x: 7, y: 5 }, 5: { x: 8, y: 5 }, 4: { x: 9, y: 5 } }, phantoms: {} });
    expect(cancelTyping(board, typing)).toEqual(duds);
    // Without an E to hand the S still leaves, a red E stands in, and the S still goes on the end.
    const noE = tiles.filter((t) => t.letter !== "E");
    board = duds;
    typing = startTyping(5, 5);
    for (const letter of "DUDES") ({ board, typing } = typeLetter(board, typing, noE, letter));
    expect(board).toEqual({ layout: { 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 }, 3: { x: 7, y: 5 }, 4: { x: 9, y: 5 } }, phantoms: { "8,5": "E" } });
  });

  it("fills missing letters from tiles that come free, oldest first", () => {
    const waiting: Board = { layout: { 1: { x: 5, y: 5 } }, phantoms: { "6,5": "A", "9,9": "A", "2,2": "Q", "3,3": "A" } };
    const filled = fillPhantoms(waiting, hand);
    // Two As to spare: the first two squares waiting for one get them; the Q and the last A stay red.
    expect(filled).toEqual({ layout: { 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 }, 4: { x: 9, y: 9 } }, phantoms: { "2,2": "Q", "3,3": "A" } });
    expect(fillPhantoms(filled, hand)).toBe(filled);
    expect(fillPhantoms(empty, hand)).toBe(empty);
    // A red letter under a real tile simply goes.
    expect(fillPhantoms({ layout: { 1: { x: 5, y: 5 } }, phantoms: { "5,5": "Z" } }, hand)).toEqual({ layout: { 1: { x: 5, y: 5 } }, phantoms: {} });
  });

  it("taking back a letter that was typed red, and has since been filled, takes the tile off too", () => {
    const few = [{ id: 1, letter: "C" }];
    const typed = typeLetter(empty, startTyping(5, 5), few, "B");
    expect(typed.board.phantoms).toEqual({ "5,5": "B" });
    const drawn = fillPhantoms(typed.board, [...few, { id: 9, letter: "B" }]);
    expect(drawn).toEqual({ layout: { 9: { x: 5, y: 5 } }, phantoms: {} });
    expect(backspace(drawn, typed.typing).board).toEqual(empty);
  });

  it("a real tile on a phantom's square replaces it", () => {
    const phantoms = { "5,5": "B", "9,9": "Q" };
    expect(prunePhantoms(phantoms, { 1: { x: 5, y: 5 } })).toEqual({ "9,9": "Q" });
    expect(prunePhantoms(phantoms, {})).toBe(phantoms);
  });
});

describe("a picked group of tiles", () => {
  const board: Board = { layout: { 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 }, 3: { x: 9, y: 9 } }, phantoms: { "7,5": "B", "20,20": "Q" } };

  it("finds the missing letters inside a rectangle, whichever way it was dragged", () => {
    expect(phantomsIn(board.phantoms, { x: 8, y: 6 }, { x: 4, y: 4 })).toEqual(["7,5"]);
    expect(phantomsIn(board.phantoms, { x: 0, y: 0 }, { x: 3, y: 3 })).toEqual([]);
  });

  it("goes back to the player's tiles in one go, red letters and all", () => {
    expect(clearGroup(board, { ids: [1, 2], keys: ["7,5"] })).toEqual({ layout: { 3: { x: 9, y: 9 } }, phantoms: { "20,20": "Q" } });
  });

  it("moves as one, taking its red letters along", () => {
    const moved = shiftGroup(board, { ids: [1, 2], keys: ["7,5"] }, 2, 3, 32)!;
    expect(moved.board).toEqual({ layout: { 1: { x: 7, y: 8 }, 2: { x: 8, y: 8 }, 3: { x: 9, y: 9 } }, phantoms: { "9,8": "B", "20,20": "Q" } });
    expect(moved.group).toEqual({ ids: [1, 2], keys: ["9,8"] });
    // One square along: each lands where its neighbour was, which is fine since they all move.
    expect(shiftGroup(board, { ids: [1, 2], keys: ["7,5"] }, 1, 0, 32)!.board.phantoms).toEqual({ "8,5": "B", "20,20": "Q" });
    expect(shiftGroup(board, { ids: [1], keys: [] }, 0, 0, 32)!.board).toBe(board);
  });

  it("won't move onto a letter that stays behind, or off the board", () => {
    expect(shiftGroup(board, { ids: [1, 2], keys: ["7,5"] }, 2, 4, 32)).toBeNull(); // the red B onto tile 3
    expect(shiftGroup(board, { ids: [1], keys: [] }, 1, 0, 32)).toBeNull(); // onto tile 2
    expect(shiftGroup(board, { ids: [3], keys: [] }, 11, 11, 32)).toBeNull(); // onto the red Q
    expect(shiftGroup(board, { ids: [1, 2], keys: ["7,5"] }, -6, 0, 32)).toBeNull();
    expect(shiftGroup(board, { ids: [], keys: ["20,20"] }, 12, 0, 32)).toBeNull();
  });
});
