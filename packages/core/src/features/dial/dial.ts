import { DEFAULT_SETTINGS, DIAL, dialPoints, type PlayerId, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { SCALES } from "../../lib/dial/scales.js";
import { prepareText } from "../../lib/text/sanitize.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { shuffle } from "../../shared/rng.js";
import type { DialState } from "../../shared/types.js";
import { canHost, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * On the Dial. Each round deals a scale between two opposites, and one player, the reader (everyone takes a
 * turn), is shown where a hidden target sits on it. The reader gives a clue: something that, to them, sits
 * about there. Then everyone else turns their own dial to where they think the clue puts it. A dial scores
 * 4, 3 or 2 by how close it is; the reader scores the room's average, so a clear clue pays them too. If the
 * reader gives no clue in time, the round scores nothing.
 */
export const dial: Feature = {
  name: "dial",
  messages: {
    dialClue(ctx, from, msg) {
      const s = ctx.state;
      const g = s.dial;
      if (!g || s.phase !== "dialClue" || msg.round !== g.round) return ctx.error(from.conn, "wrongPhase", "The clue isn't being given now");
      if (from.player?.id !== g.reader) return ctx.error(from.conn, "notAllowed", "Only the reader gives the clue");
      const text = prepareText(msg.text, DIAL.clueMax, s.settings.familyMode);
      if (text === "") return ctx.error(from.conn, "badMessage", "Write a clue");
      g.clue = text;
      if (g.players.length === 0) return settle(ctx, g);
      setPhase(ctx, "dialGuess", g.seconds);
      sendRound(ctx);
    },

    dialGuess(ctx, from, msg) {
      const s = ctx.state;
      const g = s.dial;
      if (!g || s.phase !== "dialGuess" || msg.round !== g.round) return ctx.error(from.conn, "wrongPhase", "The dial can't be turned now");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", id === g.reader ? "You gave the clue" : "You're watching this round");
      if (id in g.dials) return ctx.error(from.conn, "notAllowed", "Your dial is already set");
      g.dials[id] = msg.dial;
      if (g.players.every((p) => p in g.dials)) settle(ctx, g);
      else sendRound(ctx);
    },

    dialNext(ctx, from) {
      const s = ctx.state;
      const g = s.dial;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || s.phase !== "dialReveal") return ctx.error(from.conn, "wrongPhase", "The round is not over yet");
      if (g.round + 1 >= g.scales.length) finish(ctx, g);
      else startRound(ctx, g, g.round + 1);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "dial") return;
      const st = { ...DEFAULT_SETTINGS, ...ctx.state.settings };
      const pool = st.dialDeck === "all" ? [...SCALES.classic, ...SCALES.silly] : SCALES[st.dialDeck];
      const g: DialState = {
        round: 0,
        seconds: st.dialSeconds,
        scales: shuffle(pool, ctx.rng).slice(0, st.dialRounds),
        order: shuffle(playingPlayers(ctx.state).map((p) => p.id), ctx.rng),
        turn: 0,
        reader: "",
        target: 0,
        clue: null,
        players: [],
        dials: {},
        result: null,
        scores: {},
      };
      ctx.state.dial = g;
      startRound(ctx, g, 0);
    },

    deadline(ctx) {
      const g = ctx.state.dial;
      if (g && (ctx.state.phase === "dialClue" || ctx.state.phase === "dialGuess")) settle(ctx, g);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-round watches it and plays from the next one.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.dial;
      if (!g) return;
      g.order = g.order.filter((p) => p !== e.player);
      if (s.phase !== "dialClue" && s.phase !== "dialGuess") return;
      // Without its reader the round is over: with a clue, the dials already set still score.
      if (e.player === g.reader) return settle(ctx, g);
      if (!g.players.includes(e.player)) return;
      g.players = g.players.filter((p) => p !== e.player);
      delete g.dials[e.player];
      if (s.phase === "dialGuess" && g.players.every((p) => p in g.dials)) settle(ctx, g);
      else sendRound(ctx);
    },

    backToLobby(ctx) {
      ctx.state.dial = null;
    },
  },
};

function startRound(ctx: Ctx, g: DialState, round: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  const playing = playingPlayers(s).map((p) => p.id);
  for (const p of playing) if (!g.order.includes(p)) g.order.push(p);
  g.order = g.order.filter((p) => playing.includes(p));
  if (g.order.length < DIAL.minPlayers || round >= g.scales.length) return finish(ctx, g);
  g.turn %= g.order.length;
  g.reader = g.order[g.turn]!;
  g.turn++;
  g.players = playing.filter((p) => p !== g.reader);
  for (const p of playing) g.scores[p] ??= 0;
  g.round = round;
  g.target = DIAL.edge + ctx.rng.int(DIAL.max - 2 * DIAL.edge + 1);
  g.clue = null;
  g.dials = {};
  g.result = null;
  setPhase(ctx, "dialClue", DIAL.clueSeconds);
  sendRound(ctx);
}

/** Scores the round (nothing without a clue) and shows the target. */
function settle(ctx: Ctx, g: DialState): void {
  const points: Record<PlayerId, number> = {};
  if (g.clue !== null) for (const [p, d] of Object.entries(g.dials)) points[p] = dialPoints(Math.abs(d - g.target));
  const earned = Object.values(points);
  const readerPoints = earned.length === 0 ? 0 : Math.round(earned.reduce((a, b) => a + b, 0) / earned.length);
  for (const [p, n] of Object.entries(points)) g.scores[p] = (g.scores[p] ?? 0) + n;
  if (g.reader in g.scores) g.scores[g.reader] = g.scores[g.reader]! + readerPoints;
  g.result = { points, readerPoints };
  setPhase(ctx, "dialReveal", null);
  ctx.broadcast(revealMessage(g));
}

function finish(ctx: Ctx, g: DialState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: DialState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

function roundMessage(g: DialState, player: PlayerId | null): ServerMessageBody {
  const [left, right] = g.scales[g.round]!;
  return {
    type: "dialRound",
    round: g.round,
    totalRounds: g.scales.length,
    left,
    right,
    reader: g.reader,
    clue: g.clue,
    target: player === g.reader ? g.target : null,
    players: g.players,
    done: g.players.filter((p) => p in g.dials),
    mine: player === null ? null : (g.dials[player] ?? null),
  };
}

function revealMessage(g: DialState): ServerMessageBody {
  const [left, right] = g.scales[g.round]!;
  const r = g.result!;
  return {
    type: "dialReveal",
    round: g.round,
    totalRounds: g.scales.length,
    left,
    right,
    reader: g.reader,
    clue: g.clue,
    target: g.target,
    guesses: Object.entries(g.dials)
      .map(([player, d]) => ({ player, dial: d, off: Math.abs(d - g.target), points: r.points[player] ?? 0 }))
      .sort((a, b) => a.off - b.off),
    readerPoints: r.readerPoints,
    scores: scoreLines(g),
    last: g.round + 1 >= g.scales.length,
  };
}

const resultsMessage = (g: DialState): ServerMessageBody => ({ type: "dialResults", scores: scoreLines(g) });

const sendRound = (ctx: Ctx): void => {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, roundMessage(ctx.state.dial!, player));
};

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.dial;
  if (!g) return;
  if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (s.phase === "dialClue" || s.phase === "dialGuess") ctx.send(conn, roundMessage(g, player));
  else if (s.phase === "dialReveal" && g.result) ctx.send(conn, revealMessage(g));
}
