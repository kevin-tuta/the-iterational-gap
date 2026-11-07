import { z } from "zod";

/**
 * Hex Harvest: a trading and building game on a board of land hexes. Settlements and cities on the corners
 * collect resources when their hex's number is rolled; players trade them and spend them on roads,
 * settlements, cities and development cards. First to 10 points on their own turn wins.
 */
export const HARVEST = {
  minPlayers: 3,
  maxPlayers: 6,
  /** From this many players the larger board is used, with a build phase for everyone else between turns. */
  largeFrom: 5,
  winPoints: 10,
  pieces: { road: 15, settlement: 5, city: 4 },
  /** Cards of each resource in the bank, by board. */
  bank: { small: 19, large: 24 },
  /** A player holding more than this many cards when a 7 is rolled discards half. */
  handLimit: 7,
  longestRoadMin: 5,
  largestArmyMin: 3,
  bonusPoints: 2,
  /** The most a single offer can give or ask for, of each resource. */
  offerMax: 10,
} as const;

export const HARVEST_RESOURCES = ["wood", "brick", "wool", "grain", "ore"] as const;
export const HarvestResourceSchema = z.enum(HARVEST_RESOURCES);
export type HarvestResource = z.infer<typeof HarvestResourceSchema>;

export const HARVEST_TERRAINS = ["forest", "hills", "pasture", "fields", "mountains", "desert"] as const;
export const HarvestTerrainSchema = z.enum(HARVEST_TERRAINS);
export type HarvestTerrain = z.infer<typeof HarvestTerrainSchema>;

/** What each terrain produces (the desert, nothing). */
export const TERRAIN_RESOURCE: Record<HarvestTerrain, HarvestResource | null> = {
  forest: "wood",
  hills: "brick",
  pasture: "wool",
  fields: "grain",
  mountains: "ore",
  desert: null,
};

export const HARVEST_LAYOUTS = ["random", "beginner"] as const;
export const HarvestLayoutSchema = z.enum(HARVEST_LAYOUTS);
export type HarvestLayout = z.infer<typeof HarvestLayoutSchema>;

export const HARVEST_SIZES = ["small", "large"] as const;
export type HarvestSize = (typeof HARVEST_SIZES)[number];
export const harvestSizeFor = (players: number): HarvestSize => (players >= HARVEST.largeFrom ? "large" : "small");

/** A handful of resources: how many of each (missing means none). */
export const HarvestCardsSchema = z
  .object({
    wood: z.number().int().min(0).max(99),
    brick: z.number().int().min(0).max(99),
    wool: z.number().int().min(0).max(99),
    grain: z.number().int().min(0).max(99),
    ore: z.number().int().min(0).max(99),
  })
  .partial();
export type HarvestCards = z.infer<typeof HarvestCardsSchema>;

export const HARVEST_PIECES = ["road", "settlement", "city"] as const;
export const HarvestPieceSchema = z.enum(HARVEST_PIECES);
export type HarvestPiece = z.infer<typeof HarvestPieceSchema>;
export type HarvestBuy = HarvestPiece | "dev";

/** What everything costs. */
export const HARVEST_COSTS: Record<HarvestBuy, HarvestCards> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, wool: 1, grain: 1 },
  city: { grain: 2, ore: 3 },
  dev: { wool: 1, grain: 1, ore: 1 },
};

export const HARVEST_DEV_CARDS = ["knight", "point", "roads", "plenty", "monopoly"] as const;
export const HarvestDevSchema = z.enum(HARVEST_DEV_CARDS);
export type HarvestDev = z.infer<typeof HarvestDevSchema>;

/** The development deck, by board. */
export const HARVEST_DECK: Record<HarvestSize, Record<HarvestDev, number>> = {
  small: { knight: 14, point: 5, roads: 2, plenty: 2, monopoly: 2 },
  large: { knight: 20, point: 5, roads: 3, plenty: 3, monopoly: 3 },
};

/** The land, by board: how many hexes of each terrain. */
export const HARVEST_LAND: Record<HarvestSize, Record<HarvestTerrain, number>> = {
  small: { forest: 4, hills: 3, pasture: 4, fields: 4, mountains: 3, desert: 1 },
  large: { forest: 6, hills: 5, pasture: 6, fields: 6, mountains: 5, desert: 2 },
};

/** The number tokens, by board. */
export const HARVEST_NUMBERS: Record<HarvestSize, readonly number[]> = {
  small: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
  large: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12],
};

