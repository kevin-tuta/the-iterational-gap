import {
  TOWNS,
  TOWNS_STEP,
  townsFacingPort,
  townsSide,
  townsTile,
  townsTurnPort,
  type PlayerId,
  type TownsFeature,
  type TownsKind,
  type TownsMove,
  type TownsOption,
  type TownsPiece,
  type TownsPlaced,
  type TownsEffects,
  type TownsScore,
} from "@dtg/protocol";

/**
 * Tile Towns' rules, read from the tile data in the protocol: where a tile fits, the roads, cities and fields
 * that tiles join into, when they are finished, and what they score. Pure functions over plain data.
 */

/** The map: the tiles in the order they were laid, and the pieces on them. */
export interface TownsMap {
  tiles: TownsPlaced[];
  pieces: TownsPiece[];
  /** The river's last bend (1 right, 3 left), so the next can't turn the same way; null before the first. */
  bend: number | null;
  /** What power pieces have left on the map: breaches, bridges and watchtowers. */
  effects?: TownsEffects;
}

/** A segment of a tile on the map. */
export interface Node {
  tile: number;
  seg: number;
}

/** A road, city or field: the segments joined into it across tiles. */
export interface Feature {
  type: "road" | "city" | "field";
  nodes: Node[];
  /** Tiles it covers, and pennants in it. */
  tiles: number;
  pennants: number;
  /** Ports at the edge of the map: none left means it is finished (a field never is). */
  open: number;
  done: boolean;
}

const key = (x: number, y: number): string => `${x},${y}`;
const nodeKey = (n: Node): string => `${n.tile}:${n.seg}`;

/** Which segment of a tile, as it lies, owns each of its twelve ports (-1 for the river). */
function portOwners(t: TownsPlaced): number[] {
  const owners = new Array<number>(12).fill(-1);
  townsTile(t.kind).segments.forEach((s, j) => {
    for (const p of s.ports) owners[townsTurnPort(p, t.rot)] = j;
  });
  return owners;
}

/** The map with lookups: which tile is in a cell, and which segment of a tile owns each (turned) port. */
export class Grid {
  private readonly cells: Map<string, number>;
  private readonly owners: number[][];
  /** A tile laid on top of another grid's lookups (see `with`), so trying a tile doesn't copy them. */
  private readonly extra: { key: string; tile: number; owners: number[] } | null = null;
  /** Breached city walls (`tile:side`), and bridged tiles with their axis. */
  private readonly breaches: Set<string>;
  private readonly bridges: Map<number, number>;

  constructor(
    readonly tiles: readonly TownsPlaced[],
    base?: Grid,
    readonly effects?: TownsEffects,
  ) {
    this.breaches = new Set((effects?.breaches ?? []).map((b) => `${b.tile}:${b.side}`));
    this.bridges = new Map((effects?.bridges ?? []).map((b) => [b.tile, b.axis]));
    if (base && !base.extra && tiles.length === base.tiles.length + 1) {
      const t = tiles[tiles.length - 1]!;
      this.cells = base.cells;
      this.owners = base.owners;
      this.extra = { key: key(t.x, t.y), tile: tiles.length - 1, owners: portOwners(t) };
      return;
    }
    this.cells = new Map();
    this.owners = [];
    tiles.forEach((t, i) => {
      this.cells.set(key(t.x, t.y), i);
      this.owners[i] = portOwners(t);
    });
  }

  /** A grid with one more tile laid (the tile list is copied; the lookups are shared). */
  with(t: TownsPlaced): Grid {
    return new Grid([...this.tiles, t], this, this.effects);
  }

  /** The axis a tile is bridged along (0 north–south, 1 east–west), if it is. */
  bridgeAxis(tile: number): number | undefined {
    return this.bridges.get(tile);
  }

  /** Whether a city's wall on one side of a tile was breached by a saboteur. */
  breached(tile: number, side: number): boolean {
    return this.breaches.has(`${tile}:${side}`);
  }

