import {
  HARVEST_HARBOURS,
  HARVEST_LAND,
  HARVEST_NUMBERS,
  HARVEST_TERRAINS,
  harbourEdges,
  harvestGeometry,
  type HarvestHarbour,
  type HarvestHex,
  type HarvestLayout,
  type HarvestSize,
  type HarvestTerrain,
} from "@dtg/protocol";
import { shuffle, type Rng } from "../../shared/rng.js";

/** Hex Harvest's boards: the beginner's layouts, and the random fair ones. */

export interface Board {
  hexes: HarvestHex[];
  harbours: HarvestHarbour[];
  /** The robber starts on the (first) desert. */
  robber: number;
}

const F: HarvestTerrain = "forest";
const H: HarvestTerrain = "hills";
const P: HarvestTerrain = "pasture";
const G: HarvestTerrain = "fields";
const M: HarvestTerrain = "mountains";
const D: HarvestTerrain = "desert";

/** The beginner's boards, row by row from the top: terrain and number (null on the desert). */
const BEGINNER: Record<HarvestSize, { land: HarvestTerrain[]; numbers: (number | null)[]; harbours: HarvestHarbour["kind"][] }> = {
  small: {
    land: [M, P, F, G, H, P, H, G, F, D, F, M, F, M, G, P, H, G, P],
    numbers: [10, 2, 9, 12, 6, 4, 10, 9, 11, null, 3, 8, 8, 3, 4, 5, 5, 6, 11],
    harbours: ["any", "wool", "any", "any", "brick", "wood", "any", "grain", "ore"],
  },
  large: {
    land: [F, P, G, H, M, F, P, G, D, H, F, M, P, G, F, H, M, G, P, F, D, M, H, G, P, F, M, P, H, G],
    numbers: [6, 3, 8, 2, 4, 5, 10, 9, null, 6, 9, 5, 10, 4, 3, 12, 6, 11, 8, 2, null, 3, 4, 10, 9, 11, 5, 12, 8, 11],
    harbours: ["any", "wool", "any", "ore", "any", "brick", "wood", "any", "grain", "wool", "any"],
  },
};

const isRed = (n: number | null): boolean => n === 6 || n === 8;

/** No 6 and 8 (the most rolled numbers) on hexes next to each other. */
export function fairNumbers(size: HarvestSize, hexes: readonly HarvestHex[]): boolean {
  const geo = harvestGeometry(size);
  return hexes.every((h, i) => !isRed(h.number) || geo.hexes[i]!.near.every((j) => !isRed(hexes[j]!.number)));
}

export function beginnerBoard(size: HarvestSize): Board {
  const b = BEGINNER[size];
  const hexes = b.land.map((terrain, i) => ({ terrain, number: b.numbers[i] ?? null }));
  return { hexes, harbours: harbourEdges(size).map((edge, i) => ({ edge, kind: b.harbours[i]! })), robber: hexes.findIndex((h) => h.terrain === "desert") };
}

/**
 * A random board: the land shuffled, then the 6s and 8s placed one by one where none is next to another,
 * then the other numbers shuffled onto the rest. The harbours' resources are shuffled too.
 */
export function randomBoard(size: HarvestSize, rng: Rng): Board {
  const geo = harvestGeometry(size);
  const land = shuffle(
    HARVEST_TERRAINS.flatMap((t) => Array.from({ length: HARVEST_LAND[size][t] }, () => t)),
    rng,
  );
  const reds = HARVEST_NUMBERS[size].filter(isRed);
  const rest = HARVEST_NUMBERS[size].filter((n) => !isRed(n));
  const lands = land.map((_, i) => i).filter((i) => land[i] !== "desert");
  for (;;) {
    const numbers: (number | null)[] = land.map(() => null);
    const spots = shuffle(lands, rng);
    const redAt: number[] = [];
    for (const i of spots) {
      if (redAt.length === reds.length) break;
      if (geo.hexes[i]!.near.some((j) => redAt.includes(j))) continue;
      redAt.push(i);
    }
    if (redAt.length < reds.length) continue;
    redAt.forEach((i, k) => (numbers[i] = reds[k]!));
    const others = shuffle(rest, rng);
    for (const i of lands) if (numbers[i] === null) numbers[i] = others.pop()!;
    const hexes = land.map((terrain, i) => ({ terrain, number: numbers[i] ?? null }));
    const kinds = shuffle(HARVEST_HARBOURS[size], rng);
    return { hexes, harbours: harbourEdges(size).map((edge, i) => ({ edge, kind: kinds[i]! })), robber: hexes.findIndex((h) => h.terrain === "desert") };
  }
}

export const makeBoard = (size: HarvestSize, layout: HarvestLayout, rng: Rng): Board => (layout === "beginner" ? beginnerBoard(size) : randomBoard(size, rng));