/** A harbour trades at 3:1 for anything, or 2:1 for its own resource. */
export type HarvestHarbourKind = HarvestResource | "any";
export const HarvestHarbourKindSchema = z.union([HarvestResourceSchema, z.literal("any")]);
export const HARVEST_HARBOURS: Record<HarvestSize, readonly HarvestHarbourKind[]> = {
  small: ["any", "any", "any", "any", "wood", "brick", "wool", "grain", "ore"],
  large: ["any", "any", "any", "any", "any", "wood", "brick", "wool", "wool", "grain", "ore"],
};

/** How many dots a number token shows: how many ways two dice make it. */
export const harvestPips = (n: number): number => (n === 7 ? 0 : 6 - Math.abs(7 - n));

/* ------------------------------------------------------------------ the board's shape */

/**
 * The board as geometry: hexes (pointed at the top) in rows, the corners where settlements go and the edges
 * where roads go, with ids that are the same on the server and every client. Coordinates are in units of a
 * hex's corner radius, centred on the board.
 */
export interface HarvestGeometry {
  hexes: { x: number; y: number; corners: number[]; edges: number[]; near: number[] }[];
  vertices: { x: number; y: number; hexes: number[]; edges: number[]; near: number[] }[];
  edges: { a: number; b: number; hexes: number[] }[];
  /** The edges round the outside, in order. */
  coast: number[];
  width: number;
  height: number;
}

/** Hexes in each row, top to bottom. */
const ROWS: Record<HarvestSize, readonly number[]> = { small: [3, 4, 5, 4, 3], large: [3, 4, 5, 6, 5, 4, 3] };

/** A pointed-top hex's corners, clockwise from the top, as steps of (√3/2, 1/2). */
const CORNERS: readonly [number, number][] = [
  [0, -2],
  [1, -1],
  [1, 1],
  [0, 2],
  [-1, 1],
  [-1, -1],
];

const built = new Map<HarvestSize, HarvestGeometry>();

