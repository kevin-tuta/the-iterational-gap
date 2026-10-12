import { z } from "zod";

/** The word tile game: everyone builds their own crossword grid from letter tiles, racing to use them all. */
export const TILES = {
  /** In Scrabble mode a player's board is `board` × `board` cells. */
  board: 32,
  /**
   * The plain game's board has no edge a player can reach: squares run to `openBoard` a side, and a grid
   * built out from the middle with every tile a player can hold (`maxHand`) stops short of it.
   */
  openBoard: 512,
  /** The game ends at this limit even if nobody has gone out. */
  maxSeconds: 15 * 60,
  /** Tiles in the bunch at the start, per player, on top of the starting hands: about how many peels a game lasts. */
  peelsPerPlayer: 12,
  /** A dump puts one tile back and draws this many. */
  dumpDraw: 3,
  /** Most tiles one player can hold. */
  maxHand: 240,
  /** Scrabble mode: points for being the one who goes out. */
  outBonus: 25,
} as const;

/** Scrabble mode: what each letter is worth. */
export const TILE_VALUES: Readonly<Record<string, number>> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3,
  N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

/** Scrabble mode: squares that double or triple the letter on them (DL, TL) or every word through them (DW, TW). */
export type Premium = "DL" | "TL" | "DW" | "TW";
const PREMIUM_PERIOD = 8;

/**
 * The premium on a square, if any. The pattern repeats every 8 squares so every part of the board has the
 * same chances: a triple word at each corner of the 8 × 8 block, a double word in its middle, double letters
 * on the block's edges and triple letters on its diagonals. About one square in eight has one.
 */
export function premiumAt(x: number, y: number): Premium | null {
  const fold = (n: number): number => {
    const m = ((n % PREMIUM_PERIOD) + PREMIUM_PERIOD) % PREMIUM_PERIOD;
    return Math.min(m, PREMIUM_PERIOD - m);
  };
  const a = fold(x);
  const b = fold(y);
  if (a === 0 && b === 0) return "TW";
  if (a === 4 && b === 4) return "DW";
  if ((a === 0 && b === 4) || (a === 4 && b === 0)) return "DL";
  if (a === 2 && b === 2) return "TL";
  return null;
}

/** Tiles each player starts with: fewer in bigger rooms, as in the tabletop game. */
export function tilesHandSize(players: number): number {
  return players <= 4 ? 21 : players <= 6 ? 15 : 11;
}

export const TileSchema = z.object({ id: z.number().int().min(0), letter: z.string().regex(/^[A-Z]$/) });
export type Tile = z.infer<typeof TileSchema>;

const coord = z.number().int().min(0).max(TILES.openBoard - 1);
/** Where one tile sits on its owner's board. */
export const TileCellSchema = z.object({ id: z.number().int().min(0), x: coord, y: coord });
export type TileCell = z.infer<typeof TileCellSchema>;

export const TilesGridSchema = z.array(TileCellSchema).max(TILES.maxHand);
export type TilesGrid = z.infer<typeof TilesGridSchema>;

/** Why a peel was refused: tiles still off the board, tiles not all joined up, or runs of letters that aren't words. */
export const TILES_REFUSALS = ["unplaced", "apart", "words"] as const;
export const TilesRefusalSchema = z.enum(TILES_REFUSALS);
export type TilesRefusal = z.infer<typeof TilesRefusalSchema>;
