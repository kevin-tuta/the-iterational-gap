import { z } from "zod";

/**
 * Shade Hunt: a grid of colours, every hue from left to right and light to dark from top to bottom. Each
 * round one player, the cue giver, is dealt a square and gives a one-word clue; everyone else picks the
 * square they think it is. With a second clue on, the cue giver adds one of up to two words and everyone
 * picks again. A pick scores by how close it is; the cue giver scores for every pick that lands close.
 */
export const SHADE = {
  minPlayers: 2,
  maxPlayers: 25,
  minRounds: 3,
  maxRounds: 20,
  cols: 24,
  rows: 12,
  /** Time for the cue giver to give a clue. */
  clueSeconds: 60,
  /** Choices for the time to pick a square, in seconds. */
  secondsOptions: [15, 20, 30, 45, 60],
  clueMax: 30,
  /** Words a clue can have: the first clue, then the second. */
  words: [1, 2],
  /** What a pick scores by how many squares it is from the target (across, down or diagonally); further scores nothing. */
  points: [3, 2, 1],
  /** The cue giver scores this for each pick on the target or right next to it. */
  cuePoint: 1,
  /** Colour names a clue can't use, as in the board game. */
  banned: ["red", "orange", "yellow", "green", "blue", "purple", "violet", "indigo", "pink", "brown", "black", "white", "grey", "gray"],
} as const;

export const ShadeSquareSchema = z.object({ col: z.number().int().min(0).max(SHADE.cols - 1), row: z.number().int().min(0).max(SHADE.rows - 1) });
export type ShadeSquare = z.infer<typeof ShadeSquareSchema>;

/** The colour of a square: hue from left to right, from light at the top to dark at the bottom. */
export function shadeColor(col: number, row: number): string {
  const hue = Math.round((col * 360) / SHADE.cols);
  const light = Math.round(86 - (row * 62) / (SHADE.rows - 1));
  const sat = row === 0 ? 70 : 78;
  return `hsl(${hue} ${sat}% ${light}%)`;
}

/** A square's name, as the board game writes it: a letter for the row and a number for the column (C7). */
export const shadeName = (sq: ShadeSquare): string => `${String.fromCharCode(65 + sq.row)}${sq.col + 1}`;

/** How many squares apart two squares are, counting a diagonal step as one. */
export const shadeDistance = (a: ShadeSquare, b: ShadeSquare): number => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));

/** What a pick this far from the target scores. */
export const shadePoints = (distance: number): number => SHADE.points[distance] ?? 0;
