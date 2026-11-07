import { DEFAULT_SETTINGS, TOWNS, TOWNS_BASE, TOWNS_GATES, TOWNS_RIVER, townsFollowers, townsTile, type PlayerId, type ScoreLine, type ServerMessageBody, type TownsFeature, type TownsClaim, type TownsEvent, type TownsKind, type TownsOption, type TownsPower, type TownsScore, emptyTownsEffects, townsNode } from "@dtg/protocol";
import { Grid, MapIndex, bridgeSpots, buildBridge, endScores, fitsAnywhere, handOf, holdings, layTile, looseOptions, repairBreach, sabotageSeams, towerSpots, townsOptions, type Scored, type TownsMap } from "../../lib/towns/rules.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { shuffle } from "../../shared/rng.js";
import type { TownsState } from "../../shared/types.js";
import { playingPlayers, setPhase } from "../../shared/view.js";

/**
 * Tile Towns. Players take turns: draw a tile, lay it where its edges match the map, and maybe put a
 * follower on a road, city, monastery or field of it, or the abbot on its monastery or garden, or instead
 * take the abbot back. Finished roads, cities, monasteries and gardens score at once and their pieces go
 * home. When the tiles run out, what is left on the map scores, fields included. A tile that fits nowhere is
 * shown, put away, and another drawn. There is no clock.
 *
 * The host can play with more sets of the base tiles (followers grow with them, more slowly), and with hands:
 * once the river is laid each player holds a few tiles, plays one a turn and draws back up. A held tile that
 * fits nowhere is swapped at the start of its owner's turn. When the pile is empty the hands are played out.
 *
 * With power pieces, everyone starts with a mason and earns a random power for each city with a pennant they help
 * finish. One power can go with each tile: a mason or saboteur lays it anywhere next to the map, a mason can
 * instead repair a breach, a bridge goes on a tile already laid and a watchtower on a city the player holds.
 */
