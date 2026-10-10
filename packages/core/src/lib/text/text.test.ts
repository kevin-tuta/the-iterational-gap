import { describe, expect, it } from "vitest";
import { createRng } from "../../shared/rng.js";
import { drawPrompts, PACKS } from "../prompts/packs.js";
import { containsBlocked, familyFilter } from "./filter.js";
import { textsMatch } from "./match.js";
import { cleanText, uniqueName } from "./sanitize.js";

describe("family filter", () => {
  it.each([
    ["what the fuck", "what the ****"],
    ["sh1t happens", "**** happens"],
    ["FUUUCK", "******"],
    ["$hit", "****"],
  ])("masks %s", (input, out) => expect(familyFilter(input)).toBe(out));

  it.each(["class assignment", "Scunthorpe", "cocktail party", "a passing grade", "therapist", "grass"])("leaves %s alone", (t) => {
    expect(containsBlocked(t)).toBe(false);
  });

  it("keeps every curated prompt clean", () => {
    for (const pack of Object.values(PACKS)) for (const p of pack) expect(containsBlocked(p)).toBe(false);
  });
});

describe("guess matching", () => {
  it.each([
    ["A cat riding a skateboard", "cat riding skateboard"],
    ["A cat riding a skateboard", "Cats riding skateboards!"],
    ["The moon eating a sandwich", "moon eats sandwich"],
    ["A dragon at the dentist", "dragon at the dentsit"],
    ["Pizza", "pizza"],
  ])("%s ≈ %s", (a, b) => expect(textsMatch(a, b)).toBe(true));

  it.each([
    ["A cat riding a skateboard", "dog"],
    ["A cat riding a skateboard", "a dog riding a bike"],
    ["Pizza", ""],
    ["", ""],
  ])("%s ≠ %s", (a, b) => expect(textsMatch(a, b)).toBe(false));
});

describe("text helpers", () => {
  it("cleans control characters and whitespace", () => {
    expect(cleanText("  a​\u0007  b \n c ", 80)).toBe("a b c");
    expect(cleanText("x".repeat(100), 10)).toHaveLength(10);
  });
  it("numbers duplicate names", () => {
    expect(uniqueName("Sam", ["sam", "Sam 2"])).toBe("Sam 3");
  });
  it("draws distinct prompts and avoids used ones", () => {
    const rng = createRng(1);
    const ps = drawPrompts("classic", 20, rng);
    expect(new Set(ps).size).toBe(20);
    const again = drawPrompts("classic", 5, rng, new Set(ps));
    expect(again.some((p) => ps.includes(p))).toBe(false);
  });
});