  /**
   * Across a side of a tile from one of its ports: the tile and segment on the far side, as a road, city or field
   * of `type` would carry on into it. A road crossing a bridged tile carries on to the tile beyond it.
   * `null` means the map ends there; `undefined`, that nothing of that type carries on.
   */
  across(tile: number, port: number, type: string): Node | null | undefined {
    const side = Math.floor(port / 3);
    let next = this.beyond(tile, side);
    if (next === undefined) return null;
    if (type === "road" && port % 3 === 1 && this.bridgeAxis(next) === side % 2) {
      next = this.beyond(next, side);
      if (next === undefined) return null;
    }
    const seg = this.owner(next, townsFacingPort(port));
    if (seg < 0 || this.segment({ tile: next, seg }).type !== type) return undefined;
    return { tile: next, seg };
  }

  at(x: number, y: number): number | undefined {
    if (this.extra) {
      const k = key(x, y);
      return k === this.extra.key ? this.extra.tile : this.cells.get(k);
    }
    return this.cells.get(key(x, y));
  }

  /** The segment of a tile that owns a turned port, or -1 for the river. */
  owner(tile: number, port: number): number {
    return (tile === this.extra?.tile ? this.extra.owners : this.owners[tile]!)[port]!;
  }

  /** A segment's ports, turned as its tile lies. */
  ports(n: Node): number[] {
    const t = this.tiles[n.tile]!;
    return townsTile(t.kind).segments[n.seg]!.ports.map((p) => townsTurnPort(p, t.rot));
  }

  segment(n: Node) {
    return townsTile(this.tiles[n.tile]!.kind).segments[n.seg]!;
  }

  /** The tile beyond one side of a tile, if any. */
  beyond(tile: number, side: number): number | undefined {
    const t = this.tiles[tile]!;
    const [dx, dy] = TOWNS_STEP[side]!;
    return this.at(t.x + dx, t.y + dy);
  }

  /** The road, city or field a segment is part of. */
  feature(start: Node): Feature {
    const type = this.segment(start).type as Feature["type"];
    const seen = new Set([nodeKey(start)]);
    const nodes: Node[] = [];
    const queue = [start];
    let open = 0;
    while (queue.length) {
      const n = queue.pop()!;
      nodes.push(n);
      for (const p of this.ports(n)) {
        const m = this.across(n.tile, p, type);
        if (m === null) {
          open++;
          continue;
        }
        // A road or city that runs into something else just ends there (a road by the river, or a side that didn't
        // match laid by a mason), unless a saboteur breached the city's wall there.
        if (m === undefined) {
          if (type === "city" && this.breached(n.tile, Math.floor(p / 3))) open++;
          continue;
        }
        if (seen.has(nodeKey(m))) continue;
        seen.add(nodeKey(m));
        queue.push(m);
      }
    }
    const tiles = new Set(nodes.map((n) => n.tile)).size;
    const pennants = nodes.filter((n) => this.segment(n).pennant).length;
    return { type, nodes, tiles, pennants, open, done: type !== "field" && open === 0 };
  }

  /** Tiles in the eight cells around a tile. */
  around(tile: number): number {
    const t = this.tiles[tile]!;
    let n = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && this.at(t.x + dx, t.y + dy) !== undefined) n++;
    return n;
  }

  /** The finished cities a field touches, each once. */
  fieldCities(f: Feature): Feature[] {
    const seen = new Set<string>();
    const out: Feature[] = [];
    for (const n of f.nodes) {
      for (const c of this.segment(n).cities ?? []) {
        if (seen.has(nodeKey({ tile: n.tile, seg: c }))) continue;
        const city = this.feature({ tile: n.tile, seg: c });
        for (const m of city.nodes) seen.add(nodeKey(m));
        if (city.done) out.push(city);
      }
    }
    return out;
  }
}

/* ------------------------------------------------------------------ placing */

/** Whether a tile turned so fits in a cell: next to the map, every side matching its neighbour's, and the river carried on. */
export function fits(grid: Grid, kind: TownsKind, x: number, y: number, rot: number, bend: number | null): boolean {
  if (grid.at(x, y) !== undefined) return false;
  let touches = false;
  let riverIn = -1;
  for (let side = 0; side < 4; side++) {
    const [dx, dy] = TOWNS_STEP[side]!;
    const n = grid.at(x + dx, y + dy);
    if (n === undefined) continue;
    touches = true;
    const theirs = grid.tiles[n]!;
    const mine = townsSide(kind, rot, side);
    if (mine !== townsSide(theirs.kind, theirs.rot, (side + 2) % 4)) return false;
    if (mine === "river") riverIn = side;
  }
  if (!touches) return false;
  if (!townsTile(kind).river) return true;
  // A river tile carries the river on from its open end, and doesn't bend the same way twice running.
  if (riverIn < 0) return false;
  const turn = riverTurn(kind, rot, riverIn);
  return turn === 0 || turn !== bend;
}

