import { TOWNS, type TownsKind, type TownsMove, type TownsPiece, type TownsPlaced } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { Grid, MapIndex, bridgeSpots, buildBridge, endScores, fits, fitsLoose, handOf, holdings, layTile, looseOptions, repairBreach, riverTurn, sabotageSeams, towerSpots, townsOptions, type TownsMap } from "./rules.js";

const t = (kind: TownsKind, x: number, y: number, rot = 0): TownsPlaced => ({ x, y, kind, rot });
const mapOf = (tiles: TownsPlaced[], pieces: TownsPiece[] = [], bend: number | null = null): TownsMap => ({ tiles, pieces, bend });
const none: TownsMove = { kind: "none" };
const follower = (seg: number): TownsMove => ({ kind: "follower", seg });

/** Lays tiles one after another, each with its move, and returns everything that scored. */
function play(map: TownsMap, turns: [string, TownsPlaced, TownsMove?][]) {
  return turns.flatMap(([player, tile, move]) => {
    expect(fits(new Grid(map.tiles), tile.kind, tile.x, tile.y, tile.rot, map.bend), `${tile.kind} at ${tile.x},${tile.y} turned ${tile.rot}`).toBe(true);
    // What scored, without the segments it covered (checked on their own below).
    return layTile(map, player, tile, move ?? none).map((sc) => ({ ...sc, nodes: undefined }));
  });
}

describe("laying a tile", () => {
  it("fits only next to the map, with every side matching", () => {
    const g = new Grid([t("D", 0, 0)]);
    // D: a city on top, a road across. A city edge (E turned upside down) goes on top of it.
    expect(fits(g, "E", 0, -1, 2, null)).toBe(true);
    expect(fits(g, "E", 0, -1, 0, null)).toBe(false);
    // A road must meet the road; a field must meet the field.
    expect(fits(g, "U", 1, 0, 1, null)).toBe(true);
    expect(fits(g, "U", 1, 0, 0, null)).toBe(false);
    expect(fits(g, "B", 0, 1, 0, null)).toBe(true);
    expect(fits(g, "B", 1, 0, 0, null)).toBe(false);
    // Not on top of a tile, not away from the map.
    expect(fits(g, "B", 0, 0, 0, null)).toBe(false);
    expect(fits(g, "B", 2, 2, 0, null)).toBe(false);
  });

  it("lists every place a tile fits, turned every way it fits", () => {
    const opts = townsOptions(mapOf([t("D", 0, 0)]), "B");
    // A monastery is all field: it fits only below D, every way round.
    expect(opts.map((o) => `${o.x},${o.y},${o.rot}`)).toEqual(["0,1,0", "0,1,1", "0,1,2", "0,1,3"]);
    expect(townsOptions(mapOf([t("r1", 0, 0)]), "C")).toEqual([]);
  });

  it("offers a follower only on a feature nobody stands on, and the abbot only on a monastery or garden", () => {
    const map = mapOf([t("D", 0, 0)], [{ player: "a", kind: "follower", tile: 0, seg: 0 }]);
    const above = townsOptions(map, "E").find((o) => o.x === 0 && o.y === -1)!;
    // E's city (0) joins D's city, where a stands; its field (1) is free.
    expect(above).toMatchObject({ rot: 2, follower: [1], abbot: [] });
    const garden = townsOptions(map, "Ug").find((o) => o.x === 1 && o.y === 0)!;
    expect(garden.abbot).toEqual([3]);
    expect(garden.follower).not.toContain(3);
    const monastery = townsOptions(mapOf([t("D", 0, 0)]), "B")[0]!;
    expect(monastery).toMatchObject({ follower: [0, 1], abbot: [0] });
    // Nothing in hand, nothing to put down.
    expect(townsOptions(map, "B", { followers: 0, abbot: false })[0]).toMatchObject({ follower: [], abbot: [] });
    expect(handOf({ ...map, pieces: [...map.pieces, { player: "a", kind: "abbot", tile: 0, seg: 2 }] }, "a")).toEqual({ followers: TOWNS.followers - 1, abbot: false });
  });
});

