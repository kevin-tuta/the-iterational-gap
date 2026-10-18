import type { ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/** Testing bots in Pinpoint: a bot drops a pin somewhere around the answer, sometimes close and sometimes a long way off. */
export function mapBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.map;
  // A bot with a vote on its team's pin casts it.
  if (g && state.phase === "mapTeamVote") return g.voters.includes(bot.id) && !(bot.id in g.picks) ? { key: `mv${g.round}`, min: 1500, max: 5000 } : null;
  // A bot backs a pin when there are bets.
  if (g && state.phase === "mapBet") return g.players.includes(bot.id) && !(bot.id in g.backs) ? { key: `mb${g.round}`, min: 1500, max: 6000 } : null;
  if (!g || state.phase !== "mapGuess" || !g.players.includes(bot.id) || bot.id in g.guesses) return null;
  // Not before the map has opened.
  return { key: `mg${g.round}`, min: g.pauseMs + 2000, max: g.pauseMs + 9000 };
}

export function mapBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.map;
  if (g && state.phase === "mapTeamVote") {
    // Any of its team's pins, at random.
    const pins = (g.teams?.find((t) => t.includes(bot.id)) ?? []).filter((p) => p in g.guesses);
    return pins.length === 0 ? null : { type: "mapPick", round: g.round, player: pins[rng.int(pins.length)]! };
  }
  if (g && state.phase === "mapBet") {
    // Half the time the pin nearest the answer (a bot knows roughly where things are), otherwise any pin.
    const pins = Object.entries(g.guesses);
    if (pins.length === 0) return null;
    const nearest = [...pins].sort(([, a], [, b]) => a.km - b.km)[0]![0];
    return { type: "mapBet", round: g.round, player: rng.next() < 0.5 ? nearest : pins[rng.int(pins.length)]![0] };
  }
  const q = g?.deck[g.round];
  if (!g || !q) return null;
  // Degrees off: usually a third of the distance that costs most of a pin's points, now and then a wild miss (on the
  // world map, 6° and 40°; on a city's streets, a few hundred metres and a few kilometres).
  const spread = (g.scaleKm * (rng.next() < 0.2 ? 2.2 : 0.33)) / 111;
  const lat = Math.max(-58, Math.min(82, q.lat + (rng.next() - 0.5) * 2 * spread));
  let lon = q.lon + (rng.next() - 0.5) * 2 * spread;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return { type: "mapGuess", round: g.round, lat, lon };
}
