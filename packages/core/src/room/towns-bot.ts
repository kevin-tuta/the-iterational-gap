import { townsTile, type ClientMessageBody, type TownsMove } from "@dtg/protocol";
import { Grid, cloisterPoints, featurePoints, handOf, layTile, townsOptions, type TownsMap } from "../lib/towns/rules.js";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Tile Towns: on its turn a bot tries every place the tile fits and every piece it could put
 * down, and takes what scores it the most right away (less what it hands anyone else). A follower on
 * something unfinished counts for part of what it could be worth, so a bot puts one down when it pays and
 * keeps a couple in hand.
 */
export function townsBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.towns;
  if (!g || state.phase !== "townsTurn" || !g.tile || g.order[g.seat] !== bot.id) return null;
  return { key: `tt${g.turn}`, min: 1500, max: 3500 };
}

export function townsBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.towns;
  if (!g || !g.tile) return null;
  const map: TownsMap = { tiles: g.tiles, pieces: g.pieces, bend: g.bend };
  const hand = handOf(map, bot.id);
  let best: { value: number; msg: ClientMessageBody } | null = null;
  for (const o of townsOptions(map, g.tile, hand)) {
    const moves: TownsMove[] = [{ kind: "none" }, ...o.follower.map((seg) => ({ kind: "follower" as const, seg })), ...o.abbot.map((seg) => ({ kind: "abbot" as const, seg }))];
    if (!hand.abbot) moves.push({ kind: "recall" });
    for (const move of moves) {
      const trial: TownsMap = { tiles: map.tiles, pieces: map.pieces, bend: map.bend };
      const scores = layTile(trial, bot.id, { x: o.x, y: o.y, kind: g.tile, rot: o.rot }, move);
      let value = 0;
      for (const sc of scores) for (const p of sc.players) value += p === bot.id ? sc.points : -sc.points / 2;
      value += hope(trial, bot.id, move, hand.followers) + rng.next() * 0.5;
      if (!best || value > best.value) best = { value, msg: { type: "townsPlace", turn: g.turn, x: o.x, y: o.y, rot: o.rot, move } };
    }
  }
  return best?.msg ?? null;
}

/** What a piece just put down might still be worth, if it is still on the map; nothing for one held back. */
function hope(map: TownsMap, bot: string, move: TownsMove, followers: number): number {
  if (move.kind === "recall") return -3;
  if (move.kind === "none") return 0;
  const tile = map.tiles.length - 1;
  if (!map.pieces.some((p) => p.tile === tile && p.seg === move.seg && p.player === bot)) return 0;
  const grid = new Grid(map.tiles);
  const type = townsTile(map.tiles[tile]!.kind).segments[move.seg]!.type;
  // The last followers are worth keeping for something that will finish soon.
  const spare = followers > 2 ? 1 : 0.4;
  if (type === "monastery" || type === "garden") return (cloisterPoints(grid, tile) + 2) * 0.6 * (move.kind === "abbot" ? 1 : spare) - 1;
  const f = grid.feature({ tile, seg: move.seg });
  if (f.type === "field") return grid.fieldCities(f).length * 2 * spare - 1.5;
  return ((featurePoints(f) + (f.type === "city" ? 2 : 1)) * 0.5 - f.open * 0.3) * spare - 1;
}
