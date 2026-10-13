import type { ClientMessageBody } from "@dtg/protocol";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in In Sync. A bot counts, as people do: it waits in proportion to the gap between the top of
 * the pile and its lowest card, a little unevenly, so it is sometimes early and costs the room a life. It
 * agrees to a throwing star whenever someone asks for one.
 */
const MS_PER_NUMBER = 450;

export function mindBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.mind;
  if (!g || state.phase !== "mind") return null;
  const hand = g.hands[bot.id] ?? [];
  if (hand.length === 0) return null;
  if (g.stars > 0 && g.starVotes.length > 0 && !g.starVotes.includes(bot.id)) return { key: `ms${g.level}.${g.seq}`, min: 800, max: 2000 };
  if (g.pending.some((p) => p.player === bot.id)) return null;
  // One task per card: the count starts over from the top of the pile whenever the bot's lowest card changes, or play stops and starts again.
  const top = g.pile.at(-1)?.card ?? 0;
  const gap = Math.max(1, hand[0]! - top);
  const wait = Math.max(0, g.pausedUntil - state.mind!.last!.at) + gap * MS_PER_NUMBER;
  return { key: `mp${g.level}.${hand[0]}.${g.pausedUntil}`, min: Math.round(wait * 0.8), max: Math.round(wait * 1.2) + 300 };
}

export function mindBotMove(state: RoomState, bot: PlayerState): ClientMessageBody | null {
  const g = state.mind;
  if (!g) return null;
  if (g.stars > 0 && g.starVotes.length > 0 && !g.starVotes.includes(bot.id)) return { type: "mindStar", on: true };
  return { type: "mindPlay", level: g.level };
}
