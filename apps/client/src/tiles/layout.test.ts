import { describe, expect, it } from "vitest";
import { isCrossed, lineAt, tilesIn, boardWindow, bounds, gridFromLayout, keepHeld, layoutFromGrid, liftTile, liftTiles, ownTiles, placeTile, shiftTiles, tileAt, tilesInWords, unknownWords, wordAt } from "./layout.js";

const hand = [{ id: 1, letter: "C" }, { id: 2, letter: "A" }, { id: 3, letter: "T" }, { id: 4, letter: "X" }];

describe("tile layout", () => {
  it("places, moves and lifts tiles", () => {
    let l = placeTile({}, 1, 5, 5);
    l = placeTile(l, 2, 6, 5);
    expect(tileAt(l, 6, 5)).toBe(2);
    l = placeTile(l, 1, 9, 9);
    expect(tileAt(l, 5, 5)).toBeNull();
    expect(liftTile(l, 1)).toEqual({ 2: { x: 6, y: 5 } });
    expect(liftTile(l, 77)).toBe(l);
  });

  it("dropping on a taken square swaps board tiles, or sends the other back to the rack", () => {
    const l = placeTile(placeTile({}, 1, 5, 5), 2, 6, 5);
    expect(placeTile(l, 1, 6, 5)).toEqual({ 1: { x: 6, y: 5 }, 2: { x: 5, y: 5 } });
    expect(placeTile(l, 3, 6, 5)).toEqual({ 1: { x: 5, y: 5 }, 3: { x: 6, y: 5 } });
    expect(placeTile(l, 1, 5, 5)).toBe(l);
  });

  it("round-trips through the room's grid and forgets dumped tiles", () => {
    const l = layoutFromGrid([{ id: 1, x: 2, y: 3 }, { id: 9, x: 4, y: 4 }]);
    expect(gridFromLayout(l, hand)).toEqual([{ id: 1, x: 2, y: 3 }]);
    expect(keepHeld(l, hand)).toEqual({ 1: { x: 2, y: 3 } });
    const same = layoutFromGrid([{ id: 1, x: 2, y: 3 }]);
    expect(keepHeld(same, hand)).toBe(same);
  });

  it("finds the tiles of the runs the room refused", () => {
    const grid = [{ id: 1, x: 0, y: 0 }, { id: 2, x: 1, y: 0 }, { id: 3, x: 2, y: 0 }, { id: 4, x: 2, y: 1 }];
    expect([...tilesInWords(grid, hand, ["TX"])].sort()).toEqual([3, 4]);
    expect([...tilesInWords(grid, hand, ["CAT", "TX"])].sort()).toEqual([1, 2, 3, 4]);
    expect(tilesInWords(grid, hand, []).size).toBe(0);
  });

  it("flags an unknown word on its right-most tile across, its top-most tile down", () => {
    const grid = [{ id: 1, x: 0, y: 0 }, { id: 2, x: 1, y: 0 }, { id: 3, x: 2, y: 0 }, { id: 4, x: 2, y: 1 }];
    expect([...unknownWords(grid, hand, ["CAT"]).flags]).toEqual([3]);
    expect([...unknownWords(grid, hand, ["TX"]).flags]).toEqual([3]);
    expect([...unknownWords(grid, hand, ["CAT", "TX"]).tiles].sort()).toEqual([1, 2, 3, 4]);
  });

  it("finds the word a tile is in, and which of its tiles no other word shares", () => {
    // CAT across, with X under the T (so T is shared with TX going down).
    const l = layoutFromGrid([{ id: 1, x: 3, y: 3 }, { id: 2, x: 4, y: 3 }, { id: 3, x: 5, y: 3 }, { id: 4, x: 5, y: 4 }]);
    expect(wordAt(l, 4, 3, false)).toEqual([1, 2, 3]);
    expect(wordAt(l, 5, 3, true)).toEqual([3, 4]);
    expect(wordAt(l, 4, 3, true)).toEqual([2]);
    expect(wordAt(l, 9, 9, false)).toEqual([]);
    expect(ownTiles(l, [1, 2, 3], false)).toEqual([1, 2]);
    expect(ownTiles(l, [3, 4], true)).toEqual([4]);
    expect(ownTiles(l, [2], true)).toEqual([2]);
    expect(liftTiles(l, [1, 2])).toEqual({ 3: { x: 5, y: 3 }, 4: { x: 5, y: 4 } });
  });

  it("slides a word as one, unless it would leave the board or land on another tile", () => {
    const l = layoutFromGrid([{ id: 1, x: 3, y: 3 }, { id: 2, x: 4, y: 3 }, { id: 4, x: 6, y: 3 }]);
    expect(shiftTiles(l, [1, 2], 1, 0, 32)).toEqual({ 1: { x: 4, y: 3 }, 2: { x: 5, y: 3 }, 4: { x: 6, y: 3 } });
    expect(shiftTiles(l, [1, 2], 2, 0, 32)).toBeNull();
    expect(shiftTiles(l, [1, 2], -4, 0, 32)).toBeNull();
    expect(shiftTiles(l, [1, 2], 0, 5, 32)).toEqual({ 1: { x: 3, y: 8 }, 2: { x: 4, y: 8 }, 4: { x: 6, y: 3 } });
    expect(shiftTiles(l, [1, 2], 0, 0, 32)).toBe(l);
  });

  it("measures the board in use", () => {
    expect(bounds([])).toBeNull();
    expect(bounds([{ id: 1, x: 4, y: 7 }, { id: 2, x: 6, y: 5 }])).toEqual({ x: 4, y: 5, w: 3, h: 3 });
  });
});

