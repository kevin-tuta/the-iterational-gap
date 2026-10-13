import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FLAG_CODES, FLAG_TWINS } from "@dtg/protocol";
import { describe, expect, it } from "vitest";

const flags = join(dirname(fileURLToPath(import.meta.url)), "..", "node_modules", "flag-icons", "flags", "4x3");

describe("Pinpoint's flags", () => {
  it("has a picture in the flag-icons package for every country's code, and no code twice", () => {
    const codes = Object.values(FLAG_CODES);
    expect(codes.filter((code) => !existsSync(join(flags, `${code}.svg`)))).toEqual([]);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBeGreaterThanOrEqual(185);
  });

  it("only pairs up countries that have flags", () => {
    for (const pair of FLAG_TWINS) for (const c of pair) expect(FLAG_CODES[c], c).toBeDefined();
  });
});