describe("scoring as features finish", () => {
  it("scores a finished road 1 a tile, and sends its follower home", () => {
    const map = mapOf([t("D", 0, 0)]);
    const scores = play(map, [
      ["a", t("W", 1, 0), follower(0)],
      ["b", t("W", -1, 0)],
    ]);
    expect(scores).toEqual([{ feature: "road", players: ["a"], points: 3, tiles: 3, done: true }]);
    expect(map.pieces).toEqual([]);
  });

  it("scores a finished city 2 a tile and 2 a pennant", () => {
    const map = mapOf([t("D", 0, 0)]);
    expect(play(map, [["a", t("E", 0, -1, 2), follower(0)]])).toEqual([{ feature: "city", players: ["a"], points: 4, tiles: 2, done: true }]);
    const longer = mapOf([t("D", 0, 0)]);
    const scores = play(longer, [
      ["a", t("F", 0, -1, 1), follower(0)],
      ["b", t("E", 0, -2, 2)],
    ]);
    expect(scores).toEqual([{ feature: "city", players: ["a"], points: 2 * 3 + 2, tiles: 3, done: true }]);
  });

  it("scores nothing for a finished feature nobody stands on", () => {
    const map = mapOf([t("D", 0, 0)]);
    expect(play(map, [["a", t("E", 0, -1, 2)]])).toEqual([]);
  });

  it("scores a shared city for everyone tied for the most followers, and only for the most", () => {
    const tied = mapOf([t("E", 0, 0)]);
    const scores = play(tied, [
      ["a", t("E", 1, 0)],
      ["b", t("M", 0, -1, 1)],
      ["c", t("M", 1, -1, 2)],
    ]);
    expect(scores).toEqual([]);
    const pieces = (who: string[]): TownsPiece[] => who.map((player, i) => ({ player, kind: "follower", tile: i, seg: 0 }));
    const build = (who: string[]) => {
      const map = mapOf([t("E", 0, 0), t("E", 1, 0), t("M", 0, -1, 1)], pieces(who));
      return layTile(map, "c", t("M", 1, -1, 2), none).map((sc) => ({ ...sc, nodes: undefined }));
    };
    // Four tiles and two pennants.
    expect(build(["a", "b"])).toEqual([{ feature: "city", players: ["a", "b"], points: 12, tiles: 4, done: true }]);
    expect(build(["a", "b", "a"])).toEqual([{ feature: "city", players: ["a"], points: 12, tiles: 4, done: true }]);
  });

  it("scores a monastery 9 once all eight tiles are round it", () => {
    const map = mapOf([t("B", 0, 0)], [{ player: "a", kind: "follower", tile: 0, seg: 0 }]);
    const ring: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const scores = play(map, ring.map(([x, y]) => ["b", t("B", x, y)] as [string, TownsPlaced]));
    expect(scores).toEqual([{ feature: "monastery", players: ["a"], points: 9, tiles: 9, done: true }]);
    expect(map.pieces).toEqual([]);
  });

  it("scores a garden 9 for its abbot once surrounded, and the abbot comes home", () => {
    const map = mapOf([t("Ug", 0, 0)], [{ player: "a", kind: "abbot", tile: 0, seg: 3 }]);
    const ring: [number, number, TownsKind, number][] = [[0, -1, "U", 0], [0, 1, "U", 0], [1, 0, "B", 0], [-1, 0, "B", 0], [1, 1, "B", 0], [-1, 1, "B", 0], [1, -1, "B", 0], [-1, -1, "B", 0]];
    const scores = play(map, ring.map(([x, y, k, r]) => ["b", t(k, x, y, r)] as [string, TownsPlaced]));
    expect(scores).toEqual([{ feature: "garden", players: ["a"], points: 9, tiles: 9, done: true }]);
    expect(handOf(map, "a").abbot).toBe(true);
  });

  it("takes the abbot back instead of a piece, scoring its monastery as it stands", () => {
    const map = mapOf([t("B", 0, 0), t("B", 1, 0), t("B", 0, 1)], [{ player: "a", kind: "abbot", tile: 0, seg: 0 }]);
    const scores = play(map, [["a", t("B", 1, 1), { kind: "recall" }]]);
    expect(scores).toEqual([{ feature: "monastery", players: ["a"], points: 4, tiles: 4, done: false }]);
    expect(map.pieces).toEqual([]);
  });
});

