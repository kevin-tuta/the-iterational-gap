import { HARVEST, HARVEST_DECK, HARVEST_HARBOURS, HARVEST_LAND, HARVEST_NUMBERS, HARVEST_TERRAINS, harbourEdges, harvestGeometry, harvestPips, harvestSizeFor, type HarvestSize } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { createRng } from "../../shared/rng.js";
import type { HarvestState } from "../../shared/types.js";
import { beginnerBoard, fairNumbers, randomBoard } from "./board.js";
import {
  bankRate,
  build,
  buildSpots,
  checkWin,
  discardsFor,
  endTurn,
  longestRoad,
  monopoly,
  newHarvest,
  passSpecial,
  playable,
  produce,
  publicPoints,
  removePlayer,
  rob,
  roadSpots,
  settlementSpots,
  setupNext,
  setupProduce,
  totalPoints,
  updateLargestArmy,
  victimsAt,
} from "./rules.js";

const SIZES: HarvestSize[] = ["small", "large"];
const P3 = ["a", "b", "c"];

/** A game past setup with nothing on the board, `a` to play and the dice rolled. */
function blank(players = P3, size: HarvestSize = "small"): HarvestState {
  const g = newHarvest(players, "beginner", size, createRng(1));
  g.order = [...players];
  g.colours = Object.fromEntries(players.map((p, i) => [p, i]));
  g.setupAt = g.setup.length;
  g.turn = 0;
  g.turnNo = 1;
  g.stage = "main";
  return g;
}

/** A path of `n` edges round the coast, starting `from` edges in, and its corners in order. */
function path(size: HarvestSize, from: number, n: number): { edges: number[]; corners: number[] } {
  const geo = harvestGeometry(size);
  const edges = geo.coast.slice(from, from + n);
  const [e0, e1] = [geo.edges[edges[0]!]!, geo.edges[edges[1]!]!];
  const corners = [[e1.a, e1.b].includes(e0.a) ? e0.b : e0.a];
  for (const e of edges) {
    const edge = geo.edges[e]!;
    corners.push(edge.a === corners.at(-1) ? edge.b : edge.a);
  }
  return { edges, corners };
}

describe("the board's shape", () => {
  it("has 19 hexes for 3–4 players and 30 for 5–6, with the corners and edges a hex board has", () => {
    expect(harvestSizeFor(3)).toBe("small");
    expect(harvestSizeFor(4)).toBe("small");
    expect(harvestSizeFor(5)).toBe("large");
    expect(harvestSizeFor(6)).toBe("large");
    const small = harvestGeometry("small");
    expect([small.hexes.length, small.vertices.length, small.edges.length, small.coast.length]).toEqual([19, 54, 72, 30]);
    const large = harvestGeometry("large");
    expect([large.hexes.length, large.vertices.length, large.edges.length, large.coast.length]).toEqual([30, 80, 109, 38]);
    for (const geo of [small, large]) {
      // Every corner touches 1 to 3 hexes and 2 or 3 edges; every edge 1 or 2 hexes; the coast is one loop.
      for (const v of geo.vertices) {
        expect(v.hexes.length).toBeGreaterThanOrEqual(1);
        expect(v.hexes.length).toBeLessThanOrEqual(3);
        expect([2, 3]).toContain(v.edges.length);
      }
      expect(geo.edges.every((e) => e.hexes.length === 1 || e.hexes.length === 2)).toBe(true);
      expect(new Set(geo.coast).size).toBe(geo.coast.length);
      expect(geo.coast.length).toBe(geo.edges.filter((e) => e.hexes.length === 1).length);
      expect(geo.hexes.every((h) => h.corners.length === 6 && new Set(h.corners).size === 6)).toBe(true);
    }
  });

  it("puts 9 harbours round the small board and 11 round the large one, never two on a corner", () => {
    for (const size of SIZES) {
      const edges = harbourEdges(size);
      expect(edges).toHaveLength(HARVEST_HARBOURS[size].length);
      const geo = harvestGeometry(size);
      const corners = edges.flatMap((e) => [geo.edges[e]!.a, geo.edges[e]!.b]);
      expect(new Set(corners).size).toBe(corners.length);
      expect(edges.every((e) => geo.edges[e]!.hexes.length === 1)).toBe(true);
    }
    expect(HARVEST_HARBOURS.small.filter((k) => k === "any")).toHaveLength(4);
    expect(HARVEST_HARBOURS.large.filter((k) => k === "any")).toHaveLength(5);
  });

  it("counts the dots on a number token", () => {
    expect([2, 3, 6, 7, 8, 12].map(harvestPips)).toEqual([1, 2, 5, 0, 5, 1]);
  });
});

