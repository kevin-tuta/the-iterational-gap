import { GAMES, TILES, TILE_VALUES, tilesHandSize } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { RULES, findRules, searchTerms } from "./rules.js";

const ids = (q: string, game: "tiles" | "telephone" = "tiles") => findRules(q, game).map((r) => r.id);

describe("the rule book", () => {
  it("has rules for every game, with ids that are all different", () => {
    for (const g of GAMES) expect(RULES.some((r) => r.game === g)).toBe(true);
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });

  it("with nothing typed, lists the chosen game's rules in order", () => {
    expect(findRules("", "tiles").every((r) => r.game === "tiles")).toBe(true);
    expect(findRules("  ", "telephone")[0]!.id).toBe("tel-goal");
  });

  it("finds rules by keyword, whatever the case, including words only in the search terms", () => {
    expect(ids("dump")[0]).toBe("tiles-dump");
    expect(ids("PEEL")[0]).toBe("tiles-peel");
    expect(ids("proper nouns")).toContain("tiles-words");
    expect(ids("triple word")[0]).toBe("tiles-premiums");
    expect(ids("tie")).toEqual(expect.arrayContaining(["tiles-ties", "tel-awards"]));
    expect(ids("xyzzy")).toEqual([]);
  });

  it("needs every word typed, matches the start of words, and puts the current game first", () => {
    expect(ids("dump xyzzy")).toEqual([]);
    expect(ids("late")).toEqual(expect.arrayContaining(["tiles-joining", "tel-missing"]));
    expect(ids("late")[0]).toBe("tiles-joining");
    expect(ids("late", "telephone")[0]!.startsWith("tel-")).toBe(true);
    // "ate" is inside "late" but is not the start of a word.
    expect(ids("ate")).not.toContain("tiles-joining");
    expect(searchTerms("  Triple-word, score! ")).toEqual(["triple", "word", "score"]);
  });

  it("states the numbers the game actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("tiles-start")).toContain(`${tilesHandSize(4)} tiles`);
    expect(text("tiles-start")).toContain(`${tilesHandSize(6)};`);
    expect(text("tiles-start")).toContain(`${tilesHandSize(7)}.`);
    expect(text("tiles-start")).toContain(`${TILES.peelsPerPlayer} tiles for each player`);
    expect(text("tiles-time")).toContain(`${TILES.maxSeconds / 60} minutes`);
    expect(text("tiles-scrabble")).toContain(`${TILES.outBonus} points`);
    expect(text("tiles-dump")).toContain("draw three");
    expect(TILES.dumpDraw).toBe(3);
    expect(text("tiles-board")).toContain(`${TILES.board} squares by ${TILES.board}`);
    // "No edge": a grid built out from the middle with every tile a player can hold stops short of it.
    expect(TILES.openBoard / 2).toBeGreaterThan(TILES.maxHand);
    // The letter values quoted in the rule book are the ones the room scores with.
    const quoted: Record<number, string> = { 1: "AEILNORSTU", 2: "DG", 3: "BCMP", 4: "FHVWY", 5: "K", 8: "JX", 10: "QZ" };
    for (const [value, letters] of Object.entries(quoted)) for (const l of letters) expect(TILE_VALUES[l], l).toBe(Number(value));
    expect(Object.values(quoted).join("")).toHaveLength(26);
  });
});
