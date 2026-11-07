import { z } from "zod";

/**
 * Tile Towns: a tile-laying game. Each turn a player draws a square tile, lays it where its edges match the
 * map, and may put one of their followers on a road, city, monastery or field of that tile. Finished roads,
 * cities, monasteries and gardens score at once; fields score at the end for the finished cities they touch.
 *
 * Tiles are data. Every tile edge has three ports, numbered clockwise from the north-west corner:
 *
 *        0  1  2
 *    11          3
 *    10          4
 *     9          5
 *        8  7  6
 *
 * The middle port of an edge carries a road, a city or the river; the two outer ports are the fields either
 * side of a road or river (on a city edge all three are city, on a field edge all three are field). A tile's
 * segments are its roads, cities, fields, monastery and garden, each with the ports it owns. A port no
 * segment owns is the river, which nobody can stand on. Coordinates for drawing are 0..100 across and down.
 */
export const TOWNS = {
  minPlayers: 2,
  maxPlayers: 5,
  /** Followers each player has, besides the abbot, in a game of the base tiles. */
  followers: 7,
  /** How many sets of the base tiles a game can use (the host picks), and the followers each player gets with that many. */
  scales: [1, 2, 3, 5, 10],
  scaleFollowers: { 1: 7, 2: 10, 3: 14, 5: 20, 10: 28 } as Record<number, number>,
  /** Tiles each player holds when playing with a hand. */
  handSize: 5,
  /** Power pieces: each player starts with these, and finishing a city with a pennant earns one more at random. */
  powers: ["mason", "bridge", "saboteur", "watchtower"],
  startPowers: ["mason"],
  themes: ["painted", "aerial", "scribble"],
  /** The start tile with the river off (one of the four D tiles), and the river's first and last tiles. */
  start: "D",
  spring: "r1",
  lake: "r10",
  points: {
    /** A road scores this a tile, finished or not. */
    road: 1,
    /** A finished city: a tile and a pennant; an unfinished one at the end. */
    city: 2,
    pennant: 2,
    cityOpen: 1,
    pennantOpen: 1,
    /** A monastery or garden with all eight tiles around it. */
    cloister: 9,
    /** A field, at the end: for each finished city it touches. */
    farm: 3,
  },
} as const;

export type TownsTheme = (typeof TOWNS.themes)[number];
export const TownsThemeSchema = z.enum(TOWNS.themes);

export type TownsSegmentType = "city" | "road" | "field" | "monastery" | "garden";
export type TownsSide = "city" | "road" | "field" | "river";

export interface TownsSegment {
  type: TownsSegmentType;
  /** The edge ports this segment reaches (none for a monastery or garden). */
  ports: readonly number[];
  /** Where a follower on it stands, unrotated. */
  at: readonly [number, number];
  pennant?: boolean;
  /** A field: the cities on the same tile it touches (their segment numbers). */
  cities?: readonly number[];
}

export interface TownsTile {
  count: number;
  /** One of the river's tiles. */
  river?: boolean;
  /** A city-gate tile: one of the seven added to fill the ways a road meets a city that no base tile has. */
  gate?: boolean;
  segments: readonly TownsSegment[];
}

const city = (ports: number[], at: [number, number], pennant = false): TownsSegment => ({ type: "city", ports, at, ...(pennant ? { pennant: true } : {}) });
const road = (ports: number[], at: [number, number]): TownsSegment => ({ type: "road", ports, at });
const field = (ports: number[], at: [number, number], cities: number[] = []): TownsSegment => ({ type: "field", ports, at, ...(cities.length ? { cities } : {}) });
const monastery = (at: [number, number] = [50, 50]): TownsSegment => ({ type: "monastery", ports: [], at });
const garden = (at: [number, number]): TownsSegment => ({ type: "garden", ports: [], at });
const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const except = (...gone: number[]): number[] => ALL.filter((p) => !gone.includes(p));