describe("the end of the game", () => {
  it("scores unfinished roads, cities, monasteries and gardens as they stand", () => {
    const map = mapOf(
      [t("D", 0, 0), t("M", 0, -1, 1), t("B", 0, 1), t("Ug", 1, 1, 0)],
      [
        { player: "a", kind: "follower", tile: 0, seg: 1 },
        { player: "b", kind: "follower", tile: 0, seg: 0 },
        { player: "a", kind: "follower", tile: 2, seg: 0 },
        { player: "b", kind: "abbot", tile: 3, seg: 3 },
      ],
    );
    expect(endScores(map)).toEqual([
      { feature: "road", players: ["a"], points: 1, tiles: 1, done: false },
      // Two tiles and a pennant, unfinished.
      { feature: "city", players: ["b"], points: 3, tiles: 2, done: false },
      { feature: "monastery", players: ["a"], points: 3, tiles: 3, done: false },
      // D and the monastery are next to it, diagonally and to the side.
      { feature: "garden", players: ["b"], points: 3, tiles: 3, done: false },
    ]);
  });

  it("scores each field 3 for every finished city it touches, for the most farmers", () => {
    // D's city finished by E above it. D's top field touches it; its bottom field doesn't.
    const map = mapOf([t("D", 0, 0), t("E", 0, -1, 2), t("M", 1, -1, 0)], [
      { player: "a", kind: "follower", tile: 0, seg: 2 },
      { player: "b", kind: "follower", tile: 0, seg: 3 },
    ]);
    expect(endScores(map)).toEqual([{ feature: "field", players: ["a"], points: 3, tiles: 1, done: false, cities: 1 }]);
    // E's field (above the city) touches it too; a farmer there scores it separately. M's unfinished city doesn't count.
    map.pieces.push({ player: "b", kind: "follower", tile: 1, seg: 1 });
    expect(endScores(map).filter((s) => s.players.includes("b"))).toEqual([{ feature: "field", players: ["b"], points: 3, tiles: 2, done: false, cities: 1 }]);
  });

  it("counts a city a field touches twice only once, and shares a field between tied farmers", () => {
    // H: a city each side of a field. Finish both with E tiles; the one field touches two cities.
    const map = mapOf([t("H", 0, 0), t("E", 1, 0, 3), t("E", -1, 0, 1), t("V", 0, 1, 0)], [
      { player: "a", kind: "follower", tile: 0, seg: 2 },
      { player: "b", kind: "follower", tile: 3, seg: 1 },
    ]);
    const field = endScores(map).find((s) => s.feature === "field")!;
    expect(field).toEqual({ feature: "field", players: ["a", "b"], points: 6, tiles: 2, done: false, cities: 2 });
  });
});

describe("the river", () => {
  it("must carry the river on from its open end", () => {
    const map = mapOf([t("r1", 0, 0)]);
    const opts = townsOptions(map, "r2");
    expect(opts.map((o) => `${o.x},${o.y},${o.rot}`)).toEqual(["0,1,1", "0,1,3"]);
  });

  it("doesn't bend the same way twice running", () => {
    expect(riverTurn("r3", 1, 0)).toBe(1);
    expect(riverTurn("r3", 2, 0)).toBe(3);
    const map = mapOf([t("r1", 0, 0)]);
    expect(townsOptions(map, "r3").map((o) => o.rot)).toEqual([1, 2]);
    play(map, [["a", t("r3", 0, 1, 1)]]);
    expect(map.bend).toBe(1);
    // Heading west now: the next bend must turn left (south), not right (north and back).
    expect(townsOptions(map, "r3").map((o) => `${o.x},${o.y},${o.rot}`)).toEqual(["-1,1,3"]);
    // A straight tile doesn't change which way the next bend may go.
    play(map, [["a", t("r2", -1, 1, 0)]]);
    expect(townsOptions(map, "r3").map((o) => `${o.x},${o.y},${o.rot}`)).toEqual(["-2,1,3"]);
  });

  it("splits the fields: nobody stands on the river, and the banks are different fields", () => {
    const g = new Grid([t("r2", 0, 0)]);
    const north = g.feature({ tile: 0, seg: 0 });
    expect(north.nodes).toEqual([{ tile: 0, seg: 0 }]);
    // A city on one bank: the field between it and the river is its own, apart from the far bank.
    const map = mapOf([t("r2", 0, 0)]);
    play(map, [["a", t("r9", 1, 0, 0), follower(1)]]);
    expect(new Grid(map.tiles).feature({ tile: 1, seg: 1 }).nodes).toEqual([{ tile: 1, seg: 1 }, { tile: 0, seg: 0 }]);
    expect(new Grid(map.tiles).feature({ tile: 1, seg: 2 }).nodes).toEqual([{ tile: 1, seg: 2 }, { tile: 0, seg: 1 }]);
  });
});