describe("boards", () => {
  const check = (size: HarvestSize, hexes: { terrain: string; number: number | null }[]) => {
    for (const t of HARVEST_TERRAINS) expect(hexes.filter((h) => h.terrain === t)).toHaveLength(HARVEST_LAND[size][t]);
    expect(hexes.filter((h) => h.number !== null).map((h) => h.number).sort((a, b) => a! - b!)).toEqual([...HARVEST_NUMBERS[size]]);
    expect(hexes.every((h) => (h.terrain === "desert") === (h.number === null))).toBe(true);
  };

  it("has a beginner's layout for each size: the standard land and numbers, fair, the same every game", () => {
    for (const size of SIZES) {
      const b = beginnerBoard(size);
      check(size, b.hexes);
      expect(fairNumbers(size, b.hexes)).toBe(true);
      expect(b.hexes[b.robber]!.terrain).toBe("desert");
      expect(beginnerBoard(size)).toEqual(b);
      expect(b.harbours.map((h) => h.kind).sort()).toEqual([...HARVEST_HARBOURS[size]].sort());
    }
  });

  it("shuffles a random board fairly: never a 6 next to an 8, the robber on the desert", () => {
    for (const size of SIZES) {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 60; seed++) {
        const b = randomBoard(size, createRng(seed));
        check(size, b.hexes);
        expect(fairNumbers(size, b.hexes)).toBe(true);
        expect(b.hexes[b.robber]!.terrain).toBe("desert");
        expect(b.harbours.map((h) => h.kind).sort()).toEqual([...HARVEST_HARBOURS[size]].sort());
        seen.add(JSON.stringify(b.hexes));
      }
      expect(seen.size).toBe(60);
    }
  });

  it("sets out the pieces, the bank and the development deck", () => {
    for (const size of SIZES) {
      const g = newHarvest(P3, "random", size, createRng(4));
      expect(g.bank.wood).toBe(HARVEST.bank[size]);
      expect(g.deck).toHaveLength(Object.values(HARVEST_DECK[size]).reduce((a, b) => a + b, 0));
      expect(g.deck.filter((c) => c === "knight")).toHaveLength(HARVEST_DECK[size].knight);
    }
    expect(Object.values(HARVEST_DECK.small).reduce((a, b) => a + b)).toBe(25);
    expect(Object.values(HARVEST_DECK.large).reduce((a, b) => a + b)).toBe(34);
  });
});

describe("setting up", () => {
  it("goes in snake order, keeps settlements two apart, and pays out for the second settlement", () => {
    const g = newHarvest(P3, "beginner", "small", createRng(2));
    const seats = [...g.order];
    expect(g.setup).toEqual([...seats, ...[...seats].reverse()]);
    const geo = harvestGeometry("small");
    const placed: number[] = [];
    for (let i = 0; i < g.setup.length; i++) {
      const p = g.setup[g.setupAt]!;
      const spots = settlementSpots(g, p, true);
      for (const v of placed) {
        expect(spots).not.toContain(v);
        for (const w of geo.vertices[v]!.near) expect(spots).not.toContain(w);
      }
      // A corner on three land hexes, for a full payout.
      const v = spots.find((x) => geo.vertices[x]!.hexes.length === 3 && geo.vertices[x]!.hexes.every((h) => g.hexes[h]!.terrain !== "desert"))!;
      build(g, p, "settlement", v);
      g.lastSettlement = v;
      placed.push(v);
      if (i >= seats.length) {
        const got = setupProduce(g, p, v);
        expect(Object.values(got).reduce((a, b) => a + b!, 0)).toBe(3);
      }
      setupNext(g);
      expect(g.stage).toBe("setupRoad");
      const roads = roadSpots(g, p);
      expect(roads.every((e) => [geo.edges[e]!.a, geo.edges[e]!.b].includes(v))).toBe(true);
      build(g, p, "road", roads[0]!);
      setupNext(g);
    }
    expect(g.stage).toBe("roll");
    expect(g.turnNo).toBe(1);
    for (const p of seats) expect(Object.values(g.hands[p]!).reduce((a, b) => a + b)).toBe(3);
  });
});