/** The 72 base tiles (24 kinds, those with a garden counted apart) and the river's 12. */
export const TOWNS_TILES = {
  A: { count: 2, segments: [monastery(), road([7], [50, 86]), field(except(7), [18, 18])] },
  B: { count: 4, segments: [monastery(), field(ALL, [18, 18])] },
  C: { count: 1, segments: [city(ALL, [30, 40], true)] },
  D: { count: 4, segments: [city([0, 1, 2], [50, 11]), road([4, 10], [26, 50]), field([3, 11], [74, 33], [0]), field([5, 6, 7, 8, 9], [50, 78])] },
  E: { count: 4, segments: [city([0, 1, 2], [50, 11]), field(except(0, 1, 2), [24, 62], [0])] },
  Eg: { count: 1, segments: [city([0, 1, 2], [50, 11]), field(except(0, 1, 2), [13, 36], [0]), garden([50, 68])] },
  F: { count: 2, segments: [city([3, 4, 5, 9, 10, 11], [28, 50], true), field([0, 1, 2], [50, 7], [0]), field([6, 7, 8], [50, 93], [0])] },
  G: { count: 1, segments: [city([0, 1, 2, 6, 7, 8], [50, 50]), field([3, 4, 5], [93, 50], [0]), field([9, 10, 11], [7, 50], [0])] },
  H: { count: 2, segments: [city([3, 4, 5], [89, 50]), city([9, 10, 11], [11, 50]), field([0, 1, 2, 6, 7, 8], [50, 30], [0, 1])] },
  Hg: { count: 1, segments: [city([3, 4, 5], [89, 50]), city([9, 10, 11], [11, 50]), field([0, 1, 2, 6, 7, 8], [50, 13], [0, 1]), garden([50, 54])] },
  I: { count: 2, segments: [city([0, 1, 2], [40, 11]), city([3, 4, 5], [89, 60]), field([6, 7, 8, 9, 10, 11], [36, 62], [0, 1])] },
  J: { count: 3, segments: [city([0, 1, 2], [50, 11]), road([4, 7], [64, 64]), field([3, 8, 9, 10, 11], [26, 50], [0]), field([5, 6], [86, 86])] },
  K: { count: 3, segments: [city([0, 1, 2], [50, 11]), road([7, 10], [36, 64]), field([3, 4, 5, 6, 11], [74, 50], [0]), field([8, 9], [14, 86])] },
  L: { count: 3, segments: [city([0, 1, 2], [50, 11]), road([10], [22, 50]), road([4], [78, 50]), road([7], [50, 80]), field([3, 11], [28, 32], [0]), field([5, 6], [80, 80]), field([8, 9], [20, 80])] },
  M: { count: 2, segments: [city([0, 1, 2, 3, 4, 5], [82, 46], true), field([6, 7, 8, 9, 10, 11], [32, 78], [0])] },
  N: { count: 2, segments: [city([0, 1, 2, 3, 4, 5], [70, 26]), field([6, 7, 8, 9, 10, 11], [32, 78], [0])] },
  Ng: { count: 1, segments: [city([0, 1, 2, 3, 4, 5], [70, 26]), field([6, 7, 8, 9, 10, 11], [54, 86], [0]), garden([28, 72])] },
  O: { count: 2, segments: [city([0, 1, 2, 3, 4, 5], [84, 44], true), road([7, 10], [36, 64]), field([6, 11], [64, 84], [0]), field([8, 9], [14, 86])] },
  P: { count: 3, segments: [city([0, 1, 2, 3, 4, 5], [72, 26]), road([7, 10], [36, 64]), field([6, 11], [64, 84], [0]), field([8, 9], [14, 86])] },
  Q: { count: 1, segments: [city([0, 1, 2, 3, 4, 5, 9, 10, 11], [26, 26], true), field([6, 7, 8], [50, 90], [0])] },
  R: { count: 3, segments: [city([0, 1, 2, 3, 4, 5, 9, 10, 11], [50, 32]), field([6, 7, 8], [50, 90], [0])] },
  S: { count: 2, segments: [city([0, 1, 2, 3, 4, 5, 9, 10, 11], [26, 26], true), road([7], [50, 86]), field([6], [86, 95], [0]), field([8], [14, 95], [0])] },
  T: { count: 1, segments: [city([0, 1, 2, 3, 4, 5, 9, 10, 11], [50, 32]), road([7], [50, 86]), field([6], [86, 95], [0]), field([8], [14, 95], [0])] },
  U: { count: 6, segments: [road([1, 7], [50, 50]), field([0, 8, 9, 10, 11], [22, 70]), field([2, 3, 4, 5, 6], [78, 50])] },
  Ug: { count: 2, segments: [road([1, 7], [50, 50]), field([0, 8, 9, 10, 11], [22, 70]), field([2, 3, 4, 5, 6], [78, 50]), garden([24, 35])] },
  V: { count: 7, segments: [road([7, 10], [36, 64]), field([0, 1, 2, 3, 4, 5, 6, 11], [70, 32]), field([8, 9], [14, 86])] },
  Vg: { count: 2, segments: [road([7, 10], [36, 64]), field([0, 1, 2, 3, 4, 5, 6, 11], [74, 68]), field([8, 9], [14, 86]), garden([73, 27])] },
  W: { count: 4, segments: [road([10], [22, 50]), road([4], [78, 50]), road([7], [50, 80]), field([11, 0, 1, 2, 3], [50, 24]), field([5, 6], [80, 80]), field([8, 9], [20, 80])] },
  X: { count: 1, segments: [road([1], [50, 20]), road([4], [80, 50]), road([7], [50, 80]), road([10], [20, 50]), field([2, 3], [80, 20]), field([5, 6], [80, 80]), field([8, 9], [20, 80]), field([11, 0], [20, 20])] },
  r1: { count: 1, river: true, segments: [field(except(7), [24, 26])] },
  r2: { count: 2, river: true, segments: [field([11, 0, 1, 2, 3], [50, 22]), field([5, 6, 7, 8, 9], [50, 78])] },
  r3: { count: 2, river: true, segments: [field([11, 0, 1, 2, 3, 4, 5, 6], [70, 30]), field([8, 9], [14, 86])] },
  r4: { count: 1, river: true, segments: [road([1, 7], [50, 78]), field([11, 0], [20, 20]), field([2, 3], [80, 20]), field([5, 6], [80, 80]), field([8, 9], [20, 80])] },
  r5: { count: 1, river: true, segments: [road([1, 4], [66, 33]), field([2, 3], [88, 12]), field([0, 11, 5, 6], [26, 24]), field([8, 9], [14, 86])] },
  r6: { count: 1, river: true, segments: [city([0, 1, 2], [50, 10]), city([6, 7, 8], [50, 90]), field([3, 11], [80, 32], [0]), field([5, 9], [80, 68], [1])] },
  r7: { count: 1, river: true, segments: [city([0, 1, 2, 3, 4, 5], [80, 40]), field([6, 11], [64, 86], [0]), field([8, 9], [14, 86])] },
  r8: { count: 1, river: true, segments: [monastery([50, 70]), road([7], [50, 94]), field([11, 0, 1, 2, 3], [50, 22]), field([5, 6, 8, 9], [20, 82])] },
  r9: { count: 1, river: true, segments: [city([0, 1, 2], [50, 10]), field([3, 11], [80, 32], [0]), field([5, 6, 7, 8, 9], [50, 76])] },
  r10: { count: 1, river: true, segments: [field(except(1), [14, 84])] },
  // City gates: a road runs up to a city's wall and ends at its gate (a road with one port ends on its tile).
  gt1: { count: 1, gate: true, segments: [city([0, 1, 2], [50, 9]), road([4], [78, 48]), field([3], [88, 24], [0]), field([5, 6, 7, 8, 9, 10, 11], [30, 70], [0])] },
  gt2: { count: 1, gate: true, segments: [city([0, 1, 2], [50, 9]), road([10], [22, 48]), field([11], [12, 24], [0]), field([3, 4, 5, 6, 7, 8, 9], [70, 70], [0])] },
  gt3: { count: 1, gate: true, segments: [city([0, 1, 2], [50, 9]), road([7], [50, 64]), field([3, 4, 5, 6], [80, 60], [0]), field([8, 9, 10, 11], [20, 60], [0])] },
  gt4: { count: 1, gate: true, segments: [city([0, 1, 2], [50, 8]), city([6, 7, 8], [50, 92]), road([4, 10], [26, 50]), field([3, 11], [80, 28], [0]), field([5, 9], [80, 72], [1])] },
  gt5: { count: 1, gate: true, segments: [city([0, 1, 2], [50, 8]), city([6, 7, 8], [30, 92]), road([4], [78, 52]), field([3, 9, 10, 11], [24, 48], [0, 1]), field([5], [88, 76], [1])] },
  gt6: { count: 1, gate: true, segments: [city([0, 1, 2, 3, 4, 5], [72, 26]), road([7], [49, 82]), field([6], [80, 93], [0]), field([8, 9, 10, 11], [22, 74], [0])] },
  gt7: { count: 1, gate: true, segments: [city([0, 1, 2, 3, 4, 5], [72, 26]), road([10], [24, 56]), field([11], [9, 30], [0]), field([6, 7, 8, 9], [42, 84], [0])] },
} as const satisfies Record<string, TownsTile>;

