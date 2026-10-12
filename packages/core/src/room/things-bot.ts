import type { ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/** Testing bots in Who Wrote That?: a bot writes a stock answer, and on its turn matches an answer to a player at random. */
export function thingsBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.things;
  const r = g?.current;
  if (!g || !r) return null;
  if (state.phase === "thingsWrite") return r.players.includes(bot.id) && !(bot.id in r.written) ? { key: `tw${g.round}`, min: 3000, max: 10_000 } : null;
  // One task per guess: the count of events tells them apart.
  if (state.phase === "thingsGuess" && r.turn === bot.id) return { key: `tg${g.round}.${r.seq}`, min: 3000, max: 7000 };
  return null;
}

export function thingsBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const r = state.things?.current;
  if (!r) return null;
  if (state.phase === "thingsWrite") {
    const taken = new Set(Object.values(r.written));
    const free = ANSWERS.filter((a) => !taken.has(a));
    return { type: "thingsAnswer", text: free[rng.int(free.length)] ?? ANSWERS[rng.int(ANSWERS.length)]! };
  }
  const open = (r.answers ?? []).filter((a) => a.by === null && !a.gone);
  const answers = open.filter((a) => a.author !== bot.id);
  const players = open.map((a) => a.author).filter((p) => p !== bot.id);
  if (answers.length === 0 || players.length === 0) return null;
  return { type: "thingsGuess", answer: answers[rng.int(answers.length)]!.id, player: players[rng.int(players.length)]! };
}

/** Answers that will do, more or less, for any prompt. */
const ANSWERS: readonly string[] = [
  "A wet sock",
  "My uncle's moustache",
  "Seventeen pigeons",
  "The last biscuit",
  "A suspicious puddle",
  "Your browser history",
  "An angry goose",
  "Cold porridge",
  "A trombone solo",
  "The neighbour's cat",
  "Glitter, everywhere",
  "A very small horse",
  "Yesterday's soup",
  "An unexplained noise",
  "Three hours of bagpipes",
  "A haunted toaster",
];