describe("who holds what", () => {
  it("lists every road, city and field with pieces on it and who has the most there, and remembers finished ones", () => {
    const map = mapOf([t("D", 0, 0)]);
    // A follower on the start tile's road, and a farmer in its field below the road.
    map.pieces = [
      { player: "a", kind: "follower", tile: 0, seg: 1 },
      { player: "b", kind: "follower", tile: 0, seg: 3 },
    ];
    const held = holdings(new MapIndex(map));
    expect(held).toEqual([
      { players: ["a"], nodes: [{ tile: 0, seg: 1 }] },
      { players: ["b"], nodes: [{ tile: 0, seg: 3 }] },
    ]);
    // Closing the city on top: what scored says which segments it covered.
    const scored = layTile(map, "c", t("E", 0, -1, 2), follower(0));
    expect(scored[0]).toMatchObject({ feature: "city", players: ["c"], nodes: [{ tile: 1, seg: 0 }, { tile: 0, seg: 0 }] });
  });
});

describe("power pieces", () => {
  // The start tile: a city on top, a road across. A follower in its city.
  const start = () => mapOf([t("D", 0, 0)], [{ player: "a", kind: "follower", tile: 0, seg: 0 }]);
  const monastery = t("B", 0, -1);

  it("lets a mason lay a tile where it doesn't fit, and a side that doesn't match closes the city", () => {
    const map = start();
    const grid = new Grid(map.tiles);
    expect(fits(grid, "B", 0, -1, 0, null)).toBe(false);
    expect(fitsLoose(grid, "B", 0, -1)).toBe(true);
    expect(fitsLoose(grid, "r2", 0, -1)).toBe(false);
    expect(looseOptions(map, "B", { followers: 7, abbot: true }, "mason").some((o) => o.x === 0 && o.y === -1)).toBe(true);
    const scored = layTile(map, "b", monastery, none);
    expect(scored).toMatchObject([{ feature: "city", players: ["a"], points: 2, tiles: 1, done: true }]);
    expect(map.pieces).toEqual([]);
  });

  it("lets a saboteur breach the wall instead, so the city stays open until a mason repairs it", () => {
    const map = start();
    const seams = sabotageSeams(new Grid(map.tiles), map.effects, monastery);
    expect(seams).toEqual([{ tile: 0, side: 0 }]);
    map.effects = { breaches: seams.map((b) => ({ ...b, player: "b" })), bridges: [], towers: [] };
    expect(layTile(map, "b", monastery, none)).toEqual([]);
    expect(new Grid(map.tiles, undefined, map.effects).feature({ tile: 0, seg: 0 })).toMatchObject({ open: 3, done: false });
    expect(looseOptions(map, "B", { followers: 7, abbot: true }, "saboteur")).toEqual([]);
    expect(repairBreach(map, 0)).toMatchObject([{ feature: "city", players: ["a"], points: 2, done: true }]);
    expect(map.effects.breaches).toEqual([]);
  });

  it("keeps a saboteur off a city with a watchtower on it", () => {
    const map = start();
    expect(towerSpots(map, "a")).toEqual([{ tile: 0, seg: 0 }]);
    expect(towerSpots(map, "b")).toEqual([]);
    map.effects = { breaches: [], bridges: [], towers: [{ tile: 0, seg: 0, player: "a" }] };
    expect(towerSpots(map, "a")).toEqual([]);
    expect(sabotageSeams(new Grid(map.tiles, undefined, map.effects), map.effects, monastery)).toEqual([]);
  });

  it("bridges a road across a tile whose sides are fields, joining the roads either side", () => {
    // A road coming in from the west, a monastery in the middle, a road going on to the east.
    const map = mapOf([t("U", -1, 0, 1), t("B", 0, 0), t("U", 1, 0, 1)], [{ player: "a", kind: "follower", tile: 0, seg: 0 }]);
    expect(bridgeSpots(map)).toEqual([{ tile: 1, axis: 1 }]);
    expect(new Grid(map.tiles).feature({ tile: 0, seg: 0 }).nodes).toHaveLength(1);
    expect(buildBridge(map, "a", 1, 1)).toEqual([]);
    const road = new Grid(map.tiles, undefined, map.effects).feature({ tile: 0, seg: 0 });
    expect(road.nodes.map((n) => n.tile).sort()).toEqual([0, 2]);
    expect(road.open).toBe(2);
    expect(bridgeSpots(map)).toEqual([]);
    // Another follower can't go on the road across the bridge.
    const index = new MapIndex(map);
    expect(index.occupied(t("U", 2, 0, 1), 0)).toBe(true);
  });
});