export type TownsKind = keyof typeof TOWNS_TILES;
export const TOWNS_KINDS = Object.keys(TOWNS_TILES) as TownsKind[];
export const TownsKindSchema = z.enum(TOWNS_KINDS as [TownsKind, ...TownsKind[]]);
export const townsTile = (kind: TownsKind): TownsTile => TOWNS_TILES[kind];

/** The base tiles, in the order of the tile list, the river's, and the city gates'. */
export const TOWNS_BASE: readonly TownsKind[] = TOWNS_KINDS.filter((k) => !townsTile(k).river && !townsTile(k).gate);
export const TOWNS_GATES: readonly TownsKind[] = TOWNS_KINDS.filter((k) => townsTile(k).gate === true);
export const TOWNS_RIVER: readonly TownsKind[] = TOWNS_KINDS.filter((k) => townsTile(k).river === true);
/** How many tiles of a list of kinds there are. */
export const townsCount = (kinds: readonly TownsKind[]): number => kinds.reduce((n, k) => n + townsTile(k).count, 0);

/* ------------------------------------------------------------------ geometry */

/** Directions and sides: 0 north, 1 east, 2 south, 3 west. */
export const TOWNS_STEP: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** A port of the tile turned clockwise `rot` quarter turns. */
export const townsTurnPort = (port: number, rot: number): number => (port + 3 * rot) % 12;
/** The port of the neighbouring tile that a port touches. */
export const townsFacingPort = (port: number): number => (((Math.floor(port / 3) + 2) % 4) * 3 + (2 - (port % 3)));
/** A point on the tile turned clockwise `rot` quarter turns. */
export function townsTurnPoint(at: readonly [number, number], rot: number): [number, number] {
  let [x, y] = at;
  for (let i = 0; i < rot % 4; i++) [x, y] = [100 - y, x];
  return [x, y];
}