describe("the part of the board that is shown", () => {
  it("shows a small board whole", () => {
    expect(boardWindow(null, [{ x: 3, y: 4 }], 32)).toEqual({ x: 0, y: 0, w: 32, h: 32 });
  });

  it("starts in the middle of an empty open board, at its smallest size", () => {
    const w = boardWindow(null, [], 512);
    expect(w.w).toBeGreaterThanOrEqual(32);
    expect(w.x).toBeLessThanOrEqual(256);
    expect(w.x + w.w).toBeGreaterThan(256);
    expect(w).toEqual({ x: w.x, y: w.x, w: w.w, h: w.w });
  });

  it("keeps room all round what is on the board, and only ever grows", () => {
    const start = boardWindow(null, [], 512);
    expect(boardWindow(start, [{ x: 256, y: 256 }], 512)).toBe(start);
    const right = boardWindow(start, [{ x: start.x + start.w - 1, y: 256 }], 512);
    expect(right.x).toBe(start.x);
    expect(right.x + right.w).toBeGreaterThanOrEqual(start.x + start.w + 10);
    expect(right.h).toBe(start.h);
    const left = boardWindow(right, [{ x: start.x, y: 256 }], 512);
    expect(left.x).toBeLessThanOrEqual(start.x - 10);
    expect(left.x + left.w).toBe(right.x + right.w);
    // Taking the tiles away again leaves the window as it was.
    expect(boardWindow(left, [], 512)).toBe(left);
  });

  it("stops at the board's edges", () => {
    const w = boardWindow(null, [{ x: 0, y: 511 }], 512);
    expect(w.x).toBe(0);
    expect(w.y + w.h).toBe(512);
  });
});

describe("picking tiles by area, and lines with missing letters", () => {
  const layout = { 1: { x: 5, y: 5 }, 2: { x: 6, y: 5 }, 3: { x: 8, y: 5 }, 4: { x: 6, y: 6 }, 5: { x: 20, y: 20 } };

  it("finds the tiles inside a rectangle, in reading order, whichever way it was dragged", () => {
    expect(tilesIn(layout, { x: 8, y: 6 }, { x: 5, y: 5 })).toEqual([1, 2, 3, 4]);
    expect(tilesIn(layout, { x: 5, y: 5 }, { x: 6, y: 5 })).toEqual([1, 2]);
    expect(tilesIn(layout, { x: 0, y: 0 }, { x: 4, y: 4 })).toEqual([]);
  });

  it("reads a line through missing letters as one line", () => {
    const missing = { "7,5": "A" };
    expect(lineAt(layout, missing, 5, 5, false).map((s) => s.id)).toEqual([1, 2, null, 3]);
    expect(lineAt(layout, missing, 7, 5, false)).toHaveLength(4);
    expect(lineAt(layout, {}, 5, 5, false).map((s) => s.id)).toEqual([1, 2]);
    expect(lineAt(layout, missing, 6, 5, true).map((s) => s.id)).toEqual([2, 4]);
    expect(lineAt(layout, missing, 7, 5, true)).toEqual([{ x: 7, y: 5, id: null }]);
    expect(lineAt(layout, missing, 12, 12, false)).toEqual([]);
  });

  it("knows a tile that another word runs through", () => {
    expect(isCrossed(layout, 2, false)).toBe(true);
    expect(isCrossed(layout, 1, false)).toBe(false);
    expect(isCrossed(layout, 4, true)).toBe(false);
    expect(isCrossed(layout, 99, true)).toBe(false);
  });
});
