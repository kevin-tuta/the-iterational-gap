import { z } from "zod";
import { LIMITS } from "./limits.js";

/** Sheet layouts, as rows × columns of squares. */
export const PATCH_GRIDS = ["2x2", "2x3", "3x3", "3x4", "4x4"] as const;
export type PatchGrid = (typeof PATCH_GRIDS)[number];

/**
 * Patchwork: everyone writes a prompt, and each prompt gets a sheet of paper cut into squares. Each turn
 * every player draws one square of a different sheet, seeing only the prompt and the edges of the squares
 * next to theirs. Once every square is drawn the sheets are shown whole, and the room rates each one.
 */
export const PATCH = {
  minPlayers: 2,
  maxPlayers: 16,
  minGames: 1,
  maxGames: 5,
  minDrawSeconds: 30,
  maxDrawSeconds: 120,
  promptMax: LIMITS.promptMax,
  promptSeconds: 60,
  voteSeconds: 20,
  /** A sheet is rated from 0 to this many stars. */
  maxStars: 5,
  /** How much of a neighbouring square shows along each edge, as a fraction of a square. */
  edge: 0.14,
  /** The reveal: time before the first square plays, then each square's time-lapse and the gap to the next. */
  revealLeadMs: 1500,
  lapseMs: 2400,
  squareMs: 3000,
  /** How long the finished sheet shows before the rating opens. */
  revealHoldMs: 1500,
  /** Turns missed in a row while disconnected before a player counts as gone for good. */
  missesBeforeGone: 2,
  points: {
    /** To everyone who drew on a sheet, per star of its average rating. */
    perStar: 10,
    /** On top of that, to whoever wrote the sheet's prompt. */
    authorPerStar: 2,
  },
} as const;

/** Columns and rows of a sheet layout ("2x3" is 2 rows of 3, wider than it is tall). */
export function patchGridSize(grid: PatchGrid): { cols: number; rows: number } {
  const [rows, cols] = grid.split("x").map(Number) as [number, number];
  return { cols, rows };
}

/** The sides of a square, for the edges of its neighbours. */
export const PATCH_SIDES = ["top", "right", "bottom", "left"] as const;
export const PatchSideSchema = z.enum(PATCH_SIDES);
export type PatchSide = z.infer<typeof PatchSideSchema>;

/** The square next to `square` on each side of a cols × rows sheet (squares count along the rows from the top left). */
export function patchNeighbours(square: number, cols: number, rows: number): Partial<Record<PatchSide, number>> {
  const x = square % cols;
  const y = Math.floor(square / cols);
  const out: Partial<Record<PatchSide, number>> = {};
  if (y > 0) out.top = square - cols;
  if (x < cols - 1) out.right = square + 1;
  if (y < rows - 1) out.bottom = square + cols;
  if (x > 0) out.left = square - 1;
  return out;
}

/** Points for a sheet from its average rating: what each player who drew on it gets, and the prompt writer's extra. */
export function patchPoints(average: number): { each: number; author: number } {
  return { each: Math.round(average * PATCH.points.perStar), author: Math.round(average * PATCH.points.authorPerStar) };
}