export const towns: Feature = {
  name: "towns",
  messages: {
    townsPlace(ctx, from, msg) {
      const s = ctx.state;
      const g = s.towns;
      if (!g || s.phase !== "townsTurn" || !ready(g) || msg.turn !== g.turn) return ctx.error(from.conn, "wrongPhase", "It isn't time to lay a tile");
      const player = from.player?.id;
      if (player !== current(g)) return ctx.error(from.conn, "notAllowed", "It isn't your turn");
      const held = g.hands ? g.hands[player] ?? [] : null;
      const kind = held ? msg.kind : g.tile;
      if (!kind || (held && !held.includes(kind))) return ctx.error(from.conn, "badMessage", "That tile isn't in your hand");
      const map = mapOf(g);
      const hand = handOf(map, player, followersOf(g));
      const use = msg.power;
      const spend: TownsPower | null = use ? (use.kind === "repair" ? "mason" : use.kind) : null;
      if (spend && (!g.powers || (g.powers[player]?.[spend] ?? 0) < 1)) return ctx.error(from.conn, "badMessage", "You don't have that power");
      const loose = use?.kind === "mason" || use?.kind === "saboteur" ? use.kind : null;
      const index = new MapIndex(map);
      const option = (loose ? looseOptions(map, kind, hand, loose, index) : townsOptions(map, kind, hand, index)).find((o) => o.x === msg.x && o.y === msg.y && o.rot === msg.rot);
      if (!option) return ctx.error(from.conn, "badMessage", "The tile doesn't fit there");
      if (use?.kind === "repair" && !map.effects?.breaches[use.breach]) return ctx.error(from.conn, "badMessage", "There's no breach there");
      if (use?.kind === "bridge" && !bridgeSpots(map, index).some((b) => b.tile === use.tile && b.axis === use.axis)) return ctx.error(from.conn, "badMessage", "A bridge can't go there");
      if (use?.kind === "watchtower" && !towerSpots(map, player, index).some((n) => n.tile === use.tile && n.seg === use.seg)) return ctx.error(from.conn, "badMessage", "A watchtower can't go there");
      const m = msg.move;
      if (m.kind === "follower" && !option.follower.includes(m.seg)) return ctx.error(from.conn, "badMessage", "A follower can't go there");
      if (m.kind === "abbot" && !option.abbot.includes(m.seg)) return ctx.error(from.conn, "badMessage", "The abbot can't go there");
      if (m.kind === "recall" && hand.abbot) return ctx.error(from.conn, "badMessage", "Your abbot isn't on the map");
      const placed = { x: msg.x, y: msg.y, kind, rot: msg.rot };
      // A saboteur breaks the walls before the tile goes down, so the cities it meets stay open.
      if (use?.kind === "saboteur") {
        const seams = sabotageSeams(index.grid, map.effects, placed);
        const effects = map.effects ?? emptyTownsEffects();
        map.effects = { ...effects, breaches: [...effects.breaches, ...seams.map((b) => ({ ...b, player }))] };
      }
      const scored = layTile(map, player, placed, m);
      if (use?.kind === "repair") scored.push(...repairBreach(map, use.breach));
      if (use?.kind === "bridge") scored.push(...buildBridge(map, player, use.tile, use.axis));
      if (use?.kind === "watchtower") {
        const effects = map.effects ?? emptyTownsEffects();
        map.effects = { ...effects, towers: [...effects.towers, { tile: use.tile, seg: use.seg, player }] };
      }
      if (spend && g.powers?.[player]) g.powers[player][spend]--;
      if (map.effects) g.effects = map.effects;
      if (held) {
        held.splice(held.indexOf(kind), 1);
        if (g.stack.length > 0) held.push(g.stack.shift()!);
      }
      g.tiles = map.tiles;
      (g.latest ??= {})[player] = map.tiles.length - 1;
      g.pieces = map.pieces;
      g.bend = map.bend;
      const earned: NonNullable<TownsEvent["earned"]> = [];
      const scores = award(g, scored, ctx, earned);
      g.turn++;
      g.seat = (g.seat + 1) % g.order.length;
      g.tile = null;
      nextTurn(ctx, g, player, scores, { used: use?.kind, earned });
    },

    /** Where a tile could go with a mason or saboteur: worked out when asked, as there can be a great many. */
    townsPowerAsk(ctx, from, msg) {
      const g = ctx.state.towns;
      const player = from.player?.id;
      if (!g || ctx.state.phase !== "townsTurn" || msg.turn !== g.turn || player !== current(g)) return ctx.error(from.conn, "wrongPhase", "It isn't your turn");
      if ((g.powers?.[player]?.[msg.power] ?? 0) < 1) return ctx.error(from.conn, "badMessage", "You don't have that power");
      const held = g.hands ? (g.hands[player] ?? []) : null;
      if (held ? !held.includes(msg.kind) : g.tile !== msg.kind) return ctx.error(from.conn, "badMessage", "That isn't your tile");
      const map = mapOf(g);
      const options = looseOptions(map, msg.kind, handOf(map, player, followersOf(g)), msg.power);
      ctx.send(from.conn, { type: "townsPowerOptions", turn: g.turn, kind: msg.kind, power: msg.power, options });
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "towns") return;
      const st = { ...DEFAULT_SETTINGS, ...ctx.state.settings };
      const order = shuffle(playingPlayers(ctx.state).map((p) => p.id), ctx.rng);
      const one = [...TOWNS_BASE, ...(st.townsGates ? TOWNS_GATES : [])].flatMap((k) => Array.from({ length: townsTile(k).count }, () => k));
      const scale = (TOWNS.scales as readonly number[]).includes(st.townsScale) ? st.townsScale : 1;
      const base = Array.from({ length: scale }, () => one).flat();
      let first: TownsKind;
      let stack: TownsKind[];
      if (st.townsRiver) {
        // The spring starts the map, the river is drawn next (the lake last), then the base tiles.
        const river = TOWNS_RIVER.filter((k) => k !== TOWNS.spring && k !== TOWNS.lake).flatMap((k) => Array.from({ length: townsTile(k).count }, () => k));
        first = TOWNS.spring;
        stack = [...shuffle(river, ctx.rng), TOWNS.lake, ...shuffle(base, ctx.rng)];
      } else {
        first = TOWNS.start;
        base.splice(base.indexOf(TOWNS.start), 1);
        stack = shuffle(base, ctx.rng);
      }
      const g: TownsState = {
        order,
        seat: 0,
        turn: 0,
        stack,
        tile: null,
        followers: townsFollowers(scale),
        handMode: st.townsHand,
        hands: null,
        powers: st.townsPowers ? Object.fromEntries(order.map((p) => [p, startPowers()])) : null,
        effects: st.townsPowers ? emptyTownsEffects() : undefined,
        tiles: [{ x: 0, y: 0, kind: first, rot: 0 }],
        pieces: [],
        bend: null,
        scores: Object.fromEntries(order.map((p) => [p, 0])),
        tally: Object.fromEntries(order.map((p) => [p, emptyTally()])),
        last: null,
        events: 0,
        end: null,
      };
      ctx.state.towns = g;
      setPhase(ctx, "townsTurn", null);
      nextTurn(ctx, g, null, []);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-game watches it.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.towns;
      if (!g || s.phase !== "townsTurn") return;
      const at = g.order.indexOf(e.player);
      if (at < 0) return;
      // A player who leaves takes their pieces with them; the turn passes on if it was theirs.
      g.order.splice(at, 1);
      g.pieces = g.pieces.filter((p) => p.player !== e.player);
      // Their tiles go back under the pile.
      if (g.hands) {
        g.stack.push(...(g.hands[e.player] ?? []));
        delete g.hands[e.player];
      }
      if (at < g.seat) g.seat--;
      if (g.order.length < TOWNS.minPlayers) return finish(ctx, g);
      g.seat %= g.order.length;
      // Playing from hands, the next player's hand is checked for tiles that fit nowhere.
      if (g.hands && at === g.seat) return nextTurn(ctx, g, null, []);
      sendState(ctx);
    },

    backToLobby(ctx) {
      ctx.state.towns = null;
    },
  },
};

