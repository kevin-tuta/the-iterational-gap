import { TOWNS, townsCount, TOWNS_BASE, TOWNS_RIVER, type ClientMessageBody, type TownsMove } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { createRng } from "../shared/rng.js";
import { Harness } from "../testing/harness.js";
import { townsBotMove } from "./towns-bot.js";

const TWO = ["a", "b"];

/** A room that has voted for Tile Towns and started it. */
function game(settings: Record<string, unknown> = {}, names: string[] = TWO, seed = 7): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings });
  for (const n of names) h.send(n, { type: "voteGame", game: "towns" });
  h.start(names[0]!);
  return h;
}

const g = (h: Harness) => h.state.towns!;
const nameOf = (h: Harness, id: string): string => [...h.ids.entries()].find(([, v]) => v === id)![0];
const turnName = (h: Harness): string => nameOf(h, g(h).order[g(h).seat]!);
const state = (h: Harness, n = "a") => h.last(n, "townsState")!;
/** Lays the drawn tile in the first place it fits, with a move. */
const place = (h: Harness, move: TownsMove = { kind: "none" }, n = turnName(h)): void => {
  const o = state(h, n).options[0]!;
  h.send(n, { type: "townsPlace", turn: g(h).turn, x: o.x, y: o.y, rot: o.rot, move });
};

describe("starting", () => {
  it("lays the spring first and draws the river, the lake last, then all 72 tiles", () => {
    const h = game();
    expect(h.state.phase).toBe("townsTurn");
    expect(g(h).tiles).toEqual([{ x: 0, y: 0, kind: TOWNS.spring, rot: 0 }]);
    expect(TOWNS_RIVER).toContain(g(h).tile);
    const all = [g(h).tile!, ...g(h).stack];
    expect(all).toHaveLength(townsCount(TOWNS_RIVER) - 1 + townsCount(TOWNS_BASE));
    expect(all.indexOf(TOWNS.lake)).toBe(townsCount(TOWNS_RIVER) - 2);
    const s = state(h);
    expect(s).toMatchObject({ turn: 0, tile: g(h).tile, left: 82, recall: false, last: null });
    expect(s.seats.map((x) => x.followers)).toEqual([7, 7]);
    expect(s.options.length).toBeGreaterThan(0);
  });

  it("starts from the start tile with the river off", () => {
    const h = game({ townsRiver: false });
    expect(g(h).tiles).toEqual([{ x: 0, y: 0, kind: TOWNS.start, rot: 0 }]);
    expect(1 + g(h).stack.length).toBe(71);
  });
});

describe("a turn", () => {
  it("takes a tile only from the player whose turn it is, where it fits, for this turn", () => {
    const h = game({ townsRiver: false });
    const me = turnName(h);
    const other = TWO.find((n) => n !== me)!;
    const o = state(h).options[0]!;
    h.send(other, { type: "townsPlace", turn: 0, x: o.x, y: o.y, rot: o.rot, move: { kind: "none" } });
    expect(h.last(other, "error")).toMatchObject({ code: "notAllowed" });
    h.send(me, { type: "townsPlace", turn: 1, x: o.x, y: o.y, rot: o.rot, move: { kind: "none" } });
    expect(h.last(me, "error")).toMatchObject({ code: "wrongPhase" });
    h.send(me, { type: "townsPlace", turn: 0, x: 9, y: 9, rot: 0, move: { kind: "none" } });
    expect(h.last(me, "error")).toMatchObject({ code: "badMessage", message: "The tile doesn't fit there" });
    h.send(me, { type: "townsPlace", turn: 0, x: o.x, y: o.y, rot: o.rot, move: { kind: "recall" } });
    expect(h.last(me, "error")).toMatchObject({ code: "badMessage" });
    h.send(me, { type: "townsPlace", turn: 0, x: o.x, y: o.y, rot: o.rot, move: { kind: "follower", seg: 14 } });
    expect(h.last(me, "error")).toMatchObject({ code: "badMessage", message: "A follower can't go there" });
    expect(g(h).tiles).toHaveLength(1);
    h.send(me, { type: "townsPlace", turn: 0, x: o.x, y: o.y, rot: o.rot, move: o.follower.length ? { kind: "follower", seg: o.follower[0]! } : { kind: "none" } });
    expect(g(h).tiles).toHaveLength(2);
    expect(g(h).turn).toBe(1);
    expect(turnName(h)).toBe(other);
    expect(state(h, other)).toMatchObject({ turn: 1, current: h.ids.get(other) });
    expect(state(h, other).board.at(-1)).toMatchObject({ x: o.x, y: o.y, rot: o.rot });
  });

  it("scores a finished city at once, with a banner, and sends the follower home", () => {
    const h = game({ townsRiver: false });
    // The start tile has a city on top; a city edge turned over finishes it.
    g(h).tile = "E";
    const me = turnName(h);
    h.send(me, { type: "townsPlace", turn: 0, x: 0, y: -1, rot: 2, move: { kind: "follower", seg: 0 } });
    expect(g(h).scores[h.ids.get(me)!]).toBe(4);
    expect(g(h).pieces).toEqual([]);
    expect(state(h).last).toMatchObject({ id: 1, player: h.ids.get(me), scores: [{ feature: "city", points: 4, tiles: 2, done: true }] });
    expect(state(h).seats.find((s) => s.player === h.ids.get(me))).toMatchObject({ points: 4, followers: 7 });
  });

  it("puts away a tile that fits nowhere, says so, and draws another", () => {
    const h = game();
    // With only the river on the map a city on all four sides fits nowhere.
    g(h).stack = ["C", TOWNS.lake, "B"];
    place(h);
    expect(g(h).tile).toBe(TOWNS.lake);
    expect(state(h).last).toMatchObject({ discarded: ["C"], scores: [] });
    expect(state(h).left).toBe(1);
  });

  it("takes the abbot back instead of a piece", () => {
    const h = game({ townsRiver: false });
    g(h).tile = "B";
    const first = turnName(h);
    h.send(first, { type: "townsPlace", turn: 0, x: 0, y: 1, rot: 0, move: { kind: "abbot", seg: 0 } });
    expect(g(h).pieces).toMatchObject([{ kind: "abbot", player: h.ids.get(first) }]);
    g(h).tile = "B";
    h.send(turnName(h), { type: "townsPlace", turn: 1, x: 1, y: 1, rot: 0, move: { kind: "none" } });
    expect(state(h, first).recall).toBe(true);
    g(h).tile = "B";
    h.send(first, { type: "townsPlace", turn: 2, x: -1, y: 1, rot: 0, move: { kind: "recall" } });
    // The start tile and the two monasteries beside it: 1 + 3.
    expect(g(h).scores[h.ids.get(first)!]).toBe(4);
    expect(g(h).tally[h.ids.get(first)!]!.monastery).toBe(4);
    expect(g(h).pieces).toEqual([]);
  });

  it("passes the turn on when a player leaves, taking their pieces off the map", () => {
    const h = game({ townsRiver: false }, ["a", "b", "c"]);
    const first = turnName(h);
    const o = state(h).options.find((x) => x.follower.length > 0)!;
    h.send(first, { type: "townsPlace", turn: 0, x: o.x, y: o.y, rot: o.rot, move: { kind: "follower", seg: o.follower[0]! } });
    const leaving = turnName(h);
    h.send(first, { type: "leave" });
    expect(g(h).pieces).toEqual([]);
    expect(turnName(h)).toBe(leaving);
    h.send(leaving, { type: "leave" });
    // Fewer than two left: the game is over.
    expect(h.state.phase).toBe("results");
  });

  it("gives a refreshed phone and a big screen the map as it stands", () => {
    const h = game();
    place(h);
    h.send("a2", { type: "join", role: "player", token: h.tokens.get("a")! });
    expect(state(h, "a2")).toMatchObject({ turn: 1, board: g(h).tiles });
    h.send("tv", { type: "join", role: "display" });
    expect(state(h, "tv")).toMatchObject({ turn: 1 });
  });
});

