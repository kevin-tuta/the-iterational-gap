import { describe, expect, it } from "vitest";
import { QUIET_ZONE, matrixPath, qrMatrix, type QrMatrix } from "./qr.js";

const fromRows = (rows: string[]): QrMatrix => ({ size: rows.length, get: (r, c) => rows[r]?.[c] === "#" });

describe("QR rendering", () => {
  it("draws each horizontal run of dark modules as one rectangle", () => {
    const m = fromRows(["##.#", "....", ".###", "#..."]);
    expect(matrixPath(m)).toBe("M0 0h2v1h-2z" + "M3 0h1v1h-1z" + "M1 2h3v1h-3z" + "M0 3h1v1h-1z");
  });
  it("an empty matrix is an empty path", () => {
    expect(matrixPath(fromRows(["..", ".."]))).toBe("");
  });
  it("the quiet zone is at least the 4 modules scanners need", () => {
    expect(QUIET_ZONE).toBeGreaterThan(3);
  });
  it("encodes a join link as a real QR symbol", () => {
    const m = qrMatrix("http://192.168.1.20:8787/ABCD");
    // Symbol sizes are 21, 25, 29, ... (version 1 is 21 and each version adds 4).
    expect((m.size - 21) % 4).toBe(0);
    expect(m.size).toBeGreaterThan(20);
    // Every QR code has a 7x7 finder pattern in three corners: dark ring, light ring, dark 3x3 centre.
    const finder = (r0: number, c0: number): boolean => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
          const dark = ring !== 2;
          if (m.get(r0 + r, c0 + c) !== dark) return false;
        }
      }
      return true;
    };
    expect(finder(0, 0)).toBe(true);
    expect(finder(0, m.size - 7)).toBe(true);
    expect(finder(m.size - 7, 0)).toBe(true);
  });
});
