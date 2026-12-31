import { TOWNS, townsCount, townsTile, TOWNS_BASE, TOWNS_GATES, TOWNS_RIVER, type ClientMessageBody, type TownsMove } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { createRng } from "../shared/rng.js";
import { Harness } from "../testing/harness.js";
import { townsBotMove } from "./towns-bot.js";

const TWO = ["a", "b"];

/** A room that has voted for Tile Towns and started it. */
function game(settings: Record<string, unknown> = {}, names: string[] = TWO, seed = 7): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  // The base tiles alone unless a test says otherwise (city gates are tested on their own).
  h.send(names[0]!, { type: "updateSettings", settings: { townsGates: false, ...settings } });
  h.send(names[0]!, { type: "pickGame", game: "towns" });
  h.start(names[0]!);
  return h;
}

const g = (h: Harness) => h.state.towns!;
const nameOf = (h: Harness, id: string): string => [...h.ids.entries()].find(([, v]) => v === id)![0];
const turnName = (h: Harness): string => nameOf(h, g(h).order[g(h).seat]!);
const state = (h: Harness, n = "a") => h.last(n, "townsState")!;
/** Lays the drawn tile in the first place it fits, with a move. */
const place = (h: Harness, move: TownsMove = { kind: "none" }, n = turnName(h)): void => {
  const held = state(h, n).hand?.[0];
  const o = held ? held.options[0]! : state(h, n).options[0]!;
  h.send(n, { type: "townsPlace", turn: g(h).turn, x: o.x, y: o.y, rot: o.rot, move, ...(held ? { kind: held.kind } : {}) });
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
    expect(res.scores.map((s) => s.points)).toEqual([94, 77, 56]);
  });

  it("plays through with the river off, and with bots on their own", () => {
    const h = playOut(5, { townsRiver: false }, ["a", "b"]);
    expect(h.state.phase).toBe("results");
    expect(h.last("b", "townsResults")!.board.length).toBeGreaterThan(60);

    const solo = new Harness(3);
    solo.join("me");
    for (let i = 0; i < 2; i++) solo.send("me", { type: "addBot" });
    solo.send("me", { type: "pickGame", game: "towns" });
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

describe("more tiles and hands", () => {
  /** Plays on, every player moving as a bot would, until the game ends or `turns` run out. */
  function play(h: Harness, seed: number, turns: number): void {
    const rng = createRng(seed);
    for (let i = 0; i < turns && h.state.phase === "townsTurn"; i++) {
      const n = turnName(h);
      h.send(n, townsBotMove(h.state, h.state.players.find((p) => p.id === h.ids.get(n))!, rng) as ClientMessageBody);
      expect(h.last(n, "error")?.message ?? "").toBe("");
    }
  }
  const seat = (h: Harness, n: string) => state(h, n).seats.find((s) => s.player === h.ids.get(n))!;

  it("uses as many sets of the base tiles as the host picks, with more followers", () => {
    const h = game({ townsRiver: false, townsScale: 3 });
    expect(1 + g(h).stack.length).toBe(3 * townsCount(TOWNS_BASE) - 1);
    expect(state(h).seats.map((s) => s.followers)).toEqual([14, 14]);
    const river = game({ townsScale: 10 });
    expect(1 + river.state.towns!.stack.length).toBe(townsCount(TOWNS_RIVER) - 1 + 10 * townsCount(TOWNS_BASE));
    expect(state(river).seats[0]!.followers).toBe(TOWNS.scaleFollowers[10]);
  });

  it("refuses a multiplier that isn't one of the choices", () => {
    const h = game({ townsScale: 4 });
    expect(h.state.settings.townsScale).toBe(1);
  });

  it("draws the river one at a time, then deals everyone a hand only they can see", () => {
    const h = game({ townsHand: true });
    for (let i = 0; i < townsCount(TOWNS_RIVER) - 1; i++) {
      expect(TOWNS_RIVER).toContain(g(h).tile);
      expect(state(h).hand).toBeNull();
      place(h);
    }
    expect(g(h).tile).toBeNull();
    const me = turnName(h);
    const other = TWO.find((n) => n !== me)!;
    expect(state(h, me).hand).toHaveLength(TOWNS.handSize);
    expect(state(h, me).hand!.every((t) => t.options.length > 0)).toBe(true);
    // The other player sees their own tiles, but where they fit only on their own turn.
    expect(state(h, other).hand!.map((t) => t.kind)).toEqual(g(h).hands![h.ids.get(other)!]);
    expect(state(h, other).hand!.every((t) => t.options.length === 0)).toBe(true);
    expect(seat(h, me).held).toBe(TOWNS.handSize);
    expect(state(h, me)).toMatchObject({ tile: null, options: [], left: townsCount(TOWNS_BASE) - 2 * TOWNS.handSize });
    h.send("tv", { type: "join", role: "display" });
    expect(state(h, "tv").hand).toBeNull();
  });

  it("lays a tile from the hand and draws back up", () => {
    const h = game({ townsHand: true, townsRiver: false });
    const me = turnName(h);
    const held = state(h, me).hand!;
    const missing = TOWNS_BASE.find((k) => !held.some((t) => t.kind === k))!;
    const o = held[0]!.options[0]!;
    h.send(me, { type: "townsPlace", turn: 0, x: o.x, y: o.y, rot: o.rot, move: { kind: "none" }, kind: missing });
    expect(h.last(me, "error")).toMatchObject({ code: "badMessage" });
    h.send(me, { type: "townsPlace", turn: 0, x: o.x, y: o.y, rot: o.rot, move: { kind: "none" } });
    expect(h.last(me, "error")).toMatchObject({ code: "badMessage" });
    const left = state(h, me).left;
    h.send(me, { type: "townsPlace", turn: 0, x: o.x, y: o.y, rot: o.rot, move: { kind: "none" }, kind: held[0]!.kind });
    expect(g(h).tiles.at(-1)).toMatchObject({ x: o.x, y: o.y, kind: held[0]!.kind });
    expect(state(h, me).hand).toHaveLength(TOWNS.handSize);
    expect(state(h, me).left).toBe(left - 1);
  });

  it("plays the hands out once the pile is empty, then scores the end", () => {
    const h = game({ townsHand: true, townsRiver: false }, ["a", "b", "c"], 4);
    play(h, 4, 300);
    expect(h.state.phase).toBe("results");
    const states = h.messages("a", "townsState");
    // Turns went on after the last tile was drawn, until every hand was empty.
    expect(states.filter((m) => m.left === 0).length).toBeGreaterThan(5);
    const discarded = states.flatMap((m) => (m.last?.discarded ?? []).length).reduce((x, y) => x + y, 0);
    expect(h.last("a", "townsResults")!.board.length + discarded).toBe(townsCount(TOWNS_BASE));
    expect(Object.values(g(h).hands!).every((x) => x.length === 0)).toBe(true);
  });

  it("swaps a held tile that fits nowhere at the start of its owner's turn", () => {
    const h = game({ townsHand: true, townsRiver: false });
    const me = turnName(h);
    const next = TWO.find((n) => n !== me)!;
    // With the river off, a river tile never has a river to carry on.
    g(h).hands![h.ids.get(next)!]![0] = "r2";
    const top = g(h).stack[1]!;
    place(h, { kind: "none" }, me);
    const o = state(h, me).hand;
    expect(o).toHaveLength(TOWNS.handSize);
    const theirs = g(h).hands![h.ids.get(next)!]!;
    expect(theirs).not.toContain("r2");
    expect(theirs[0]).toBe(top);
    expect(g(h).last?.discarded).toEqual(["r2"]);
  });

  it("moves a player's hand back under the pile when they leave", () => {
    const h = game({ townsHand: true, townsRiver: false }, ["a", "b", "c"]);
    const left = g(h).stack.length;
    const leaver = TWO.find((n) => n !== turnName(h))!;
    h.send(leaver, { type: "leave" });
    expect(g(h).stack.length).toBe(left + TOWNS.handSize);
    expect(g(h).hands![h.ids.get(leaver)!]).toBeUndefined();
  });
});

describe("shading the map", () => {
  it("sends who holds what, who built what was finished, and everyone's latest tile", () => {
    const h = game({ townsRiver: false });
    const me = turnName(h);
    const id = h.ids.get(me)!;
    // The first player closes the start tile's city with a city edge above it and a follower in it.
    g(h).tile = "E";
    h.send(me, { type: "townsPlace", turn: 0, x: 0, y: -1, rot: 2, move: { kind: "follower", seg: 0 } });
    const s = state(h);
    expect(s.latest).toEqual({ [id]: 1 });
    expect(s.claims).toContainEqual({ players: [id], nodes: [16 + 0, 0], built: true });
    // The other player puts a follower on the road: they hold it now.
    const other = turnName(h);
    const o = state(h, other).options.find((x) => x.follower.length > 0)!;
    h.send(other, { type: "townsPlace", turn: 1, x: o.x, y: o.y, rot: o.rot, move: { kind: "follower", seg: o.follower[0]! } });
    const after = state(h);
    expect(Object.keys(after.latest!)).toHaveLength(2);
    expect(after.claims!.some((c) => !c.built && c.players.includes(h.ids.get(other)!))).toBe(true);
  });
});

describe("power pieces", () => {
  const powersOf = (h: Harness, n: string) => state(h, n).seats.find((s) => s.player === h.ids.get(n))!.powers!;

  it("starts everyone with a mason, and answers where a tile could go with it", () => {
    const h = game({ townsRiver: false, townsPowers: true });
    expect(state(h).seats.map((s) => s.powers)).toEqual([
      { mason: 1, bridge: 0, saboteur: 0, watchtower: 0 },
      { mason: 1, bridge: 0, saboteur: 0, watchtower: 0 },
    ]);
    expect(state(h).effects).toEqual({ breaches: [], bridges: [], towers: [] });
    const me = turnName(h);
    h.send(me, { type: "townsPowerAsk", turn: 0, kind: g(h).tile!, power: "mason" });
    const ans = h.last(me, "townsPowerOptions")!;
    expect(ans.options.length).toBeGreaterThan(state(h, me).options.length);
    h.send(me, { type: "townsPowerAsk", turn: 0, kind: g(h).tile!, power: "saboteur" });
    expect(h.last(me, "error")).toMatchObject({ message: "You don't have that power" });
    const other = TWO.find((n) => n !== me)!;
    h.send(other, { type: "townsPowerAsk", turn: 0, kind: g(h).tile!, power: "mason" });
    expect(h.last(other, "error")).toMatchObject({ code: "wrongPhase" });
  });

  it("lays a tile with a mason where it doesn't fit, closes a city with a pennant, and earns a power for it", () => {
    const h = game({ townsRiver: false, townsPowers: true });
    const me = turnName(h);
    const id = h.ids.get(me)!;
    // Monasteries west, north and east of the empty square above the start tile, and a follower in the start tile's city.
    g(h).tiles.push({ x: -1, y: -1, kind: "B", rot: 0 }, { x: 0, y: -2, kind: "B", rot: 0 }, { x: 1, y: -1, kind: "B", rot: 0 });
    g(h).pieces.push({ player: id, kind: "follower", tile: 0, seg: 0 });
    g(h).tile = "Q";
    // A city on three sides doesn't fit there without a mason.
    h.send(me, { type: "townsPlace", turn: 0, x: 0, y: -1, rot: 2, move: { kind: "none" } });
    expect(h.last(me, "error")).toMatchObject({ message: "The tile doesn't fit there" });
    h.send(me, { type: "townsPlace", turn: 0, x: 0, y: -1, rot: 2, move: { kind: "none" }, power: { kind: "mason" } });
    expect(g(h).turn).toBe(1);
    expect(g(h).scores[id]).toBe(2 * 2 + 2);
    expect(g(h).last).toMatchObject({ used: "mason", earned: [{ player: id }] });
    const p = powersOf(h, me);
    expect(p.mason + p.bridge + p.saboteur + p.watchtower).toBe(1);
    // The mason is spent (unless the power earned was another one).
    expect(g(h).powers![id]!.mason).toBe(g(h).last!.earned![0]!.power === "mason" ? 1 : 0);
  });

  it("breaches a city with a saboteur, guards one with a watchtower, and refuses powers you don't have", () => {
    const h = game({ townsRiver: false, townsPowers: true });
    const me = turnName(h);
    const id = h.ids.get(me)!;
    const other = TWO.find((n) => n !== me)!;
    g(h).pieces.push({ player: h.ids.get(other)!, kind: "follower", tile: 0, seg: 0 });
    g(h).tile = "B";
    h.send(me, { type: "townsPlace", turn: 0, x: 0, y: -1, rot: 0, move: { kind: "none" }, power: { kind: "saboteur" } });
    expect(h.last(me, "error")).toMatchObject({ message: "You don't have that power" });
    g(h).powers![id]!.saboteur = 1;
    h.send(me, { type: "townsPlace", turn: 0, x: 0, y: -1, rot: 0, move: { kind: "none" }, power: { kind: "saboteur" } });
    expect(g(h).effects!.breaches).toEqual([{ tile: 0, side: 0, player: id }]);
    expect(g(h).scores[h.ids.get(other)!] ?? 0).toBe(0);
    expect(g(h).last).toMatchObject({ used: "saboteur" });
    // The other player repairs it with their mason, and their city scores.
    const o = state(h, other).options[0]!;
    h.send(other, { type: "townsPlace", turn: 1, x: o.x, y: o.y, rot: o.rot, move: { kind: "none" }, power: { kind: "repair", breach: 0 } });
    expect(h.last(other, "error")?.message ?? "").toBe("");
    expect(g(h).effects!.breaches).toEqual([]);
    expect(g(h).scores[h.ids.get(other)!]).toBe(2);
  });

  it("plays a whole game with bots using their powers, every move allowed", () => {
    for (const seed of [3, 8]) {
      const h = game({ townsPowers: true, townsScale: 2 }, ["a", "b", "c"], seed);
      const rng = createRng(seed);
      const used = new Set<string>();
      for (let i = 0; i < 400 && h.state.phase === "townsTurn"; i++) {
        const n = turnName(h);
        const errors = h.messages(n, "error").length;
        const msg = townsBotMove(h.state, h.state.players.find((p) => p.id === h.ids.get(n))!, rng) as Extract<ClientMessageBody, { type: "townsPlace" }>;
        if (msg.power) used.add(msg.power.kind);
        h.send(n, msg);
        expect(h.messages(n, "error").length, JSON.stringify(h.last(n, "error"))).toBe(errors);
      }
      expect(h.state.phase).toBe("results");
      expect(used.size).toBeGreaterThan(0);
    }
  });
});

describe("city gates", () => {
  it("shuffles in the seven gate tiles, a set for each set of base tiles, and plays a whole game with them", () => {
    expect(TOWNS_GATES).toHaveLength(7);
    // Each gate tile has a road and a city, and its road reaches just one side unless it runs between two towns.
    for (const k of TOWNS_GATES) {
      const segs = townsTile(k).segments;
      expect(segs.some((x) => x.type === "city") && segs.some((x) => x.type === "road"), k).toBe(true);
    }
    const h = game({ townsRiver: false, townsGates: true, townsScale: 2 }, ["a", "b", "c"], 9);
    expect(1 + g(h).stack.length).toBe(2 * (townsCount(TOWNS_BASE) + townsCount(TOWNS_GATES)) - 1);
    expect([g(h).tile!, ...g(h).stack].filter((k) => TOWNS_GATES.includes(k))).toHaveLength(14);
    const rng = createRng(9);
    for (let i = 0; i < 400 && h.state.phase === "townsTurn"; i++) {
      const n = turnName(h);
      h.send(n, townsBotMove(h.state, h.state.players.find((p) => p.id === h.ids.get(n))!, rng) as ClientMessageBody);
      expect(h.last(n, "error")?.message ?? "").toBe("");
    }
    expect(h.state.phase).toBe("results");
  });

  it("puts away fewer tiles that fit nowhere with gates than without", async () => {
    const discards = async (gates: boolean): Promise<number> => {
      let total = 0;
      for (const seed of [1, 2, 3, 4]) {
        await new Promise((resolve) => setImmediate(resolve)); // long games: let the worker answer (see vitest.setup.ts)
        const h = game({ townsRiver: false, townsGates: gates, townsScale: 3 }, ["a", "b"], seed);
        const rng = createRng(seed);
        for (let i = 0; i < 700 && h.state.phase === "townsTurn"; i++) {
          const n = turnName(h);
          h.send(n, townsBotMove(h.state, h.state.players.find((p) => p.id === h.ids.get(n))!, rng) as ClientMessageBody);
        }
        total += h.messages("a", "townsState").flatMap((m) => m.last?.discarded ?? []).length;
      }
      return total;
    };
    expect(await discards(true)).toBeLessThanOrEqual(await discards(false));
  });
});

