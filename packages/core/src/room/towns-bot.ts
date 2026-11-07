import { TOWNS, townsTile, type ClientMessageBody, type TownsKind, type TownsMove, type TownsOption, type TownsPlaced, type TownsPowerUse } from "@dtg/protocol";
import { MapIndex, bridgeSpots, featurePoints, handOf, layTile, looseOptions, majority, sabotageSeams, towerSpots, townsOptions, type TownsMap } from "../lib/towns/rules.js";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Tile Towns: on its turn a bot tries every place the tile fits and every piece it could put
 * down, and takes what scores it the most right away (less what it hands anyone else). A follower on
 * something unfinished counts for part of what it could be worth, so a bot puts one down when it pays and
 * keeps a couple in hand. Playing with a hand of tiles, it weighs every tile in it the same way.
 *
 * With power pieces a bot repairs a breach in a city it holds, breaches a sizeable city someone else holds, uses a
 * mason when laying the tile anywhere is clearly worth more, guards a city of three tiles or more with a watchtower,
 * and bridges a road it holds.
 */
export function townsBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.towns;
  if (!g || state.phase !== "townsTurn" || g.order[g.seat] !== bot.id) return null;
  if (!g.tile && !(g.hands?.[bot.id]?.length ?? 0)) return null;
  return { key: `tt${g.turn}`, min: 1500, max: 3500 };
}

export function townsBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.towns;
  if (!g) return null;
  const held = g.hands ? (g.hands[bot.id] ?? []) : null;
  const kinds: TownsKind[] = held ? [...new Set(held)] : g.tile ? [g.tile] : [];
  const map: TownsMap = { tiles: g.tiles, pieces: g.pieces, bend: g.bend, ...(g.effects ? { effects: g.effects } : {}) };
  const hand = handOf(map, bot.id, g.followers ?? TOWNS.followers);
  const index = new MapIndex(map);
  type Choice = { value: number; msg: Extract<ClientMessageBody, { type: "townsPlace" }> };
  /** The best way to lay a tile in one of these places, and what it is worth. */
  const bestOf = (kind: TownsKind, options: readonly TownsOption[], power?: TownsPowerUse): Choice | null => {
    let best: Choice | null = null;
    for (const o of options) {
      const placed: TownsPlaced = { x: o.x, y: o.y, kind, rot: o.rot };
      const moves: TownsMove[] = [{ kind: "none" }, ...o.follower.map((seg) => ({ kind: "follower" as const, seg })), ...o.abbot.map((seg) => ({ kind: "abbot" as const, seg }))];
      if (!hand.abbot) moves.push({ kind: "recall" });
      for (const move of moves) {
        const trial: TownsMap = { ...map };
        const scores = layTile(trial, bot.id, placed, move, index.grid);
        let value = 0;
        for (const sc of scores) for (const p of sc.players) value += p === bot.id ? sc.points : -sc.points / 2;
        value += hope(trial, index, placed, bot.id, move, hand.followers) + rng.next() * 0.5;
        if (!best || value > best.value) best = { value, msg: { type: "townsPlace", turn: g.turn, x: o.x, y: o.y, rot: o.rot, move, ...(held ? { kind } : {}), ...(power ? { power } : {}) } };
      }
    }
    return best;
  };
  let best: Choice | null = null;
  for (const kind of kinds) {
    const c = bestOf(kind, townsOptions(map, kind, hand, index));
    if (c && (!best || c.value > best.value)) best = c;
  }
  const powers = g.powers?.[bot.id];
  if (!powers || !best) return best?.msg ?? null;
  const holds = (nodes: { tile: number; seg: number }[]): boolean => majority(map.pieces, nodes).includes(bot.id);
  const cityAt = (tile: number, side: number) => index.grid.feature({ tile, seg: index.grid.owner(tile, side * 3 + 1) });

  // Repair a breach in a city it holds.
  if (powers.mason > 0) {
    const breach = (map.effects?.breaches ?? []).findIndex((b) => holds(cityAt(b.tile, b.side).nodes));
    if (breach >= 0) return { ...best.msg, power: { kind: "repair", breach } };
  }
  // Breach a city of three tiles or more that someone else holds.
  if (powers.saboteur > 0 && kinds[0] && !townsTile(kinds[0]).river) {
    const kind = kinds[0];
    let top: { value: number; o: TownsOption } | null = null;
    for (const o of capped(looseOptions(map, kind, hand, "saboteur", index), rng)) {
      let value = 0;
      for (const b of sabotageSeams(index.grid, map.effects, { x: o.x, y: o.y, kind, rot: o.rot })) {
        const f = cityAt(b.tile, b.side);
        const who = majority(map.pieces, f.nodes);
        if (who.length > 0 && !who.includes(bot.id)) value += f.tiles * 2;
      }
      if (!top || value > top.value) top = { value, o };
    }
    if (top && top.value >= 6) return { type: "townsPlace", turn: g.turn, x: top.o.x, y: top.o.y, rot: top.o.rot, move: { kind: "none" }, ...(held ? { kind } : {}), power: { kind: "saboteur" } };
  }
  // Lay the tile anywhere, when that is clearly worth more.
  if (powers.mason > 0) {
    for (const kind of kinds) {
      if (townsTile(kind).river) continue;
      const c = bestOf(kind, capped(looseOptions(map, kind, hand, "mason", index), rng), { kind: "mason" });
      if (c && c.value >= best.value + 5) return c.msg;
    }
  }
  // Guard a city of three tiles or more.
  if (powers.watchtower > 0) {
    const spot = towerSpots(map, bot.id, index).find((n) => index.grid.feature(n).tiles >= 3);
    if (spot) return { ...best.msg, power: { kind: "watchtower", tile: spot.tile, seg: spot.seg } };
  }
  // Bridge a road it holds.
  if (powers.bridge > 0) {
    const spot = bridgeSpots(map, index).find((b) => [b.axis, b.axis + 2].some((side) => {
      const next = index.grid.beyond(b.tile, side);
      if (next === undefined) return false;
      return holds(index.grid.feature({ tile: next, seg: index.grid.owner(next, ((side + 2) % 4) * 3 + 1) }).nodes);
    }));
    if (spot) return { ...best.msg, power: { kind: "bridge", tile: spot.tile, axis: spot.axis } };
  }
  return best.msg;
}

