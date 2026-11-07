import { HARVEST, harvestGeometry } from "@dtg/protocol";
import { roadSpots } from "../lib/harvest/rules.js";
import { describe, expect, it } from "vitest";
import { createRng } from "../shared/rng.js";
import { Harness } from "../testing/harness.js";
import { harvestBotMove } from "./harvest-bot.js";

const THREE = ["a", "b", "c"];

/** A room that has voted for Hex Harvest and started it. */
function game(names: string[] = THREE, seed = 5, settings: Record<string, unknown> = {}): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  if (Object.keys(settings).length > 0) h.send(names[0]!, { type: "updateSettings", settings });
  for (const n of names) h.send(n, { type: "voteGame", game: "harvest" });
  h.start(names[0]!);
  return h;
}

const g = (h: Harness) => h.state.harvest!;
const nameOf = (h: Harness, id: string): string => [...h.ids.entries()].find(([, v]) => v === id)![0];
const board = (h: Harness, n: string) => h.last(n, "harvestBoard")!;
/** The player whose move it is. */
const active = (h: Harness): string => {
  const s = g(h);
  return nameOf(h, s.stage.startsWith("setup") ? s.setup[s.setupAt]! : s.order[s.turn]!);
};

/** Plays the whole setup, each player taking the first spot offered. */
function setup(h: Harness): void {
  while (g(h).stage === "setupSettlement" || g(h).stage === "setupRoad") {
    const n = active(h);
    const m = board(h, n).moves!;
    if (g(h).stage === "setupSettlement") h.send(n, { type: "harvestBuild", piece: "settlement", at: m.settlements[0]! });
    else h.send(n, { type: "harvestBuild", piece: "road", at: m.roads[0]! });
  }
}

/** Rolls until the roll isn't a 7 (the seed decides), playing each turn out. */
function rollNotSeven(h: Harness): void {
  for (let i = 0; i < 20; i++) {
    h.send(active(h), { type: "harvestRoll" });
    if (g(h).stage === "main") return;
    finishSeven(h);
    h.send(active(h), { type: "harvestEnd" });
  }
  throw new Error("only sevens");
}

function finishSeven(h: Harness): void {
  for (const [id, n] of Object.entries(g(h).discards)) {
    const hand = { ...g(h).hands[id]! };
    const out: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const r = (Object.keys(hand) as (keyof typeof hand)[]).find((k) => hand[k] > 0)!;
      hand[r]--;
      out[r] = (out[r] ?? 0) + 1;
    }
    h.send(nameOf(h, id), { type: "harvestDiscard", cards: out });
  }
  const me = active(h);
  const m = board(h, me).moves!;
  const hex = m.robber[0]!;
  const victims = harvestGeometry(g(h).size).hexes[hex]!.corners.map((v) => g(h).vertices[v]?.owner).filter((p): p is string => !!p && p !== h.ids.get(me) && Object.values(g(h).hands[p]!).some((x) => x > 0));
  h.send(me, { type: "harvestRobber", hex, victim: victims[0] ?? null });
}

describe("starting", () => {
  it("deals the small board for 3–4 and the large one for 5–6, and won't start with 2 or 7", () => {
    expect(g(game()).size).toBe("small");
    expect(g(game(["a", "b", "c", "d", "e"])).size).toBe("large");
    const two = new Harness(1);
    two.join("a");
    two.join("b");
    for (const n of ["a", "b"]) two.send(n, { type: "voteGame", game: "harvest" });
    two.start("a");
    expect(two.state.phase).not.toBe("harvest");
  });

  it("uses the beginner's layout when the host picks it", () => {
    const one = g(game(THREE, 1, { harvestLayout: "beginner" }));
    const two = g(game(THREE, 2, { harvestLayout: "beginner" }));
    expect(one.hexes).toEqual(two.hexes);
    expect(g(game(THREE, 1)).hexes).not.toEqual(g(game(THREE, 2)).hexes);
  });

  it("shows each player only their own hand and cards, and the big screen nobody's", () => {
    const h = game();
    h.send("screen", { type: "join", role: "display" });
    setup(h);
    for (const n of THREE) {
      const b = board(h, n);
      expect(b.hand).toEqual(g(h).hands[h.ids.get(n)!]);
      expect(b.dev).toEqual([]);
    }
    const s = board(h, "screen");
    expect([s.hand, s.dev, s.moves, s.myPoints]).toEqual([null, null, null, null]);
    expect(s.players.map((p) => p.cards)).toEqual(g(h).order.map((p) => Object.values(g(h).hands[p]!).reduce((a, b) => a + b)));
  });
});