describe("rolling", () => {
  const hexWith = (g: HarvestState, n: number): number => g.hexes.findIndex((h) => h.number === n);

  it("pays 1 a settlement and 2 a city next to the number, nothing under the robber", () => {
    const g = blank();
    const h = hexWith(g, 9);
    const [v1, , v3] = harvestGeometry("small").hexes[h]!.corners;
    g.vertices[v1!] = { owner: "a", city: false };
    g.vertices[v3!] = { owner: "b", city: true };
    const r = g.hexes[h]!.terrain === "fields" ? "grain" : "wood";
    const other = g.hexes.findIndex((x, i) => i !== h && x.number === 9);
    for (const v of harvestGeometry("small").hexes[other]!.corners) g.vertices[v] = null;
    const before = { a: g.hands.a![r], b: g.hands.b![r] };
    produce(g, 9);
    expect(g.hands.a![r] - before.a).toBeGreaterThanOrEqual(1);
    expect(g.hands.b![r] - before.b).toBeGreaterThanOrEqual(2);
    const total = Object.values(g.hands.a!).reduce((x, y) => x + y) + Object.values(g.hands.b!).reduce((x, y) => x + y);
    g.robber = h;
    produce(g, 9);
    expect(Object.values(g.hands.a!).reduce((x, y) => x + y) + Object.values(g.hands.b!).reduce((x, y) => x + y)).toBe(total);
  });

  it("pays nobody a resource the bank can't cover for everyone, unless only one player is owed it", () => {
    const g = blank();
    const h = hexWith(g, 10);
    const r = "ore";
    g.hexes = g.hexes.map((x, i) => (i === h ? { terrain: "mountains", number: 10 } : x.number === 10 ? { ...x, number: 3 } : x));
    const [v1, , v3] = harvestGeometry("small").hexes[h]!.corners;
    g.vertices[v1!] = { owner: "a", city: true };
    g.vertices[v3!] = { owner: "b", city: true };
    g.bank[r] = 3;
    produce(g, 10);
    expect([g.hands.a![r], g.hands.b![r], g.bank[r]]).toEqual([0, 0, 3]);
    g.vertices[v3!] = null;
    g.bank[r] = 1;
    produce(g, 10);
    expect([g.hands.a![r], g.bank[r]]).toEqual([1, 0]);
  });

  it("makes everyone with more than 7 cards put back half, rounded down", () => {
    const g = blank();
    g.hands.a = { wood: 4, brick: 4, wool: 0, grain: 0, ore: 1 };
    g.hands.b = { wood: 7, brick: 0, wool: 0, grain: 0, ore: 0 };
    g.hands.c = { wood: 2, brick: 2, wool: 2, grain: 2, ore: 0 };
    expect(discardsFor(g)).toEqual({ a: 4, c: 4 });
  });
});

describe("the robber", () => {
  it("has to move, and takes a card from someone next to its new hex", () => {
    const g = blank();
    const h = g.hexes.findIndex((_, i) => i !== g.robber);
    const [v1, , v3] = harvestGeometry("small").hexes[h]!.corners;
    g.vertices[v1!] = { owner: "b", city: false };
    g.vertices[v3!] = { owner: "a", city: false };
    expect(victimsAt(g, "a", h)).toEqual([]);
    g.hands.b = { wood: 0, brick: 2, wool: 0, grain: 0, ore: 0 };
    expect(victimsAt(g, "a", h)).toEqual(["b"]);
    expect(rob(g, "a", h, "b", createRng(3))).toBe("brick");
    expect([g.hands.a!.brick, g.hands.b!.brick, g.robber]).toEqual([1, 1, h]);
  });
});

