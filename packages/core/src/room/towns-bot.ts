import { TOWNS, townsTile, type ClientMessageBody, type TownsKind, type TownsMove, type TownsPlaced } from "@dtg/protocol";
import { MapIndex, featurePoints, handOf, layTile, townsOptions, type TownsMap } from "../lib/towns/rules.js";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Tile Towns: on its turn a bot tries every place the tile fits and every piece it could put
 * down, and takes what scores it the most right away (less what it hands anyone else). A follower on
 * something unfinished counts for part of what it could be worth, so a bot puts one down when it pays and
 * keeps a couple in hand. Playing with a hand of tiles, it weighs every tile in it the same way.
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
  const map: TownsMap = { tiles: g.tiles, pieces: g.pieces, bend: g.bend };
  const hand = handOf(map, bot.id, g.followers ?? TOWNS.followers);
  const index = new MapIndex(map);
  let best: { value: number; msg: ClientMessageBody } | null = null;
  for (const kind of kinds)
    for (const o of townsOptions(map, kind, hand, index)) {
      const placed: TownsPlaced = { x: o.x, y: o.y, kind, rot: o.rot };
      const moves: TownsMove[] = [{ kind: "none" }, ...o.follower.map((seg) => ({ kind: "follower" as const, seg })), ...o.abbot.map((seg) => ({ kind: "abbot" as const, seg }))];
      if (!hand.abbot) moves.push({ kind: "recall" });
      for (const move of moves) {
        const trial: TownsMap = { tiles: map.tiles, pieces: map.pieces, bend: map.bend };
        const scores = layTile(trial, bot.id, placed, move, index.grid);
        let value = 0;
        for (const sc of scores) for (const p of sc.players) value += p === bot.id ? sc.points : -sc.points / 2;
        value += hope(trial, index, placed, bot.id, move, hand.followers) + rng.next() * 0.5;
        if (!best || value > best.value) best = { value, msg: { type: "townsPlace", turn: g.turn, x: o.x, y: o.y, rot: o.rot, move, ...(held ? { kind } : {}) } };
      }
    }
  return best?.msg ?? null;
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