describe("a whole game", () => {
  /** Plays a game to the end, every player moving as a bot would. */
  function playOut(seed: number, settings: Record<string, unknown>, names = ["a", "b", "c"]) {
    const h = game(settings, names, seed);
    const rng = createRng(seed);
    for (let i = 0; i < 200 && h.state.phase === "townsTurn"; i++) {
      const n = turnName(h);
      const msg = townsBotMove(h.state, h.state.players.find((p) => p.id === h.ids.get(n))!, rng) as ClientMessageBody;
      h.send(n, msg);
      expect(h.last(n, "error")?.message ?? "").toBe("");
    }
    return h;
  }

  it("lays every tile with the river, scores the end and the fields, and comes out the same every time", () => {
    const h = playOut(11, {});
    expect(h.state.phase).toBe("results");
    const res = h.last("a", "townsResults")!;
    const discarded = h.messages("a", "townsState").flatMap((m) => (m.last?.discarded ?? []).length).reduce((x, y) => x + y, 0);
    expect(res.board.length).toBeGreaterThan(70);
    expect(res.board.length).toBeLessThanOrEqual(84);
    expect(new Set(res.board.map((t) => `${t.x},${t.y}`)).size).toBe(res.board.length);
    expect(res.board.length + discarded).toBeLessThanOrEqual(84);
    // Every point is accounted for by where it came from.
    for (const s of res.scores) {
      const t = res.tally.find((x) => x.player === s.player)!;
      expect(t.road + t.city + t.monastery + t.garden + t.field).toBe(s.points);
    }
    expect(res.end.length).toBeGreaterThan(0);
    expect(res.end.some((s) => s.feature === "field" && s.points % TOWNS.points.farm === 0)).toBe(true);
    expect(res.tally.some((t) => t.city > 0) && res.tally.some((t) => t.road > 0)).toBe(true);
    const again = playOut(11, {});
    expect(again.last("a", "townsResults")!.scores).toEqual(res.scores);
    expect(res.scores.map((s) => s.points)).toEqual([121, 79, 62]);
  });

  it("plays through with the river off, and with bots on their own", () => {
    const h = playOut(5, { townsRiver: false }, ["a", "b"]);
    expect(h.state.phase).toBe("results");
    expect(h.last("b", "townsResults")!.board.length).toBeGreaterThan(60);

    const solo = new Harness(3);
    solo.join("me");
    for (let i = 0; i < 2; i++) solo.send("me", { type: "addBot" });
    solo.send("me", { type: "voteGame", game: "towns" });
    solo.start("me");
    const me = solo.ids.get("me")!;
    for (let i = 0; i < 400 && solo.state.phase === "townsTurn"; i++) {
      const t = solo.state.towns!;
      if (t.order[t.seat] === me) {
        const o = solo.last("me", "townsState")!.options[0]!;
        solo.send("me", { type: "townsPlace", turn: t.turn, x: o.x, y: o.y, rot: o.rot, move: { kind: "none" } });
      } else solo.runToAlarm();
    }
    expect(solo.state.phase).toBe("results");
    const bots = solo.state.players.filter((p) => p.bot).map((p) => solo.state.towns!.scores[p.id] ?? 0);
    expect(bots.every((n) => n > 0)).toBe(true);
    expect(Math.max(...bots)).toBeGreaterThan(solo.state.towns!.scores[me] ?? 0);
  });
});