/** How a river tile entered from `entry` turns the river: 0 straight on (or the lake), 1 right, 3 left. */
export function riverTurn(kind: TownsKind, rot: number, entry: number): number {
  const out = [0, 1, 2, 3].find((s) => s !== entry && townsSide(kind, rot, s) === "river");
  if (out === undefined) return 0;
  return (out - ((entry + 2) % 4) + 4) % 4;
}

/** Empty cells next to the map. */
function frontier(grid: Grid): [number, number][] {
  const out = new Map<string, [number, number]>();
  for (const t of grid.tiles)
    for (const [dx, dy] of TOWNS_STEP) {
      const x = t.x + dx!;
      const y = t.y + dy!;
      if (grid.at(x, y) === undefined) out.set(key(x, y), [x, y]);
    }
  return [...out.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** Pieces in hand: followers left, and whether the abbot is. */
export interface Hand {
  followers: number;
  abbot: boolean;
}

/** Pieces a player has in hand, out of `followers` followers and the abbot. */
export function handOf(map: TownsMap, player: PlayerId, followers: number = TOWNS.followers): Hand {
  const mine = map.pieces.filter((p) => p.player === player);
  return { followers: followers - mine.filter((p) => p.kind === "follower").length, abbot: !mine.some((p) => p.kind === "abbot") };
}

const pieceOn = (pieces: readonly TownsPiece[], n: Node): TownsPiece | undefined => pieces.find((p) => p.tile === n.tile && p.seg === n.seg);

/**
 * The map with every road, city and field on it worked out once: which one each segment is part of, and
 * whether anyone stands on it. A tile laid next to the map joins the features its edges touch, so this
 * answers questions about many places a tile could go without working the features out again for each.
 */
export class MapIndex {
  readonly grid: Grid;
  readonly features: Feature[] = [];
  private readonly ids = new Map<string, number>();
  private readonly taken: boolean[] = [];
  private readonly cities = new Map<number, Set<number>>();

  constructor(readonly map: TownsMap) {
    this.grid = new Grid(map.tiles, undefined, map.effects);
    const on = new Set(map.pieces.map(nodeKey));
    map.tiles.forEach((t, tile) =>
      townsTile(t.kind).segments.forEach((s, seg) => {
        if ((s.type !== "road" && s.type !== "city" && s.type !== "field") || this.ids.has(nodeKey({ tile, seg }))) return;
        const f = this.grid.feature({ tile, seg });
        const id = this.features.length;
        this.features.push(f);
        for (const n of f.nodes) this.ids.set(nodeKey(n), id);
        this.taken.push(f.nodes.some((n) => on.has(nodeKey(n))));
      }),
    );
  }

  /** The features on the map that a segment of a tile laid so would join. */
  joins(placed: TownsPlaced, seg: number): number[] {
    const s = townsTile(placed.kind).segments[seg]!;
    const out: number[] = [];
    for (const port of s.ports) {
      const p = townsTurnPort(port, placed.rot);
      const side = Math.floor(p / 3);
      const [dx, dy] = TOWNS_STEP[side]!;
      let next = this.grid.at(placed.x + dx, placed.y + dy);
      if (next === undefined) continue;
      // A road carries on across a bridge to the tile beyond.
      if (s.type === "road" && p % 3 === 1 && this.grid.bridgeAxis(next) === side % 2) {
        next = this.grid.beyond(next, side);
        if (next === undefined) continue;
      }
      const theirs = this.grid.owner(next, townsFacingPort(p));
      if (theirs < 0 || this.grid.segment({ tile: next, seg: theirs }).type !== s.type) continue;
      const id = this.ids.get(nodeKey({ tile: next, seg: theirs }));
      if (id !== undefined && !out.includes(id)) out.push(id);
    }
    return out;
  }

  /** The feature a segment on the map is part of. */
  featureOf(n: Node): number | undefined {
    return this.ids.get(nodeKey(n));
  }

  /** Whether anyone stands on what a segment of a tile laid so would join. */
  occupied(placed: TownsPlaced, seg: number): boolean {
    return this.joins(placed, seg).some((id) => this.taken[id]);
  }

  /** A field's finished cities on the map as it stands, as feature numbers. */
  fieldCities(id: number): Set<number> {
    let out = this.cities.get(id);
    if (!out) {
      out = new Set();
      for (const c of this.grid.fieldCities(this.features[id]!)) {
        const cid = this.ids.get(nodeKey(c.nodes[0]!));
        if (cid !== undefined) out.add(cid);
      }
      this.cities.set(id, out);
    }
    return out;
  }
}

/** Whether a tile fits anywhere on the map. */
export function fitsAnywhere(map: TownsMap, kind: TownsKind, grid: Grid = new Grid(map.tiles)): boolean {
  for (const [x, y] of frontier(grid)) for (let rot = 0; rot < 4; rot++) if (fits(grid, kind, x, y, rot, map.bend)) return true;
  return false;
}

/**
 * Every place a tile fits, and on each the segments a follower could go (a road, city, monastery or field
 * nobody stands on anywhere along it) and the abbot could go (a monastery or garden), given the pieces in hand.
 * Pass the map's index when asking about several tiles on the same map.
 */
export function townsOptions(map: TownsMap, kind: TownsKind, hand: Hand = { followers: TOWNS.followers, abbot: true }, index?: MapIndex): TownsOption[] {
  let ix = index;
  const grid = ix?.grid ?? new Grid(map.tiles, undefined, map.effects);
  const out: TownsOption[] = [];
  for (const [x, y] of frontier(grid))
    for (let rot = 0; rot < 4; rot++) {
      if (!fits(grid, kind, x, y, rot, map.bend)) continue;
      const follower: number[] = [];
      const abbot: number[] = [];
      townsTile(kind).segments.forEach((s, seg) => {
        if (s.type === "garden" || s.type === "monastery") {
          if (hand.abbot) abbot.push(seg);
          if (s.type === "monastery" && hand.followers > 0) follower.push(seg);
        } else if (hand.followers > 0 && !(ix ??= new MapIndex(map)).occupied({ x, y, kind, rot }, seg)) follower.push(seg);
      });
      out.push({ x, y, rot, follower, abbot });
    }
  return out;
}

/* ------------------------------------------------------------------ scoring */

/** The players with the most followers on a feature (all of them when they tie). */
export function majority(pieces: readonly TownsPiece[], nodes: readonly Node[]): PlayerId[] {
  const counts = new Map<PlayerId, number>();
  for (const n of nodes) {
    const p = pieceOn(pieces, n);
    if (p) counts.set(p.player, (counts.get(p.player) ?? 0) + 1);
  }
  const top = Math.max(0, ...counts.values());
  return top === 0 ? [] : [...counts.entries()].filter(([, c]) => c === top).map(([p]) => p).sort();
}

/** What a road or city scores: finished, or as it stands at the end. */
export function featurePoints(f: Feature): number {
  const P = TOWNS.points;
  if (f.type === "road") return f.tiles * P.road;
  if (f.type === "city") return f.done ? f.tiles * P.city + f.pennants * P.pennant : f.tiles * P.cityOpen + f.pennants * P.pennantOpen;
  return 0;
}

/** A monastery or garden: 1 for its tile and 1 for each tile around it (9 when it is surrounded). */
export const cloisterPoints = (grid: Grid, tile: number): number => (grid.around(tile) === 8 ? TOWNS.points.cloister : 1 + grid.around(tile));

const cloisterType = (grid: Grid, n: Node): "monastery" | "garden" => grid.segment(n).type as "monastery" | "garden";

/** Takes the pieces on some segments back to their players' hands. */
const lift = (map: TownsMap, nodes: readonly Node[]): void => {
  const gone = new Set(nodes.map(nodeKey));
  map.pieces = map.pieces.filter((p) => !gone.has(nodeKey(p)));
};

/**
 * Lays a tile and carries out the move with a piece (the caller has checked both are allowed), then scores
 * what that finished: roads and cities the tile is part of, and monasteries and gardens it surrounded. Their
 * pieces go home. Returns what scored, in order.
 */
/** A score, and the segments of what scored (for remembering who built it). */
export type Scored = TownsScore & { nodes?: Node[] };

export function layTile(map: TownsMap, player: PlayerId, placed: TownsPlaced, move: TownsMove, before?: Grid): Scored[] {
  let grid = before && before.tiles === map.tiles && before.effects === map.effects ? before : new Grid(map.tiles, undefined, map.effects);
  if (townsTile(placed.kind).river) {
    const inSide = [0, 1, 2, 3].find((side) => {
      const [dx, dy] = TOWNS_STEP[side]!;
      return townsSide(placed.kind, placed.rot, side) === "river" && grid.at(placed.x + dx, placed.y + dy) !== undefined;
    });
    const turn = inSide === undefined ? 0 : riverTurn(placed.kind, placed.rot, inSide);
    if (turn !== 0) map.bend = turn;
  }
  grid = grid.with(placed);
  map.tiles = grid.tiles as TownsPlaced[];
  const tile = map.tiles.length - 1;
  const scores: Scored[] = [];
  if (move.kind === "follower" || move.kind === "abbot") map.pieces = [...map.pieces, { player, kind: move.kind, tile, seg: move.seg }];
  if (move.kind === "recall") {
    const abbot = map.pieces.find((p) => p.player === player && p.kind === "abbot");
    if (abbot) {
      const points = cloisterPoints(grid, abbot.tile);
      scores.push({ feature: cloisterType(grid, abbot), players: [player], points, tiles: 1 + grid.around(abbot.tile), done: points === TOWNS.points.cloister });
      lift(map, [abbot]);
    }
  }
  // Roads and cities this tile finished.
  const seen = new Set<string>();
  townsTile(placed.kind).segments.forEach((s, seg) => {
    if (s.type !== "road" && s.type !== "city") return;
    if (seen.has(nodeKey({ tile, seg }))) return;
    const f = grid.feature({ tile, seg });
    for (const n of f.nodes) seen.add(nodeKey(n));
    if (!f.done) return;
    const players = majority(map.pieces, f.nodes);
    if (players.length === 0) return;
    scores.push({ feature: f.type, players, points: featurePoints(f), tiles: f.tiles, done: true, nodes: f.nodes });
    lift(map, f.nodes);
  });
  // Roads and cities next to it that a side which didn't match closed (laid with a mason or saboteur).
  for (let side = 0; side < 4; side++) {
    const next = grid.beyond(tile, side);
    if (next === undefined) continue;
    const seg = grid.owner(next, townsFacingPort(side * 3 + 1));
    if (seg < 0 || seen.has(nodeKey({ tile: next, seg }))) continue;
    const sc = scoreIfDone(map, grid, { tile: next, seg }, seen);
    if (sc) scores.push(sc);
  }
  // Monasteries and gardens this tile surrounded (its own included).
  for (const p of [...map.pieces]) {
    const t = map.tiles[p.tile]!;
    if (Math.abs(t.x - placed.x) > 1 || Math.abs(t.y - placed.y) > 1) continue;
    const type = grid.segment(p).type;
    if ((type !== "monastery" && type !== "garden") || grid.around(p.tile) < 8) continue;
    scores.push({ feature: type, players: [p.player], points: TOWNS.points.cloister, tiles: 9, done: true, nodes: [{ tile: p.tile, seg: p.seg }] });
    lift(map, [p]);
  }
  return scores;
}

/**
 * The end of the game: every piece left on the map scores what its feature is worth unfinished. Roads 1 a
 * tile, cities 1 a tile and 1 a pennant, monasteries and gardens 1 and 1 for each tile around, and fields 3
 * for each finished city they touch, for whoever has the most farmers there.
 */
export function endScores(map: TownsMap): TownsScore[] {
  const grid = new Grid(map.tiles, undefined, map.effects);
  const out: TownsScore[] = [];
  const seen = new Set<string>();
  // Fields last, as the board game counts them.
  const order: TownsFeature[] = ["road", "city", "monastery", "garden", "field"];
  const pieces = [...map.pieces].sort((a, b) => order.indexOf(grid.segment(a).type as TownsFeature) - order.indexOf(grid.segment(b).type as TownsFeature) || a.tile - b.tile || a.seg - b.seg);
  for (const p of pieces) {
    if (seen.has(nodeKey(p))) continue;
    const type = grid.segment(p).type;
    if (type === "monastery" || type === "garden") {
      seen.add(nodeKey(p));
      out.push({ feature: type, players: [p.player], points: cloisterPoints(grid, p.tile), tiles: 1 + grid.around(p.tile), done: false });
      continue;
    }
    const f = grid.feature(p);
    for (const n of f.nodes) seen.add(nodeKey(n));
    const players = majority(map.pieces, f.nodes);
    if (f.type === "field") {
      const cities = grid.fieldCities(f).length;
      if (cities > 0) out.push({ feature: "field", players, points: cities * TOWNS.points.farm, tiles: f.tiles, done: false, cities });
    } else out.push({ feature: f.type, players, points: featurePoints(f), tiles: f.tiles, done: f.done });
  }
  return out;
}

/**
 * Who holds what on the map: every road, city and field with pieces on it, with the players who have the most
 * there, and every monastery or garden with a piece on it.
 */
export function holdings(index: MapIndex): { players: PlayerId[]; nodes: Node[] }[] {
  const out: { players: PlayerId[]; nodes: Node[] }[] = [];
  const pieces = index.map.pieces;
  const done = new Set<number>();
  for (const p of pieces) {
    const type = index.grid.segment(p).type;
    if (type === "monastery" || type === "garden") {
      out.push({ players: [p.player], nodes: [{ tile: p.tile, seg: p.seg }] });
      continue;
    }
    const id = index.featureOf(p);
    if (id === undefined || done.has(id)) continue;
    done.add(id);
    const f = index.features[id]!;
    out.push({ players: majority(pieces, f.nodes), nodes: f.nodes });
  }
  return out;
}

/* ------------------------------------------------------------------ power pieces */

/** Scores a road or city if it is finished and anyone stands on it, sending its pieces home. */
function scoreIfDone(map: TownsMap, grid: Grid, n: Node, seen?: Set<string>): Scored | null {
  const type = grid.segment(n).type;
  if (type !== "road" && type !== "city") return null;
  const f = grid.feature(n);
  for (const m of f.nodes) seen?.add(nodeKey(m));
  if (!f.done) return null;
  const players = majority(map.pieces, f.nodes);
  if (players.length === 0) return null;
  lift(map, f.nodes);
  return { feature: f.type, players, points: featurePoints(f), tiles: f.tiles, done: true, nodes: f.nodes };
}

/** Whether a mason or saboteur can lay a tile in a cell: empty and next to the map. River tiles must follow the river. */
export function fitsLoose(grid: Grid, kind: TownsKind, x: number, y: number): boolean {
  if (townsTile(kind).river || grid.at(x, y) !== undefined) return false;
  return TOWNS_STEP.some(([dx, dy]) => grid.at(x + dx!, y + dy!) !== undefined);
}

/** The cities whose walls a saboteur would breach by laying a tile so: each city side a side of it that isn't a city meets. */
export function sabotageSeams(grid: Grid, effects: TownsEffects | undefined, placed: TownsPlaced): { tile: number; side: number }[] {
  const out: { tile: number; side: number }[] = [];
  const guarded = (n: Node): boolean => {
    const towers = effects?.towers ?? [];
    if (towers.length === 0) return false;
    const f = grid.feature(n);
    return towers.some((t) => f.nodes.some((m) => m.tile === t.tile && m.seg === t.seg));
  };
  for (let side = 0; side < 4; side++) {
    const [dx, dy] = TOWNS_STEP[side]!;
    const next = grid.at(placed.x + dx, placed.y + dy);
    if (next === undefined) continue;
    const theirs = grid.tiles[next]!;
    const theirSide = (side + 2) % 4;
    if (townsSide(theirs.kind, theirs.rot, theirSide) !== "city" || townsSide(placed.kind, placed.rot, side) === "city") continue;
    if (grid.breached(next, theirSide)) continue;
    if (guarded({ tile: next, seg: grid.owner(next, theirSide * 3 + 1) })) continue;
    out.push({ tile: next, side: theirSide });
  }
  return out;
}

/**
 * Every place a mason (or a saboteur) could lay a tile: any empty cell next to the map, turned any way, with the
 * pieces that could go on it. A saboteur's places are those where it breaches at least one city wall.
 */
export function looseOptions(map: TownsMap, kind: TownsKind, hand: Hand, power: "mason" | "saboteur", index: MapIndex = new MapIndex(map)): TownsOption[] {
  const grid = index.grid;
  const out: TownsOption[] = [];
  for (const [x, y] of frontier(grid))
    for (let rot = 0; rot < 4; rot++) {
      if (!fitsLoose(grid, kind, x, y)) continue;
      const placed = { x, y, kind, rot };
      if (power === "saboteur" && sabotageSeams(grid, map.effects, placed).length === 0) continue;
      const follower: number[] = [];
      const abbot: number[] = [];
      townsTile(kind).segments.forEach((s, seg) => {
        if (s.type === "garden" || s.type === "monastery") {
          if (hand.abbot) abbot.push(seg);
          if (s.type === "monastery" && hand.followers > 0) follower.push(seg);
        } else if (hand.followers > 0 && !index.occupied(placed, seg)) follower.push(seg);
      });
      out.push({ x, y, rot, follower, abbot });
    }
  return out;
}

/**
 * Tiles a bridge could go on: a tile whose two opposite sides are both field, with a road running up to each of
 * those sides from the tiles beyond. The bridge carries the road across, joining the two.
 */
export function bridgeSpots(map: TownsMap, index: MapIndex = new MapIndex(map)): { tile: number; axis: number }[] {
  const grid = index.grid;
  const out: { tile: number; axis: number }[] = [];
  map.tiles.forEach((_, tile) => {
    if (grid.bridgeAxis(tile) !== undefined) return;
    for (const axis of [0, 1]) {
      const ok = [axis, axis + 2].every((side) => {
        const mine = grid.owner(tile, side * 3 + 1);
        if (mine < 0 || grid.segment({ tile, seg: mine }).type !== "field") return false;
        const next = grid.beyond(tile, side);
        if (next === undefined) return false;
        const theirs = grid.owner(next, townsFacingPort(side * 3 + 1));
        return theirs >= 0 && grid.segment({ tile: next, seg: theirs }).type === "road";
      });
      if (ok) out.push({ tile, axis });
    }
  });
  return out;
}

/** Cities a player could put a watchtower on: unfinished ones they hold (alone or tied), without one already. Each as the segment their follower stands on. */
export function towerSpots(map: TownsMap, player: PlayerId, index: MapIndex = new MapIndex(map)): Node[] {
  const towers = map.effects?.towers ?? [];
  const out: Node[] = [];
  for (const h of holdings(index)) {
    if (!h.players.includes(player)) continue;
    const first = h.nodes[0]!;
    if (index.grid.segment(first).type !== "city") continue;
    const id = index.featureOf(first);
    if (id === undefined || index.features[id]!.done) continue;
    if (towers.some((t) => h.nodes.some((n) => n.tile === t.tile && n.seg === t.seg))) continue;
    const mine = map.pieces.find((p) => p.player === player && h.nodes.some((n) => n.tile === p.tile && n.seg === p.seg));
    out.push(mine ? { tile: mine.tile, seg: mine.seg } : first);
  }
  return out;
}

/** A mason repairs a breach: the city's wall is whole again, and the city scores if that finished it. */
export function repairBreach(map: TownsMap, breach: number): Scored[] {
  const b = map.effects?.breaches[breach];
  if (!map.effects || !b) return [];
  map.effects = { ...map.effects, breaches: map.effects.breaches.filter((_, i) => i !== breach) };
  const grid = new Grid(map.tiles, undefined, map.effects);
  const sc = scoreIfDone(map, grid, { tile: b.tile, seg: grid.owner(b.tile, b.side * 3 + 1) });
  return sc ? [sc] : [];
}

/** A bridge goes on a tile: the roads either side join, and score if that finished them. */
export function buildBridge(map: TownsMap, player: PlayerId, tile: number, axis: number): Scored[] {
  const effects = map.effects ?? { breaches: [], bridges: [], towers: [] };
  map.effects = { ...effects, bridges: [...effects.bridges, { tile, axis, player }] };
  const grid = new Grid(map.tiles, undefined, map.effects);
  const next = grid.beyond(tile, axis);
  if (next === undefined) return [];
  const sc = scoreIfDone(map, grid, { tile: next, seg: grid.owner(next, townsFacingPort(axis * 3 + 1)) });
  return sc ? [sc] : [];
}
