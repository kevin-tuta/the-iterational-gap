import type { ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/** Testing bots in Pinpoint: a bot drops a pin somewhere around the answer, sometimes close and sometimes a long way off. */
export function mapBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.map;
  if (!g || state.phase !== "mapGuess" || !g.players.includes(bot.id) || bot.id in g.guesses) return null;
  // Not before the map has opened.
  return { key: `mg${g.round}`, min: g.pauseMs + 2000, max: g.pauseMs + 9000 };
}

export function mapBotMove(state: RoomState, _bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.map;
  const q = g?.deck[g.round];
  if (!g || !q) return null;
  // Degrees off: usually a few, now and then a wild miss.
  const spread = rng.next() < 0.2 ? 40 : 6;
  const lat = Math.max(-58, Math.min(82, q.lat + (rng.next() - 0.5) * 2 * spread));
  let lon = q.lon + (rng.next() - 0.5) * 2 * spread;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return { type: "mapGuess", round: g.round, lat, lon };
}