export function harvestGeometry(size: HarvestSize): HarvestGeometry {
  const done = built.get(size);
  if (done) return done;
  const rows = ROWS[size];
  // Work in whole steps of (√3/2, 1/2) so equal corners have equal keys.
  const centres: [number, number][] = [];
  rows.forEach((len, r) => {
    for (let c = 0; c < len; c++) centres.push([2 * c - (len - 1), 3 * r - (3 * (rows.length - 1)) / 2]);
  });
  const keys = new Map<string, [number, number]>();
  for (const [cx, cy] of centres) for (const [dx, dy] of CORNERS) keys.set(`${cx + dx},${cy + dy}`, [cx + dx, cy + dy]);
  const points = [...keys.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const vid = new Map(points.map((p, i) => [`${p[0]},${p[1]}`, i]));
  const vertices: HarvestGeometry["vertices"] = points.map(([x, y]) => ({ x: (x * Math.sqrt(3)) / 2, y: y / 2, hexes: [], edges: [], near: [] }));
  const edges: HarvestGeometry["edges"] = [];
  const eid = new Map<string, number>();
  const hexes: HarvestGeometry["hexes"] = centres.map(([cx, cy], h) => {
    const corners = CORNERS.map(([dx, dy]) => vid.get(`${cx + dx},${cy + dy}`)!);
    for (const v of corners) vertices[v]!.hexes.push(h);
    const sides = corners.map((v, k) => {
      const w = corners[(k + 1) % 6]!;
      const key = `${Math.min(v, w)}-${Math.max(v, w)}`;
      let e = eid.get(key);
      if (e === undefined) {
        e = edges.length;
        eid.set(key, e);
        edges.push({ a: Math.min(v, w), b: Math.max(v, w), hexes: [] });
        vertices[v]!.edges.push(e);
        vertices[w]!.edges.push(e);
        vertices[v]!.near.push(w);
        vertices[w]!.near.push(v);
      }
      edges[e]!.hexes.push(h);
      return e;
    });
    return { x: (cx * Math.sqrt(3)) / 2, y: cy / 2, corners, edges: sides, near: [] };
  });
  for (const e of edges) if (e.hexes.length === 2) {
    hexes[e.hexes[0]!]!.near.push(e.hexes[1]!);
    hexes[e.hexes[1]!]!.near.push(e.hexes[0]!);
  }
  // Walk the coast: from the first outside edge, always on to the next outside edge not yet walked.
  const outside = new Set(edges.map((e, i) => (e.hexes.length === 1 ? i : -1)).filter((i) => i >= 0));
  const coast: number[] = [];
  let at = Math.min(...outside);
  let from = edges[at]!.a;
  while (at !== undefined && !coast.includes(at)) {
    coast.push(at);
    const to = edges[at]!.a === from ? edges[at]!.b : edges[at]!.a;
    from = to;
    const next = vertices[to]!.edges.find((e) => outside.has(e) && !coast.includes(e));
    if (next === undefined) break;
    at = next;
  }
  const xs = vertices.map((v) => v.x);
  const ys = vertices.map((v) => v.y);
  const g: HarvestGeometry = { hexes, vertices, edges, coast, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  built.set(size, g);
  return g;
}

/** Where the harbours go: edges spread evenly round the coast, never two on one corner. */
export function harbourEdges(size: HarvestSize): number[] {
  const { coast } = harvestGeometry(size);
  const n = HARVEST_HARBOURS[size].length;
  return Array.from({ length: n }, (_, i) => coast[Math.floor(1 + (i * coast.length) / n)]!);
}

/* ------------------------------------------------------------------ what goes over the wire */

export const HarvestHexSchema = z.object({ terrain: HarvestTerrainSchema, number: z.number().int().min(2).max(12).nullable() });
export type HarvestHex = z.infer<typeof HarvestHexSchema>;

export const HarvestHarbourSchema = z.object({ edge: z.number().int().min(0), kind: HarvestHarbourKindSchema });
export type HarvestHarbour = z.infer<typeof HarvestHarbourSchema>;

/** Where a turn has got to. */
export const HARVEST_STAGES = ["setupSettlement", "setupRoad", "roll", "discard", "robber", "main", "special", "over"] as const;
export const HarvestStageSchema = z.enum(HARVEST_STAGES);
export type HarvestStage = z.infer<typeof HarvestStageSchema>;

/** The active player's open offer (from their side: what they give and what they want), and everyone's answers. */
export const HarvestOfferSchema = z.object({
  id: z.number().int().min(0),
  give: HarvestCardsSchema,
  want: HarvestCardsSchema,
  answers: z.array(
    z.object({
      player: z.string(),
      answer: z.enum(["accept", "decline", "counter"]),
      /** A counter's terms, again from the active player's side. */
      give: HarvestCardsSchema.nullable(),
      want: HarvestCardsSchema.nullable(),
    }),
  ),
});
export type HarvestOffer = z.infer<typeof HarvestOfferSchema>;

/** What just happened, for the banners and the log. */
export const HarvestEventSchema = z.object({
  id: z.number().int().min(0),
  kind: z.enum(["roll", "build", "buy", "play", "steal", "trade", "bank", "discard", "robber", "monopoly", "longestRoad", "largestArmy", "win", "turn", "produce"]),
  by: z.string().nullable(),
  other: z.string().nullable(),
  dice: z.tuple([z.number().int(), z.number().int()]).nullable(),
  piece: HarvestPieceSchema.nullable(),
  card: HarvestDevSchema.nullable(),
  resource: HarvestResourceSchema.nullable(),
  count: z.number().int().nullable(),
  give: HarvestCardsSchema.nullable(),
  want: HarvestCardsSchema.nullable(),
});
export type HarvestEvent = z.infer<typeof HarvestEventSchema>;

/** One player as everyone sees them. */
export const HarvestPlayerSchema = z.object({
  id: z.string(),
  /** Their colour: an index into PLAYER_COLOURS. */
  colour: z.number().int().min(0).max(29),
  /** Points everyone can see (victory point cards stay hidden until the end). */
  points: z.number().int().min(0),
  cards: z.number().int().min(0),
  devCards: z.number().int().min(0),
  knights: z.number().int().min(0),
  road: z.number().int().min(0),
  left: z.object({ road: z.number().int().min(0), settlement: z.number().int().min(0), city: z.number().int().min(0) }),
  /** Cards still to discard after a 7. */
  discard: z.number().int().min(0),
  /** At the end: their victory point cards, shown. */
  hidden: z.number().int().min(0).nullable(),
});
export type HarvestPlayer = z.infer<typeof HarvestPlayerSchema>;

/** What the recipient may do right now, worked out by the server (empty for a watcher or the big screen). */
export const HarvestMovesSchema = z.object({
  settlements: z.array(z.number().int()),
  roads: z.array(z.number().int()),
  cities: z.array(z.number().int()),
  robber: z.array(z.number().int()),
  canRoll: z.boolean(),
  canBuy: z.boolean(),
  canEnd: z.boolean(),
  canTrade: z.boolean(),
  /** Dev cards they can play now. */
  play: z.array(HarvestDevSchema),
  /** Their bank rate for each resource (4, or 3 or 2 with a harbour). */
  rates: z.object({ wood: z.number().int(), brick: z.number().int(), wool: z.number().int(), grain: z.number().int(), ore: z.number().int() }),
});
export type HarvestMoves = z.infer<typeof HarvestMovesSchema>;