const emptyTally = (): Record<TownsFeature, number> => ({ road: 0, city: 0, monastery: 0, garden: 0, field: 0 });

const current = (g: TownsState): PlayerId => g.order[g.seat]!;

/** Whether the player whose turn it is has a tile to lay: the one drawn, or a hand. */
const ready = (g: TownsState): boolean => g.tile !== null || (g.hands != null && (g.hands[current(g)]?.length ?? 0) > 0);
/** Followers each player has (rooms saved before the setting had the base game's). */
const followersOf = (g: TownsState): number => g.followers ?? TOWNS.followers;

const mapOf = (g: TownsState): TownsMap => ({ tiles: g.tiles, pieces: g.pieces, bend: g.bend, ...(g.effects ? { effects: g.effects } : {}) });

/** The power pieces a player starts with. */
function startPowers(): Record<TownsPower, number> {
  const out = { mason: 0, bridge: 0, saboteur: 0, watchtower: 0 };
  for (const p of TOWNS.startPowers) out[p]++;
  return out;
}

/**
 * Adds what scored to the scores (everyone tied for the most pieces scores in full), and remembers who built what was
 * finished. With power pieces, everyone who scores a finished city with a pennant earns a random power.
 */
function award(g: TownsState, scored: readonly Scored[], ctx?: Ctx, earned?: NonNullable<TownsEvent["earned"]>): TownsScore[] {
  const scores = scored.map(({ nodes, ...sc }) => {
    if (sc.done && nodes && sc.players.length > 0) (g.built ??= []).push({ players: sc.players, nodes: nodes.map((n) => townsNode(n.tile, n.seg)) });
    return sc;
  });
  for (const sc of scores)
    for (const p of sc.players) {
      g.scores[p] = (g.scores[p] ?? 0) + sc.points;
      (g.tally[p] ??= emptyTally())[sc.feature] += sc.points;
      const pennants = sc.feature === "city" && sc.done ? (sc.points - sc.tiles * TOWNS.points.city) / TOWNS.points.pennant : 0;
      if (pennants > 0 && ctx && g.powers?.[p]) {
        const power = TOWNS.powers[Math.floor(ctx.rng.next() * TOWNS.powers.length)]!;
        g.powers[p][power]++;
        earned?.push({ player: p, power });
      }
    }
  return scores;
}

/**
 * Gets the next turn ready. Drawing one at a time: draws the player's tile, putting away any that fit nowhere.
 * With hands: deals them once the river is laid, and swaps tiles in the player's hand that fit nowhere (with
 * the pile empty they are just put away), passing over a player with no tiles left. With no tile to lay anywhere,
 * the game ends.
 */
function nextTurn(ctx: Ctx, g: TownsState, by: PlayerId | null, scores: TownsScore[], powers: Pick<TownsEvent, "used" | "earned"> = {}): void {
  const discarded: TownsKind[] = [];
  const map = mapOf(g);
  const grid = new Grid(map.tiles);
  const fits = (kind: TownsKind): boolean => fitsAnywhere(map, kind, grid);
  g.tile = null;
  if (g.handMode && !g.hands && !(g.stack.length > 0 && townsTile(g.stack[0]!).river)) {
    g.hands = {};
    for (const p of g.order) g.hands[p] = g.stack.splice(0, TOWNS.handSize);
  }
  if (!g.hands) {
    while (g.stack.length > 0) {
      const kind = g.stack.shift()!;
      if (fits(kind)) {
        g.tile = kind;
        break;
      }
      discarded.push(kind);
    }
  } else {
    for (let i = 0; i < g.order.length; i++) {
      const held = (g.hands[current(g)] ??= []);
      for (let k = 0; k < held.length; ) {
        if (fits(held[k]!)) k++;
        else {
          discarded.push(held[k]!);
          if (g.stack.length > 0) held[k] = g.stack.shift()!;
          else held.splice(k, 1);
        }
      }
      if (held.length > 0) break;
      g.seat = (g.seat + 1) % g.order.length;
    }
  }
  const used = powers.used;
  const earned = powers.earned?.length ? powers.earned : undefined;
  if (scores.length > 0 || discarded.length > 0 || used || earned)
    g.last = { id: ++g.events, player: by ?? current(g), scores, discarded, ...(used ? { used } : {}), ...(earned ? { earned } : {}) };
  if (!ready(g)) return finish(ctx, g);
  sendState(ctx);
}

