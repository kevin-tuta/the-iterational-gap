import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, CODE_LENGTH, generateRoomCode, normalizeRoomCode, secureInt } from "./codes.js";

describe("room codes", () => {
  it("generates codes of the right length from the alphabet only", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode(secureInt);
      expect(code).toHaveLength(CODE_LENGTH);
      for (const ch of code) expect(CODE_ALPHABET).toContain(ch);
    }
  });

  it("has no vowels, digits, L or Y", () => {
    expect(CODE_ALPHABET).not.toMatch(/[AEIOULY0-9]/);
  });

  it("maps the random source's integers onto the alphabet in order", () => {
    let i = 0;
    expect(generateRoomCode(() => i++)).toBe("BCDF");
    expect(generateRoomCode(() => 0)).toBe("BBBB");
  });

  it("normalises case, spaces and dashes", () => {
    expect(normalizeRoomCode("bcdf")).toBe("BCDF");
    expect(normalizeRoomCode(" bc-df ")).toBe("BCDF");
    expect(normalizeRoomCode("BC DF")).toBe("BCDF");
  });

  it("rejects wrong lengths and characters outside the alphabet", () => {
    expect(normalizeRoomCode("BCD")).toBeNull();
    expect(normalizeRoomCode("BCDFG")).toBeNull();
    expect(normalizeRoomCode("BCDA")).toBeNull();
    expect(normalizeRoomCode("BCD1")).toBeNull();
    expect(normalizeRoomCode("")).toBeNull();
  });

  it("secureInt stays in range", () => {
    for (let i = 0; i < 500; i++) {
      const n = secureInt(7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
    }
  });
});