describe("setting up", () => {
  it("lets only the player in turn place, a settlement then a road beside it, in snake order", () => {
    const h = game();
    const first = active(h);
    const other = THREE.find((n) => n !== first)!;
    const m = board(h, first).moves!;
    expect(board(h, other).moves!.settlements).toEqual([]);
    h.send(other, { type: "harvestBuild", piece: "settlement", at: m.settlements[0]! });
    expect(h.last(other, "error")).toMatchObject({ code: "notAllowed" });
    h.send(first, { type: "harvestBuild", piece: "road", at: 0 });
    expect(h.last(first, "error")).toMatchObject({ code: "notAllowed" });
    h.send(first, { type: "harvestBuild", piece: "settlement", at: m.settlements[0]! });
    expect(g(h).stage).toBe("setupRoad");
    expect(board(h, first).moves!.roads.length).toBeGreaterThan(0);
    setup(h);
    const order = g(h).order.map((p) => nameOf(h, p));
    expect(g(h).stage).toBe("roll");
    expect(active(h)).toBe(order[0]);
    expect(h.state.phase).toBe("harvest");
    for (const p of g(h).order) expect(g(h).vertices.filter((v) => v?.owner === p)).toHaveLength(2);
  });
});

describe("a turn", () => {
  it("rolls, pays out, and lets the active player build and end the turn", () => {
    const h = game();
    setup(h);
    rollNotSeven(h);
    const me = active(h);
    const id = h.ids.get(me)!;
    expect(board(h, me).dice).not.toBeNull();
    expect(board(h, me).log.some((e) => e.kind === "roll")).toBe(true);
    h.send(me, { type: "harvestRoll" });
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    for (const r of ["wood", "brick", "wool", "grain", "ore"] as const) g(h).bank[r] += g(h).hands[id]![r];
    g(h).hands[id] = { wood: 1, brick: 1, wool: 0, grain: 0, ore: 0 };
    g(h).bank.wood--;
    g(h).bank.brick--;
    h.send(me, { type: "harvestBuyDev" });
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    const spot = roadSpots(g(h), id)[0]!;
    h.send(me, { type: "harvestBuild", piece: "road", at: spot });
    expect(g(h).edges[spot]).toBe(id);
    expect(g(h).hands[id]).toEqual({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
    expect(board(h, me).last).toMatchObject({ kind: "build", piece: "road", by: id });
    h.send(me, { type: "harvestBuild", piece: "road", at: roadSpots(g(h), id)[0]! });
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    h.send(me, { type: "harvestEnd" });
    expect(active(h)).not.toBe(me);
    expect(g(h).stage).toBe("roll");
  });

  it("on a 7, has everyone over 7 cards put back half, then the robber move and take a card", () => {
    const h = game();
    setup(h);
    for (let i = 0; i < 40; i++) {
      const me = active(h);
      // Load everyone up, so a 7 makes them discard.
      for (const p of g(h).order) g(h).hands[p] = { wood: 2, brick: 2, wool: 2, grain: 2, ore: 1 };
      h.send(me, { type: "harvestRoll" });
      if (g(h).stage !== "discard") {
        h.send(me, { type: "harvestEnd" });
        continue;
      }
      expect(Object.values(g(h).discards)).toEqual([4, 4, 4]);
      h.send(me, { type: "harvestRobber", hex: (g(h).robber + 1) % g(h).hexes.length, victim: null });
      expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
      expect(g(h).stage).toBe("discard");
      const [x] = THREE;
      h.send(x!, { type: "harvestDiscard", cards: { wood: 1 } });
      expect(h.last(x!, "error")).toMatchObject({ code: "badMessage" });
      finishSeven(h);
      expect(g(h).stage).toBe("main");
      expect(g(h).order.every((p) => Object.values(g(h).hands[p]!).reduce((a, b) => a + b) <= 6)).toBe(true);
      return;
    }
    throw new Error("no 7 rolled");
  });
});

describe("trading", () => {
  function inMain(): { h: Harness; me: string; x: string; y: string; ids: { me: string; x: string; y: string } } {
    const h = game();
    setup(h);
    rollNotSeven(h);
    const me = active(h);
    const [x, y] = THREE.filter((n) => n !== me) as [string, string];
    const ids = { me: h.ids.get(me)!, x: h.ids.get(x)!, y: h.ids.get(y)! };
    g(h).hands[ids.me] = { wood: 2, brick: 0, wool: 0, grain: 0, ore: 0 };
    g(h).hands[ids.x] = { wood: 0, brick: 1, wool: 0, grain: 0, ore: 0 };
    g(h).hands[ids.y] = { wood: 0, brick: 1, wool: 0, grain: 0, ore: 1 };
    return { h, me, x, y, ids };
  }

  it("posts an open offer that others accept or counter, and the active player picks whom to trade with", () => {
    const { h, me, x, y, ids } = inMain();
    h.send(x, { type: "harvestOffer", give: { brick: 1 }, want: { wood: 1 } });
    expect(h.last(x, "error")).toMatchObject({ code: "notAllowed" });
    h.send(me, { type: "harvestOffer", give: { wood: 3 }, want: { brick: 1 } });
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    h.send(me, { type: "harvestOffer", give: { wood: 2 }, want: { brick: 1 } });
    const o = board(h, y).offer!;
    expect(o).toMatchObject({ give: { wood: 2 }, want: { brick: 1 }, answers: [] });
    h.send(x, { type: "harvestAnswer", offer: o.id, answer: "accept" });
    h.send(y, { type: "harvestAnswer", offer: o.id, answer: "counter", give: { wood: 1 }, want: { ore: 1 } });
    expect(board(h, me).offer!.answers.map((a) => a.answer)).toEqual(["accept", "counter"]);
    h.send(me, { type: "harvestTrade", offer: o.id, with: ids.y });
    expect(g(h).hands[ids.me]).toMatchObject({ wood: 1, ore: 1 });
    expect(g(h).hands[ids.y]).toMatchObject({ wood: 1, ore: 0, brick: 1 });
    expect(g(h).offer).toBeNull();
    expect(board(h, x).last).toMatchObject({ kind: "trade", by: ids.me, other: ids.y });
    // The offer has closed, so the accept can't be taken up any more.
    h.send(me, { type: "harvestTrade", offer: o.id, with: ids.x });
    expect(h.last(me, "error")).toMatchObject({ code: "wrongPhase" });
  });

  it("won't let a player accept without the cards, or trade with someone who declined", () => {
    const { h, me, x, ids } = inMain();
    h.send(me, { type: "harvestOffer", give: { wood: 1 }, want: { ore: 1 } });
    const o = g(h).offer!;
    h.send(x, { type: "harvestAnswer", offer: o.id, answer: "accept" });
    expect(h.last(x, "error")).toMatchObject({ code: "notAllowed" });
    h.send(x, { type: "harvestAnswer", offer: o.id, answer: "decline" });
    h.send(me, { type: "harvestTrade", offer: o.id, with: ids.x });
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    h.send(me, { type: "harvestOffer", give: { wood: 1 }, want: { wood: 1 } });
    expect(h.last(me, "error")).toMatchObject({ code: "badMessage" });
  });

  it("trades with the bank at 4:1", () => {
    const { h, me, ids } = inMain();
    g(h).hands[ids.me]!.wood = 1;
    h.send(me, { type: "harvestBank", give: "wood", want: "ore" });
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    g(h).hands[ids.me]!.wood = 4;
    g(h).bank.wood -= 2;
    const rate = board(h, me).moves!.rates.wood;
    g(h).hands[ids.me]!.wood = rate;
    h.send(me, { type: "harvestBank", give: "wood", want: "ore" });
    expect(g(h).hands[ids.me]).toMatchObject({ wood: 0, ore: 1 });
  });
});

describe("leaving", () => {
  it("passes the turn on when the active player leaves, and ends the game when one is left", () => {
    const h = game();
    setup(h);
    const me = active(h);
    h.send(me, { type: "leave" });
    expect(g(h).order).toHaveLength(2);
    expect(g(h).stage).toBe("roll");
    expect(active(h)).not.toBe(me);
    h.send(active(h), { type: "leave" });
    expect(h.state.phase).toBe("results");
    expect(g(h).winner).toBe(g(h).order[0]);
  });
});

/** Plays a whole game with every seat played by the bots' logic, the host's too. */
function botGame(players: number, seed: number): { h: Harness; turns: number } {
  const h = new Harness(seed);
  h.join("me");
  for (let i = 1; i < players; i++) h.send("me", { type: "addBot" });
  h.send("me", { type: "voteGame", game: "harvest" });
  h.start("me");
  expect(h.state.phase).toBe("harvest");
  const me = h.state.players.find((p) => p.id === h.ids.get("me"))!;
  const rng = createRng(seed);
  for (let step = 0; step < 40_000 && h.state.phase === "harvest"; step++) {
    const s = g(h);
    const mine = (s.stage.startsWith("setup") ? s.setup[s.setupAt] : s.stage === "special" ? s.special[0] : s.order[s.turn]) === me.id || (s.discards[me.id] ?? 0) > 0;
    const answer = s.stage === "main" && s.offer && s.order[s.turn] !== me.id && !s.offer.answers.some((a) => a.player === me.id);
    if ((mine && s.stage !== "discard") || (s.stage === "discard" && (s.discards[me.id] ?? 0) > 0) || answer) {
      const before = s.ver;
      const m = harvestBotMove(h.state, me, rng);
      if (m) h.send("me", m);
      expect(g(h).ver, `the host's move ${JSON.stringify(m)} was refused: ${JSON.stringify(h.last("me", "error"))}`).toBeGreaterThan(before);
    } else h.runToAlarm();
    if (step % 200 === 0) h.clear();
  }
  return { h, turns: g(h).turnNo };
}

describe("a whole game with testing bots", () => {
  it.each([
    [3, 11],
    [4, 12],
    [5, 13],
    [6, 14],
  ])("with %i players always reaches a winner with 10 points", (players, seed) => {
    const { h, turns } = botGame(players, seed);
    expect(h.state.phase).toBe("results");
    const s = g(h);
    expect(s.winner).not.toBeNull();
    expect(turns).toBeGreaterThan(0);
    const b = h.last("me", "harvestBoard") ?? null;
    const winner = s.winner!;
    const points = (b?.players ?? []).find((p) => p.id === winner)?.points ?? 0;
    expect(points).toBeGreaterThanOrEqual(HARVEST.winPoints);
    // Every card is still accounted for: in hands or in the bank.
    for (const r of ["wood", "brick", "wool", "grain", "ore"] as const) {
      const held = s.order.reduce((a, p) => a + s.hands[p]![r], 0);
      expect(held + s.bank[r]).toBe(HARVEST.bank[s.size]);
    }
  });

  it("finishes games from many seeds without stalling", () => {
    for (let seed = 20; seed < 26; seed++) {
      const { h } = botGame(3 + (seed % 4), seed);
      expect(h.state.phase).toBe("results");
    }
  });
});
