import { describe, expect, it } from "vitest";
import { GAMES } from "./games.js";
import { GAME_MODES, MODE_KEYS, MODE_RULES, isSwitch, modeWinner, resolveModes, type ModeRule } from "./modes.js";
import { DEFAULT_SETTINGS, SettingsSchema } from "./settings.js";

describe("modes", () => {
  it("lists every mode once, under one game, with values the settings accept", () => {
    const all = GAMES.flatMap((g) => GAME_MODES[g]);
    expect(all.map((m) => m.key).sort()).toEqual([...MODE_KEYS].sort());
    for (const mode of all) {
      expect(mode.values).toContain(DEFAULT_SETTINGS[mode.key]);
      for (const value of mode.values) expect(SettingsSchema.safeParse({ ...DEFAULT_SETTINGS, [mode.key]: value }).success).toBe(true);
    }
  });

  it("only makes rules about a game's own modes", () => {
    for (const r of MODE_RULES) expect(GAME_MODES[r.game].map((m) => m.key)).toContain(r.key);
  });

  it("holds a locked mode at the rule's value and leaves the host's settings alone", () => {
    const host = { ...DEFAULT_SETTINGS, imposterGuess: true };
    const players = resolveModes("imposter", host, 4);
    expect(players.settings.imposterGuess).toBe(false);
    expect(players.locked).toEqual({ imposterGuess: "needsGrid" });
    expect(host.imposterGuess).toBe(true);
    const grid = resolveModes("imposter", { ...host, imposterSource: "grid" }, 4);
    expect(grid.settings.imposterGuess).toBe(true);
    expect(grid.locked).toEqual({ imposterCategories: "gridDeals" });
    // Another game's rules don't apply.
    expect(resolveModes("map", host, 4).locked).toEqual({});
  });

  it("follows a chain of rules, and counts the players", () => {
    const rules: ModeRule[] = [
      { game: "tiles", key: "tilesShowBoards", when: (s) => !s.tilesScrabble, value: false, reason: "needsGrid" },
      { game: "tiles", key: "tilesScrabble", when: (_, players) => players < 3, value: false, reason: "gridDeals" },
    ];
    const host = { ...DEFAULT_SETTINGS, tilesScrabble: true, tilesShowBoards: true };
    expect(resolveModes("tiles", host, 5, rules)).toMatchObject({ settings: { tilesScrabble: true, tilesShowBoards: true }, locked: {} });
    expect(resolveModes("tiles", host, 2, rules)).toMatchObject({ settings: { tilesScrabble: false, tilesShowBoards: false }, locked: { tilesScrabble: "gridDeals", tilesShowBoards: "needsGrid" } });
  });

  it("names the value most players want, or nothing on a shared lead", () => {
    const mode = GAME_MODES.map[0]!;
    expect(isSwitch(mode)).toBe(true);
    expect(modeWinner(mode, [])).toBeNull();
    expect(modeWinner(mode, [{ key: "mapSpeedBonus", value: false, players: ["a", "b"] }, { key: "mapSpeedBonus", value: true, players: ["c"] }])).toBe(false);
    expect(modeWinner(mode, [{ key: "mapSpeedBonus", value: false, players: ["a"] }, { key: "mapSpeedBonus", value: true, players: ["c"] }])).toBeNull();
  });
});