/** At most a few hundred places, picked at random, so a bot thinks quickly on a big map. */
function capped<T>(list: T[], rng: Rng, most = 300): T[] {
  if (list.length <= most) return list;
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(rng.next() * (i + 1));
    [out[i], out[k]] = [out[k]!, out[i]!];
  }
  return out.slice(0, most);
}

/**
 * What a piece just put down might still be worth, if it is still on the map; nothing for one held back.
 * `trial` is the map after the move; `index` is the map before it, which stands in for a field's cities.
 */
function hope(trial: TownsMap, index: MapIndex, placed: TownsPlaced, bot: string, move: TownsMove, followers: number): number {
  if (move.kind === "recall") return -3;
  if (move.kind === "none") return 0;
  const tile = trial.tiles.length - 1;
  if (!trial.pieces.some((p) => p.tile === tile && p.seg === move.seg && p.player === bot)) return 0;
  const type = townsTile(placed.kind).segments[move.seg]!.type;
  // The last followers are worth keeping for something that will finish soon.
  const spare = followers > 2 ? 1 : 0.4;
  if (type === "monastery" || type === "garden") {
    let around = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && index.grid.at(placed.x + dx, placed.y + dy) !== undefined) around++;
    return (1 + around + 2) * 0.6 * (move.kind === "abbot" ? 1 : spare) - 1;
  }
  if (type === "field") {
    const cities = new Set<number>();
    for (const id of index.joins(placed, move.seg)) for (const c of index.fieldCities(id)) cities.add(c);
    return cities.size * 2 * spare - 1.5;
  }
  const f = index.grid.with(placed).feature({ tile, seg: move.seg });
  return ((featurePoints(f) + (f.type === "city" ? 2 : 1)) * 0.5 - f.open * 0.3) * spare - 1;
}
