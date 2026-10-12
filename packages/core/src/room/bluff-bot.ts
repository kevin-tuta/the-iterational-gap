import type { ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/** Testing bots in Fake Definitions: a bot writes a stock made-up definition, then picks one that isn't its own at random. */
export function bluffBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.bluff;
  const r = g?.current;
  if (!g || !r || !r.players.includes(bot.id)) return null;
  if (state.phase === "bluffWrite") return bot.id in r.written ? null : { key: `bw${g.round}`, min: 4000, max: 12_000 };
  if (state.phase === "bluffVote") return bot.id in r.votes || r.knew.includes(bot.id) ? null : { key: `bv${g.round}`, min: 3000, max: 9000 };
  return null;
}

export function bluffBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const r = state.bluff?.current;
  if (!r) return null;
  if (state.phase === "bluffWrite") {
    const taken = new Set(Object.values(r.written));
    const free = FAKES.filter((f) => !taken.has(f));
    return { type: "bluffDefinition", text: free[rng.int(free.length)] ?? FAKES[rng.int(FAKES.length)]! };
  }
  const options = (r.options ?? []).filter((o) => !o.authors.includes(bot.id));
  return options.length > 0 ? { type: "bluffVote", option: options[rng.int(options.length)]!.id } : null;
}

/** Made-up definitions vague enough to pass for any word. */
const FAKES: readonly string[] = [
  "A small brass weight once used to test the accuracy of market scales.",
  "The narrow strip of cloth sewn inside a collar to stiffen it.",
  "A shallow wooden trough in which dough is left to rise.",
  "To walk with short, quick steps on tiptoe.",
  "The hollow at the back of the knee.",
  "A song sung by sailors while hauling up an anchor.",
  "A person who repairs fishing nets.",
  "The last sheaf of corn cut at harvest.",
  "A knot used to shorten a rope without cutting it.",
  "Having an uneven number of toes.",
  "A thin wedge placed under a table leg to stop it rocking.",
  "The cry of a hawk when it sights its prey.",
  "A covered passage between a kitchen and a dining hall.",
  "To polish metal with fine sand.",
  "A leather pouch worn at the belt for carrying coins.",
  "The stale smell of a room that has been shut up for a long time.",
];