/** What a tile, turned, has on one side: the middle port's segment type, or the river. */
export function townsSide(kind: TownsKind, rot: number, side: number): TownsSide {
  const port = side * 3 + 1;
  const seg = townsTile(kind).segments.find((s) => s.ports.some((p) => townsTurnPort(p, rot) === port));
  return seg ? (seg.type as TownsSide) : "river";
}

/* ------------------------------------------------------------------ the wire */

const TownsPlayerSchema = z.string().min(1).max(32);
const CoordSchema = z.number().int().min(-1000).max(1000);
export const TownsRotSchema = z.number().int().min(0).max(3);
export const TownsSegSchema = z.number().int().min(0).max(15);

export const TownsPlacedSchema = z.object({ x: CoordSchema, y: CoordSchema, kind: TownsKindSchema, rot: TownsRotSchema });
export type TownsPlaced = z.infer<typeof TownsPlacedSchema>;

/** A follower or the abbot on the map: on segment `seg` of the `tile`th tile laid. */
export const TownsPieceSchema = z.object({ player: TownsPlayerSchema, kind: z.enum(["follower", "abbot"]), tile: z.number().int().min(0), seg: TownsSegSchema });
export type TownsPiece = z.infer<typeof TownsPieceSchema>;

/** What a player does with a piece after laying the tile. */
export const TownsMoveSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({ kind: z.literal("follower"), seg: TownsSegSchema }),
  z.object({ kind: z.literal("abbot"), seg: TownsSegSchema }),
  /** Take the abbot back from the map, scoring its monastery or garden as it stands. */
  z.object({ kind: z.literal("recall") }),
]);
export type TownsMove = z.infer<typeof TownsMoveSchema>;

/** A place the drawn tile fits, and the segments of it a follower or the abbot could go on there. */
export const TownsOptionSchema = z.object({ x: CoordSchema, y: CoordSchema, rot: TownsRotSchema, follower: z.array(TownsSegSchema), abbot: z.array(TownsSegSchema) });
export type TownsOption = z.infer<typeof TownsOptionSchema>;

/**
 * Who holds part of the map, for shading it in their colour: the players with the most pieces on a road, city,
 * field, monastery or garden (all of them when tied), or who scored it when it was finished (`built`). Each node is
 * a segment of a laid tile, `tile * 16 + seg`.
 */
export const TownsClaimSchema = z.object({ players: z.array(TownsPlayerSchema), nodes: z.array(z.number().int().min(0)), built: z.boolean().optional() });
export type TownsClaim = z.infer<typeof TownsClaimSchema>;
export const townsNode = (tile: number, seg: number): number => tile * 16 + seg;

/* ------------------------------------------------------------------ power pieces */

export const TownsPowerSchema = z.enum(TOWNS.powers);
export type TownsPower = z.infer<typeof TownsPowerSchema>;
/** Powers a player has, by kind. */
export const TownsPowersSchema = z.object({ mason: z.number().int().min(0), bridge: z.number().int().min(0), saboteur: z.number().int().min(0), watchtower: z.number().int().min(0) });
export type TownsPowers = z.infer<typeof TownsPowersSchema>;

const TileIndexSchema = z.number().int().min(0);
const SideSchema = z.number().int().min(0).max(3);

