import type { ClientMessageBody } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Imposter. A bot can't take part in the talking, so it only does what the app asks of a
 * player: it writes its words, votes for someone at random a while into the round, then votes to end.
 * That is enough for one person to play the game through alone.
 */
export function imposterBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.imposter;
  if (!g) return null;
  if (state.phase === "imposterWords") {
    const n = g.written[bot.id] ?? 0;
    return g.writers.includes(bot.id) && n < g.need ? { key: `iw${n}`, min: 1500, max: 5000 } : null;
  }
  const r = g.history[g.round];
  // A bot that is found in word-grid mode takes its guess at the word.
  if (state.phase === "imposterResult") return r?.guess === "pending" && r.imposter === bot.id ? { key: `ig${g.round}`, min: 3000, max: 8000 } : null;
  if (state.phase !== "imposterRound") return null;
  if (!r || r.over || !r.players.includes(bot.id)) return null;
  if (!(bot.id in r.votes)) return { key: `iv${g.round}`, min: 8000, max: 20_000 };
  if (!r.ending.includes(bot.id)) return { key: `ie${g.round}`, min: 6000, max: 15_000 };
  return null;
}

export function imposterBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.imposter;
  if (!g) return null;
  if (state.phase === "imposterWords") {
    const taken = new Set(g.pool.map((w) => w.text.toLowerCase()));
    const offered = g.offers[bot.id]?.[g.written[bot.id] ?? 0] ?? [];
    // A word that fits one of the categories on offer, when the bot knows one; otherwise any word it has.
    const fits = (g.own ? Object.keys(BOT_WORDS) : offered).flatMap((category) => (BOT_WORDS[category] ?? []).map((text) => ({ category, text })));
    const fresh = fits.filter((w) => !taken.has(w.text.toLowerCase()));
    if (fresh.length > 0) return { type: "imposterWord", ...fresh[rng.int(fresh.length)]! };
    const spare = SPARE_WORDS.filter((w) => !taken.has(w));
    const text = spare[rng.int(spare.length)] ?? `thing ${g.pool.length + 1}`;
    return { type: "imposterWord", category: offered[rng.int(offered.length)] ?? "Things", text };
  }
  const r = g.history[g.round];
  if (r?.grid && state.phase === "imposterResult") return { type: "imposterGuess", word: r.grid[rng.int(r.grid.length)]! };
  if (!r || state.phase !== "imposterRound") return null;
  if (!(bot.id in r.votes)) {
    const others = r.players.filter((p) => p !== bot.id);
    return others.length > 0 ? { type: "imposterVote", target: others[rng.int(others.length)]! } : null;
  }
  return { type: "imposterEnd", end: true };
}

/** Words bots know, by category (names from the game's own list). */
const BOT_WORDS: Readonly<Record<string, readonly string[]>> = {
  Animals: ["giraffe", "kangaroo", "hedgehog"],
  Pets: ["hamster", "goldfish", "parrot"],
  Fruit: ["pineapple", "strawberry", "mango"],
  Vegetables: ["broccoli", "carrot", "pumpkin"],
  Desserts: ["cheesecake", "trifle", "brownie"],
  Drinks: ["lemonade", "milkshake", "cola"],
  Countries: ["Japan", "Brazil", "Iceland"],
  Sports: ["tennis", "rugby", "badminton"],
  "Board games": ["chess", "draughts", "backgammon"],
  "Musical instruments": ["trumpet", "violin", "banjo"],
  Jobs: ["plumber", "dentist", "pilot"],
  Vehicles: ["tractor", "submarine", "scooter"],
  "Things in a kitchen": ["toaster", "kettle", "whisk"],
  Clothes: ["scarf", "dungarees", "raincoat"],
  "Things at the beach": ["sandcastle", "deckchair", "lighthouse"],
  Weather: ["thunderstorm", "fog", "rainbow"],
  "Things in space": ["comet", "satellite", "black hole"],
  Toys: ["yo-yo", "kite", "teddy bear"],
  Tools: ["hammer", "spanner", "chisel"],
  "Mythical creatures": ["dragon", "unicorn", "mermaid"],
};

const SPARE_WORDS: readonly string[] = ["umbrella", "volcano", "bicycle", "pyramid", "telescope", "waterfall", "candle", "compass", "anchor", "balloon", "cactus", "lantern", "igloo", "trampoline", "microscope", "windmill"];
