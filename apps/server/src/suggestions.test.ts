import { describe, expect, it } from "vitest";
import { parseSuggestion, SUGGESTION_LIMITS } from "./suggestions.js";

describe("parseSuggestion", () => {
  it("keeps a game idea, bug or feature, tidied", () => {
    expect(parseSuggestion({ kind: "bug", text: "  The timer\u0007 froze   on round 2 ", name: " Sam ", room: "bcdf" })).toEqual({
      kind: "bug",
      text: "The timer froze  on round 2",
      name: "Sam",
      room: "BCDF",
    });
    expect(parseSuggestion({ kind: "game", text: "Charades with a timer" })).toEqual({ kind: "game", text: "Charades with a timer", name: null, room: null });
  });

  it("turns away anything else", () => {
    expect(parseSuggestion(null)).toBeNull();
    expect(parseSuggestion({ kind: "rant", text: "hello there" })).toBeNull();
    expect(parseSuggestion({ kind: "feature", text: "no" })).toBeNull();
    expect(parseSuggestion({ kind: "feature", text: "x".repeat(SUGGESTION_LIMITS.textMax + 1) })).toBeNull();
    expect(parseSuggestion({ kind: "feature", text: "a fine idea", room: "../../x" })!.room).toBeNull();
  });
});
