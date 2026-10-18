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

  it("only makes rules about settings there are", () => {
    for (const r of MODE_RULES) expect(Object.keys(DEFAULT_SETTINGS)).toContain(r.key);
  });

  it("locks Pinpoint's kinds, continents and difficulty while a preset deck is chosen, without changing them", () => {
    const host = { ...DEFAULT_SETTINGS, mapDeck: "sport" as const, mapDifficulty: "hard" as const };
    const { settings, locked } = resolveModes("map", host, 4);
    expect(locked).toEqual({ mapKinds: "deckSets", mapContinents: "deckSets", mapDifficulty: "deckSets" });
    expect(settings).toEqual(host);
    expect(resolveModes("map", { ...host, mapDeck: "none" }, 4).locked).toEqual({});
  });

  it("switches Pinpoint's preset deck off in a game zoomed in anywhere, and locks nothing on the deck's account", () => {
    for (const mapZoom of ["europe", "africa", "canada"] as const) {
      const { settings, locked } = resolveModes("map", { ...DEFAULT_SETTINGS, mapDeck: "ancient" as const, mapZoom }, 4);
      expect(settings.mapDeck, mapZoom).toBe("none");
      expect(locked).toMatchObject({ mapDeck: "zoomOwn", mapContinents: "zoomSets" });
      expect(locked.mapKinds).toBeUndefined();
      expect(locked.mapDifficulty).toBeUndefined();
    }
  });

  it("locks the kinds and the borders in a game on a city's streets, and keeps the difficulty", () => {
    for (const mapZoom of ["winnipeg", "brandon"] as const) {
      const { settings, locked } = resolveModes("map", { ...DEFAULT_SETTINGS, mapDeck: "arts" as const, mapZoom }, 4);
      expect(settings.mapDeck, mapZoom).toBe("none");
      expect(locked).toMatchObject({ mapDeck: "zoomOwn", mapContinents: "zoomSets", mapKinds: "streetsOnly", mapBorders: "streetsOnly" });
      expect(locked.mapDifficulty).toBeUndefined();
    }
  });

  it("works through Pinpoint's modes that clash, and gives each back when what locked it goes", () => {
    const all = { ...DEFAULT_SETTINGS, mapTeams: "vote" as const, mapElimination: true, mapScoring: "closest" as const, mapHints: true, mapSpeedBonus: true };
    // Teams play: elimination is off, so nothing it would lock is locked. Closest wins switches hints off, and the team vote the speed bonus.
    expect(resolveModes("map", all, 6)).toMatchObject({
      settings: { mapTeams: "vote", mapElimination: false, mapScoring: "closest", mapHints: false, mapSpeedBonus: false },
      locked: { mapElimination: "teamsPlay", mapHints: "closestOnly", mapSpeedBonus: "teamVote" },
    });
    // Three players can't make teams: elimination is back, and takes over the scoring.
    expect(resolveModes("map", all, 3)).toMatchObject({
      settings: { mapTeams: "off", mapElimination: true, mapScoring: "distance", mapHints: false, mapSpeedBonus: false },
      locked: { mapTeams: "needsFour", mapScoring: "lastIn", mapRounds: "lastIn", mapHints: "lastIn", mapSpeedBonus: "lastIn" },
    });
    // Two players can do neither, so the host's own scoring stands.
    expect(resolveModes("map", all, 2)).toMatchObject({
      settings: { mapTeams: "off", mapElimination: false, mapScoring: "closest", mapHints: false },
      locked: { mapTeams: "needsFour", mapElimination: "needsThree", mapHints: "closestOnly", mapSpeedBonus: "closestOnly" },
    });
    expect(resolveModes("map", { ...all, mapTeams: "average", mapElimination: false }, 6)).toMatchObject({ settings: { mapScoring: "distance", mapHints: true, mapSpeedBonus: false }, locked: { mapScoring: "averageNeeds", mapSpeedBonus: "cluesReward" } });
    expect(resolveModes("map", { ...DEFAULT_SETTINGS, mapTeams: "vote" }, 6).locked).toEqual({ mapElimination: "teamsPlay", mapSpeedBonus: "teamVote", mapBets: "betsSolo" });
    // Bets need three players, everyone for themselves, and points to play for.
    const bets = { ...DEFAULT_SETTINGS, mapBets: true };
    expect(resolveModes("map", bets, 3)).toMatchObject({ settings: { mapBets: true }, locked: {} });
    expect(resolveModes("map", bets, 2).locked.mapBets).toBe("betsNeedThree");
    expect(resolveModes("map", { ...bets, mapElimination: true }, 5)).toMatchObject({ settings: { mapBets: false }, locked: { mapBets: "lastIn" } });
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
    const mode = GAME_MODES.map.find((m) => m.key === "mapSpeedBonus")!;
    expect(isSwitch(mode)).toBe(true);
    expect(modeWinner(mode, [])).toBeNull();
    expect(modeWinner(mode, [{ key: "mapSpeedBonus", value: false, players: ["a", "b"] }, { key: "mapSpeedBonus", value: true, players: ["c"] }])).toBe(false);
    expect(modeWinner(mode, [{ key: "mapSpeedBonus", value: false, players: ["a"] }, { key: "mapSpeedBonus", value: true, players: ["c"] }])).toBeNull();
  });
});
