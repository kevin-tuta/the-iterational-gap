import type { ClientMessageBody, Drawing } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/** Testing bots in Patchwork: a bot asks the room for a prompt, doodles in its square, and rates each sheet. */
export function patchBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.patch;
  if (!g) return null;
  if (state.phase === "patchPrompts") return g.players.includes(bot.id) && !(bot.id in g.written) ? { key: `pp${g.game}`, min: 2000, max: 5000 } : null;
  if (state.phase === "patchDraw") {
    const job = g.jobs[bot.id];
    return job && !job.done ? { key: `pd${g.game}.${g.turn}`, min: 4000, max: 9000 } : null;
  }
  const r = g.reveal;
  if (state.phase === "patchVote" && r?.voters.includes(bot.id) && !(bot.id in r.votes)) return { key: `pv${g.game}.${r.index}`, min: 1500, max: 5000 };
  return null;
}

export function patchBotMove(state: RoomState, _bot: PlayerState, rng: Rng, doodle: (rng: Rng) => Drawing): ClientMessageBody | null {
  const g = state.patch;
  if (!g) return null;
  if (state.phase === "patchPrompts") return { type: "patchPrompt", text: "" };
  if (state.phase === "patchDraw") return { type: "patchDrawing", turn: g.turn, drawing: doodle(rng) };
  if (state.phase === "patchVote" && g.reveal) return { type: "patchVote", sheet: g.reveal.index, stars: 2 + rng.int(4) };
  return null;
}
