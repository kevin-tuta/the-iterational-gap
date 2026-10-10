import { describe, expect, it } from "vitest";
import { LIMITS } from "@dtg/protocol";
import { tileGrid } from "./tile-grid.js";

describe("big-screen tile grid", () => {
  it("always has room for every player, up to the room limit", () => {
    for (let n = 0; n <= LIMITS.maxPlayers; n++) {
      const { cols, rows } = tileGrid(n);
      expect(cols * rows >= n).toBe(true);
      expect(rows).toBeGreaterThan(0);
    }
  });
  it("keeps the grid from getting tall and thin", () => {
    expect(tileGrid(3)).toEqual({ cols: 2, rows: 2 });
    expect(tileGrid(8)).toEqual({ cols: 3, rows: 3 });
    expect(tileGrid(25)).toEqual({ cols: 5, rows: 5 });
    expect(tileGrid(30)).toEqual({ cols: 6, rows: 5 });
  });
});