/**
 * What powers have left on the map. A breach is a city wall a saboteur broke: the city on `tile` can't be finished
 * across its side `side` (0 north, 1 east...) until a mason repairs it. A bridge carries roads across a tile, north to
 * south (axis 0) or east to west (axis 1). A watchtower guards a city against saboteurs.
 */
export const TownsEffectsSchema = z.object({
  breaches: z.array(z.object({ tile: TileIndexSchema, side: SideSchema, player: TownsPlayerSchema })),
  bridges: z.array(z.object({ tile: TileIndexSchema, axis: z.number().int().min(0).max(1), player: TownsPlayerSchema })),
  towers: z.array(z.object({ tile: TileIndexSchema, seg: TownsSegSchema, player: TownsPlayerSchema })),
});
export type TownsEffects = z.infer<typeof TownsEffectsSchema>;
export const emptyTownsEffects = (): TownsEffects => ({ breaches: [], bridges: [], towers: [] });

/**
 * A power used on a turn, with the tile laid. A mason lays the tile anywhere next to the map (sides that don't match
 * close what runs into them), or instead repairs a breach. A saboteur lays it anywhere too, and breaks the wall of
 * every city that meets it with a side that doesn't match. A bridge goes on a tile already laid; a watchtower on a
 * city you hold.
 */
export const TownsPowerUseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("mason") }),
  z.object({ kind: z.literal("repair"), breach: z.number().int().min(0) }),
  z.object({ kind: z.literal("saboteur") }),
  z.object({ kind: z.literal("bridge"), tile: TileIndexSchema, axis: z.number().int().min(0).max(1) }),
  z.object({ kind: z.literal("watchtower"), tile: TileIndexSchema, seg: TownsSegSchema }),
]);
export type TownsPowerUse = z.infer<typeof TownsPowerUseSchema>;

/** A tile in your hand, and (on your turn) every place it fits. */
export const TownsHeldSchema = z.object({ kind: TownsKindSchema, options: z.array(TownsOptionSchema) });
export type TownsHeld = z.infer<typeof TownsHeldSchema>;

/** The followers each player gets with this many sets of the base tiles. */
export const townsFollowers = (scale: number): number => TOWNS.scaleFollowers[scale] ?? TOWNS.followers;

export const TOWNS_FEATURES = ["road", "city", "monastery", "garden", "field"] as const;
export const TownsFeatureSchema = z.enum(TOWNS_FEATURES);
export type TownsFeature = z.infer<typeof TownsFeatureSchema>;

/** One feature scored: who scored (everyone tied for the most pieces in it), what each scored, and how big it was. */
export const TownsScoreSchema = z.object({
  feature: TownsFeatureSchema,
  players: z.array(TownsPlayerSchema),
  points: z.number().int().min(0),
  tiles: z.number().int().min(0),
  /** Finished (an unfinished one scores at the end, or when its abbot is taken back). */
  done: z.boolean(),
  /** A field: the finished cities it touches. */
  cities: z.number().int().min(0).optional(),
});
export type TownsScore = z.infer<typeof TownsScoreSchema>;

/** The last turn: who laid a tile, what scored, and tiles that fitted nowhere and were put away first. */
export const TownsEventSchema = z.object({
  id: z.number().int().min(0),
  player: TownsPlayerSchema,
  scores: z.array(TownsScoreSchema),
  discarded: z.array(TownsKindSchema),
  /** A power piece used this turn (a mason repairing a breach is "repair"). */
  used: z.enum(["mason", "repair", "saboteur", "bridge", "watchtower"]).optional(),
  /** Power pieces earned by finishing a city with a pennant. */
  earned: z.array(z.object({ player: TownsPlayerSchema, power: z.enum(["mason", "bridge", "saboteur", "watchtower"]) })).optional(),
});
export type TownsEvent = z.infer<typeof TownsEventSchema>;

/** Each player's points so far, followers in hand, and whether the abbot is in hand. */
export const TownsSeatSchema = z.object({
  player: TownsPlayerSchema,
  points: z.number().int().min(0),
  followers: z.number().int().min(0),
  abbot: z.boolean(),
  /** Tiles in their hand, when playing with hands (once they are dealt). */
  held: z.number().int().min(0).optional(),
  /** Power pieces they have, when playing with them. */
  powers: TownsPowersSchema.optional(),
});
export type TownsSeat = z.infer<typeof TownsSeatSchema>;

/** A player's points by where they came from. */
export const TownsTallySchema = z.object({ player: TownsPlayerSchema, road: z.number().int(), city: z.number().int(), monastery: z.number().int(), garden: z.number().int(), field: z.number().int() });
export type TownsTally = z.infer<typeof TownsTallySchema>;