describe("building", () => {
  it("needs a road to build on, the distance rule, and the cards", () => {
    const g = blank();
    const { edges, corners } = path("small", 0, 3);
    g.vertices[corners[0]!] = { owner: "a", city: false };
    g.edges[edges[0]!] = "a";
    expect(buildSpots(g, "a").roads).toEqual([]);
    g.hands.a = { wood: 1, brick: 1, wool: 1, grain: 1, ore: 0 };
    expect(buildSpots(g, "a").roads).toContain(edges[1]);
    // One edge from a settlement is too close; two is fine once a road reaches it.
    expect(buildSpots(g, "a").settlements).toEqual([]);
    g.edges[edges[1]!] = "a";
    expect(buildSpots(g, "a").settlements).toEqual([corners[2]]);
    build(g, "a", "settlement", corners[2]!);
    expect(g.hands.a).toEqual({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
    expect(publicPoints(g, "a")).toBe(2);
    g.hands.a = { wood: 0, brick: 0, wool: 0, grain: 2, ore: 3 };
    expect(buildSpots(g, "a").cities.sort()).toEqual([corners[0], corners[2]].sort());
    build(g, "a", "city", corners[0]!);
    expect(publicPoints(g, "a")).toBe(3);
  });

  it("doesn't let a road run on through someone else's settlement", () => {
    const g = blank();
    const { edges, corners } = path("small", 0, 2);
    g.vertices[corners[0]!] = { owner: "a", city: false };
    g.edges[edges[0]!] = "a";
    g.vertices[corners[1]!] = { owner: "b", city: false };
    g.hands.a = { wood: 5, brick: 5, wool: 0, grain: 0, ore: 0 };
    expect(buildSpots(g, "a").roads).not.toContain(edges[1]);
  });

  it("stops at 15 roads, 5 settlements and 4 cities", () => {
    const g = blank();
    g.hands.a = { wood: 9, brick: 9, wool: 9, grain: 9, ore: 9 };
    const mine = g.vertices.map((_, i) => i).filter((v) => v % 3 === 0).slice(0, 5);
    for (const v of mine) g.vertices[v] = { owner: "a", city: false };
    expect(buildSpots(g, "a").settlements).toEqual([]);
    for (const v of mine.slice(0, 4)) g.vertices[v] = { owner: "a", city: true };
    expect(buildSpots(g, "a").cities).toEqual([]);
  });
});

describe("trading with the bank", () => {
  it("is 4:1, 3:1 at a harbour, and 2:1 at a harbour for that resource", () => {
    const g = blank();
    const geo = harvestGeometry("small");
    expect(bankRate(g, "a", "wood")).toBe(4);
    const any = g.harbours.find((h) => h.kind === "any")!;
    g.vertices[geo.edges[any.edge]!.a] = { owner: "a", city: false };
    expect(bankRate(g, "a", "wood")).toBe(3);
    const ore = g.harbours.find((h) => h.kind === "ore")!;
    g.vertices[geo.edges[ore.edge]!.b] = { owner: "a", city: false };
    expect([bankRate(g, "a", "ore"), bankRate(g, "a", "wool"), bankRate(g, "b", "ore")]).toEqual([2, 3, 4]);
  });
});

describe("development cards", () => {
  it("plays one a turn, never one bought this turn, and only a knight before the roll", () => {
    const g = blank();
    g.dev.a = [{ card: "knight", turn: 1 }, { card: "monopoly", turn: 0 }, { card: "point", turn: 0 }];
    expect(playable(g, "a")).toEqual(["monopoly"]);
    g.turnNo = 2;
    expect(playable(g, "a")).toEqual(["knight", "monopoly"]);
    g.stage = "roll";
    expect(playable(g, "a")).toEqual(["knight"]);
    g.devPlayed = true;
    expect(playable(g, "a")).toEqual([]);
    expect(playable(g, "b")).toEqual([]);
  });

  it("monopoly takes every card of a resource from everyone else", () => {
    const g = blank();
    g.hands.b!.ore = 3;
    g.hands.c!.ore = 2;
    expect(monopoly(g, "a", "ore")).toBe(5);
    expect([g.hands.a!.ore, g.hands.b!.ore, g.hands.c!.ore]).toEqual([5, 0, 0]);
  });

  it("counts victory point cards for their owner only", () => {
    const g = blank();
    g.dev.a = [{ card: "point", turn: 0 }];
    expect([publicPoints(g, "a"), totalPoints(g, "a")]).toEqual([0, 1]);
  });
});

describe("the bonus cards", () => {
  it("measures the longest unbroken road, and an opponent's settlement breaks it", () => {
    const g = blank();
    const { edges, corners } = path("small", 0, 6);
    for (const e of edges) g.edges[e] = "a";
    expect(longestRoad(g, "a")).toBe(6);
    g.vertices[corners[3]!] = { owner: "b", city: false };
    expect(longestRoad(g, "a")).toBe(3);
    // Its own settlement doesn't.
    g.vertices[corners[3]!] = { owner: "a", city: false };
    expect(longestRoad(g, "a")).toBe(6);
  });

  it("gives longest road at 5, keeps it with the holder on a tie, and moves it for a longer road", () => {
    const g = blank();
    const first = path("small", 0, 5);
    for (const e of first.edges.slice(0, 4)) build(g, "a", "road", e);
    expect(g.longestRoad).toBeNull();
    build(g, "a", "road", first.edges[4]!);
    expect(g.longestRoad).toBe("a");
    expect(publicPoints(g, "a")).toBe(2);
    const second = path("small", 15, 6);
    for (const e of second.edges.slice(0, 5)) build(g, "b", "road", e);
    expect(g.longestRoad).toBe("a");
    build(g, "b", "road", second.edges[5]!);
    expect(g.longestRoad).toBe("b");
    expect(g.last).toMatchObject({ kind: "longestRoad", by: "b", count: 6 });
  });

  it("gives largest army at 3 knights, and moves it only for more", () => {
    const g = blank();
    g.knights.a = 2;
    updateLargestArmy(g, "a");
    expect(g.largestArmy).toBeNull();
    g.knights.a = 3;
    updateLargestArmy(g, "a");
    expect(g.largestArmy).toBe("a");
    g.knights.b = 3;
    updateLargestArmy(g, "b");
    expect(g.largestArmy).toBe("a");
    g.knights.b = 4;
    updateLargestArmy(g, "b");
    expect(g.largestArmy).toBe("b");
  });
});

describe("turns and the win", () => {
  it("wins at 10 points, counting hidden victory points, only on your own turn", () => {
    const g = blank();
    g.vertices[0] = { owner: "b", city: true };
    g.dev.b = Array.from({ length: 5 }, () => ({ card: "point" as const, turn: 0 }));
    g.largestArmy = "b";
    g.knights.b = 3;
    g.vertices[10] = { owner: "b", city: false };
    expect(totalPoints(g, "b")).toBe(10);
    expect(checkWin(g)).toBe(false);
    endTurn(g);
    expect(g.stage).toBe("over");
    expect(g.winner).toBe("b");
  });

  it("has a build phase for everyone else between turns with 5–6 players", () => {
    const players = ["a", "b", "c", "d", "e"];
    const g = blank(players, "large");
    endTurn(g);
    expect(g.stage).toBe("special");
    expect(g.special).toEqual(["b", "c", "d", "e"]);
    for (let i = 0; i < 4; i++) passSpecial(g);
    expect(g.stage).toBe("roll");
    expect(g.order[g.turn]).toBe("b");
  });

  it("takes a player who leaves out of the game and passes their turn on", () => {
    const g = blank(["a", "b", "c", "d"]);
    g.vertices[5] = { owner: "a", city: false };
    g.hands.a!.wood = 3;
    g.bank.wood -= 3;
    removePlayer(g, "a");
    expect(g.order).toEqual(["b", "c", "d"]);
    expect(g.order[g.turn]).toBe("b");
    expect(g.stage).toBe("roll");
    expect(g.vertices[5]).toBeNull();
    expect(g.bank.wood).toBe(HARVEST.bank.small);
    removePlayer(g, "d");
    expect(g.order[g.turn]).toBe("b");
  });
});
