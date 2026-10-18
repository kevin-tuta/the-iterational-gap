import { SHADE, type ClientMessageBody, type ShadeSquare } from "@dtg/protocol";
import type { Rng } from "../shared/rng.js";
import type { PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Shade Hunt: a cue-giving bot names a thing of about the target's hue ("Banana"), then adds
 * how light or dark it is ("Pale banana"); a picking bot reads its own kind of clue back, give or take, and
 * for a person's clue lands somewhere near the target.
 */
export function shadeBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.shade;
  if (!g) return null;
  if (state.phase === "shadeClue") return g.cue === bot.id && g.clues.length < g.stage ? { key: `sc${g.round}-${g.stage}`, min: 3000, max: 8000 } : null;
  if (state.phase === "shadePick") return g.players.includes(bot.id) && !g.picks.some((p) => p.player === bot.id && p.stage === g.stage) ? { key: `sp${g.round}-${g.stage}`, min: 2500, max: 9000 } : null;
  return null;
}

/** Things of each hue, by the column (of 24) they sit at. */
const HUES: readonly { col: number; word: string }[] = [
  { col: 0, word: "Tomato" },
  { col: 2, word: "Pumpkin" },
  { col: 4, word: "Banana" },
  { col: 6, word: "Lime" },
  { col: 8, word: "Grass" },
  { col: 10, word: "Mint" },
  { col: 12, word: "Teal" },
  { col: 14, word: "Sky" },
  { col: 16, word: "Ocean" },
  { col: 18, word: "Grape" },
  { col: 20, word: "Orchid" },
  { col: 22, word: "Flamingo" },
];
/** How light or dark, by the row (of 12) it means. */
const SHADES: readonly { row: number; word: string }[] = [
  { row: 1, word: "Pale" },
  { row: 4, word: "Bright" },
  { row: 7, word: "Deep" },
  { row: 10, word: "Dark" },
];

const nearest = <T extends { at: number }>(list: readonly T[], at: number): T => [...list].sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]!;
const clamp = (sq: ShadeSquare): ShadeSquare => ({ col: ((sq.col % SHADE.cols) + SHADE.cols) % SHADE.cols, row: Math.max(0, Math.min(SHADE.rows - 1, sq.row)) });

export function shadeBotMove(state: RoomState, _bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.shade;
  if (!g) return null;
  if (state.phase === "shadeClue") {
    const hue = nearest(HUES.map((h) => ({ ...h, at: h.col })), g.target.col).word;
    const shade = nearest(SHADES.map((x) => ({ ...x, at: x.row })), g.target.row).word;
    return { type: "shadeClue", round: g.round, text: g.stage === 1 ? hue : `${shade} ${hue.toLowerCase()}` };
  }
  // The latest clue, read back if it is a bot's own.
  const clue = g.clues.at(-1) ?? "";
  const [first, second] = clue.toLowerCase().split(" ");
  const hue = HUES.find((h) => h.word.toLowerCase() === (second ?? first));
  const shade = second ? SHADES.find((x) => x.word.toLowerCase() === first) : undefined;
  const aim = hue ? { col: hue.col, row: shade?.row ?? 5 } : g.target;
  const spread = hue ? 1 : 2;
  const off = (): number => rng.int(2 * spread + 1) - spread;
  return { type: "shadePick", round: g.round, stage: g.stage, square: clamp({ col: aim.col + off(), row: aim.row + off() }) };
}