/** The tiles have run out (or the players have): what is left scores, and the game is over. */
function finish(ctx: Ctx, g: TownsState): void {
  g.tile = null;
  if (g.hands) g.hands = Object.fromEntries(g.order.map((p) => [p, []]));
  g.end = endScores(mapOf(g));
  award(g, g.end);
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: TownsState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

/** The turn as one player (or a big screen, or someone watching: `viewer` null or not playing) sees it: only their own hand. */
function stateMessage(g: TownsState, viewer: PlayerId | null, options: Map<TownsKind, TownsOption[]> = new Map(), index: MapIndex = new MapIndex(mapOf(g))): ServerMessageBody {
  const map = index.map;
  const who = current(g);
  const hand = handOf(map, who, followersOf(g));
  const optionsFor = (kind: TownsKind): TownsOption[] => {
    let o = options.get(kind);
    if (!o) options.set(kind, (o = townsOptions(map, kind, hand, index)));
    return o;
  };
  const held = g.hands && viewer ? g.hands[viewer] : undefined;
  return {
    type: "townsState",
    turn: g.turn,
    order: g.order,
    current: who,
    tile: g.tile,
    options: g.tile ? optionsFor(g.tile) : [],
    hand: held ? held.map((kind) => ({ kind, options: viewer === who ? optionsFor(kind) : [] })) : null,
    recall: !hand.abbot,
    left: g.stack.length,
    board: g.tiles,
    pieces: g.pieces,
    seats: g.order.map((p) => ({
      player: p,
      points: g.scores[p] ?? 0,
      ...handOf(map, p, followersOf(g)),
      ...(g.hands ? { held: g.hands[p]?.length ?? 0 } : {}),
      ...(g.powers?.[p] ? { powers: g.powers[p] } : {}),
    })),
    last: g.last,
    claims: claimsOf(g, index),
    latest: Object.fromEntries(Object.entries(g.latest ?? {}).filter(([p]) => g.order.includes(p))),
    ...(g.effects ? { effects: g.effects } : {}),
    // Where the player whose turn it is could put a bridge or a watchtower, if they have one.
    ...(viewer === who && (g.powers?.[who]?.bridge ?? 0) > 0 ? { bridgeSpots: bridgeSpots(map, index) } : {}),
    ...(viewer === who && (g.powers?.[who]?.watchtower ?? 0) > 0 ? { towerSpots: towerSpots(map, who, index) } : {}),
  };
}

/** Who holds what on the map, and who built what was finished, for shading it. */
function claimsOf(g: TownsState, index: MapIndex): TownsClaim[] {
  const held: TownsClaim[] = holdings(index).map((h) => ({ players: h.players, nodes: h.nodes.map((n) => townsNode(n.tile, n.seg)) }));
  return [...held, ...(g.built ?? []).map((b) => ({ ...b, built: true }))];
}

const resultsMessage = (g: TownsState): ServerMessageBody => ({
  type: "townsResults",
  // Players who left go on the end, so everyone keeps their colour.
  order: [...g.order, ...Object.keys(g.scores).filter((p) => !g.order.includes(p))],
  board: g.tiles,
  pieces: g.pieces,
  end: g.end ?? [],
  tally: Object.entries(g.tally).map(([player, t]) => ({ player, ...t })),
  scores: scoreLines(g),
  last: g.last,
  claims: claimsOf(g, new MapIndex(mapOf(g))),
  ...(g.effects ? { effects: g.effects } : {}),
});

/** Sends everyone the turn, each player with their own hand (the places tiles fit are worked out once). */
function sendState(ctx: Ctx): void {
  const g = ctx.state.towns!;
  const options = new Map<TownsKind, TownsOption[]>();
  const index = new MapIndex(mapOf(g));
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, stateMessage(g, player, options, index));
}

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string): void {
  const s = ctx.state;
  const g = s.towns;
  if (!g) return;
  if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (s.phase === "townsTurn" && ready(g)) ctx.send(conn, stateMessage(g, s.conns[conn] ?? null));
}
