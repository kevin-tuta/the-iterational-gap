import { DEFAULT_SETTINGS, TOWNS, TOWNS_BASE, TOWNS_RIVER, townsTile, type PlayerId, type ScoreLine, type ServerMessageBody, type TownsFeature, type TownsKind, type TownsScore } from "@dtg/protocol";
import { endScores, handOf, layTile, townsOptions, type TownsMap } from "../../lib/towns/rules.js";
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
 */
export const towns: Feature = {
  name: "towns",
  messages: {
    townsPlace(ctx, from, msg) {
      const s = ctx.state;
      const g = s.towns;
      if (!g || s.phase !== "townsTurn" || !g.tile || msg.turn !== g.turn) return ctx.error(from.conn, "wrongPhase", "It isn't time to lay a tile");
      const player = from.player?.id;
      if (player !== current(g)) return ctx.error(from.conn, "notAllowed", "It isn't your turn");
      const map = mapOf(g);
      const hand = handOf(map, player);
      const option = townsOptions(map, g.tile, hand).find((o) => o.x === msg.x && o.y === msg.y && o.rot === msg.rot);
      if (!option) return ctx.error(from.conn, "badMessage", "The tile doesn't fit there");
      const m = msg.move;
      if (m.kind === "follower" && !option.follower.includes(m.seg)) return ctx.error(from.conn, "badMessage", "A follower can't go there");
      if (m.kind === "abbot" && !option.abbot.includes(m.seg)) return ctx.error(from.conn, "badMessage", "The abbot can't go there");
      if (m.kind === "recall" && hand.abbot) return ctx.error(from.conn, "badMessage", "Your abbot isn't on the map");
      const scores = layTile(map, player, { x: msg.x, y: msg.y, kind: g.tile, rot: msg.rot }, m);
      g.tiles = map.tiles;
      g.pieces = map.pieces;
      g.bend = map.bend;
      award(g, scores);
      g.turn++;
      g.seat = (g.seat + 1) % g.order.length;
      g.tile = null;
      nextTurn(ctx, g, player, scores);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "towns") return;
      const st = { ...DEFAULT_SETTINGS, ...ctx.state.settings };
      const order = shuffle(playingPlayers(ctx.state).map((p) => p.id), ctx.rng);
      const base = TOWNS_BASE.flatMap((k) => Array.from({ length: townsTile(k).count }, () => k));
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
      if (at < g.seat) g.seat--;
      if (g.order.length < TOWNS.minPlayers) return finish(ctx, g);
      g.seat %= g.order.length;
      sendState(ctx);
    },

    backToLobby(ctx) {
      ctx.state.towns = null;
    },
  },
};

const emptyTally = (): Record<TownsFeature, number> => ({ road: 0, city: 0, monastery: 0, garden: 0, field: 0 });

const current = (g: TownsState): PlayerId => g.order[g.seat]!;

const mapOf = (g: TownsState): TownsMap => ({ tiles: g.tiles, pieces: g.pieces, bend: g.bend });

/** Adds what scored to the scores (everyone tied for the most pieces scores in full). */
function award(g: TownsState, scores: readonly TownsScore[]): void {
  for (const sc of scores)
    for (const p of sc.players) {
      g.scores[p] = (g.scores[p] ?? 0) + sc.points;
      (g.tally[p] ??= emptyTally())[sc.feature] += sc.points;
    }
}

/** Draws the next player's tile, putting away any that fit nowhere; with none left the game ends. */
function nextTurn(ctx: Ctx, g: TownsState, by: PlayerId | null, scores: TownsScore[]): void {
  const discarded: TownsKind[] = [];
  const map = mapOf(g);
  while (g.stack.length > 0) {
    const kind = g.stack.shift()!;
    if (townsOptions(map, kind).length > 0) {
      g.tile = kind;
      break;
    }
    discarded.push(kind);
  }
  if (scores.length > 0 || discarded.length > 0) g.last = { id: ++g.events, player: by ?? current(g), scores, discarded };
  if (!g.tile) return finish(ctx, g);
  sendState(ctx);
}

/** The tiles have run out (or the players have): what is left scores, and the game is over. */
function finish(ctx: Ctx, g: TownsState): void {
  g.tile = null;
  g.end = endScores(mapOf(g));
  award(g, g.end);
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: TownsState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

function stateMessage(g: TownsState): ServerMessageBody {
  const map = mapOf(g);
  const who = current(g);
  const hand = handOf(map, who);
  return {
    type: "townsState",
    turn: g.turn,
    order: g.order,
    current: who,
    tile: g.tile!,
    options: townsOptions(map, g.tile!, hand),
    recall: !hand.abbot,
    left: g.stack.length,
    board: g.tiles,
    pieces: g.pieces,
    seats: g.order.map((p) => ({ player: p, points: g.scores[p] ?? 0, ...handOf(map, p) })),
    last: g.last,
  };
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
});

const sendState = (ctx: Ctx): void => ctx.broadcast(stateMessage(ctx.state.towns!));

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string): void {
  const s = ctx.state;
  const g = s.towns;
  if (!g) return;
  if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (s.phase === "townsTurn" && g.tile) ctx.send(conn, stateMessage(g));
}
