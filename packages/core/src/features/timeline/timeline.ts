import { DEFAULT_SETTINGS, TIMELINE, slotsOff, timelineSlots, type PlayerId, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { dealMoments } from "../../lib/timeline/deal.js";
import type { Ctx, Feature, Sender } from "../../shared/context.js";
import type { TimelineState } from "../../shared/types.js";
import { canHost, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Then & Now. The timeline starts with one card, dated. Each round the room shows another moment in history
 * without its date and everyone, at once, works out when it happened. Placing: say where it goes among the
 * cards so far; the right spot scores, and once the timeline is long, one spot off scores a little. Years:
 * guess the year; the closest guess scores most, the next closest a little, the exact year more on top.
 * With bets on (years only), the guesses are then laid out lowest first and everyone backs the one they
 * think is closest, their own included; backing a closest guess scores. Either way the card then joins the
 * timeline, date and all, and the next round works with a longer one.
 */
export const timeline: Feature = {
  name: "timeline",
  messages: {
    timelinePlace(ctx, from, msg) {
      const g = guessing(ctx, from, msg.round, "slot");
      if (!g) return;
      if (msg.slot > g.line.length) return ctx.error(from.conn, "badMessage", "There is no such spot on the timeline");
      g.slots[from.player!.id] = msg.slot;
      afterGuess(ctx, g);
    },

    timelineYear(ctx, from, msg) {
      const g = guessing(ctx, from, msg.round, "year");
      if (!g) return;
      g.years[from.player!.id] = msg.year;
      afterGuess(ctx, g);
    },

    timelineBet(ctx, from, msg) {
      const s = ctx.state;
      const g = s.timeline;
      if (!g || s.phase !== "timelineBet" || msg.round !== g.round) return ctx.error(from.conn, "wrongPhase", "There are no bets on");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this round");
      if (id in g.backs) return ctx.error(from.conn, "notAllowed", "Your bet is already in");
      if (!Object.values(g.years).includes(msg.year)) return ctx.error(from.conn, "notAllowed", "Nobody guessed that year");
      g.backs[id] = msg.year;
      if (g.players.every((p) => p in g.backs)) settle(ctx, g);
      else sendBets(ctx);
    },

    timelineNext(ctx, from) {
      const s = ctx.state;
      const g = s.timeline;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || s.phase !== "timelineReveal") return ctx.error(from.conn, "wrongPhase", "The round is not over yet");
      if (g.round + 1 >= g.cards.length) finish(ctx, g);
      else startRound(ctx, g, g.round + 1);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "timeline") return;
      const st = { ...DEFAULT_SETTINGS, ...ctx.state.settings };
      const { start, cards } = dealMoments(st.timelineLevel, st.timelineRounds, ctx.rng);
      const g: TimelineState = {
        round: 0,
        seconds: st.timelineSeconds,
        guess: st.timelineGuess,
        bets: st.timelineGuess === "year" && st.timelineBets,
        cards,
        line: [start],
        players: [],
        slots: {},
        years: {},
        backs: {},
        result: null,
        scores: {},
      };
      ctx.state.timeline = g;
      if (cards.length === 0) return finish(ctx, g);
      startRound(ctx, g, 0);
    },

    deadline(ctx) {
      const g = ctx.state.timeline;
      if (g && ctx.state.phase === "timelineGuess") closeGuessing(ctx, g);
      else if (g && ctx.state.phase === "timelineBet") settle(ctx, g);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-round watches it and plays from the next card.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.timeline;
      if (!g || !g.players.includes(e.player)) return;
      g.players = g.players.filter((p) => p !== e.player);
      // Their guess goes with them; a bet already made on it still stands.
      delete g.slots[e.player];
      delete g.backs[e.player];
      if (s.phase === "timelineGuess") delete g.years[e.player];
      if (s.phase !== "timelineGuess" && s.phase !== "timelineBet") return;
      if (g.players.length === 0) return finish(ctx, g);
      if (s.phase === "timelineGuess") {
        if (g.players.every((p) => guessed(g, p))) closeGuessing(ctx, g);
        else sendRound(ctx);
      } else if (g.players.every((p) => p in g.backs)) settle(ctx, g);
      else sendBets(ctx);
    },

    backToLobby(ctx) {
      ctx.state.timeline = null;
    },
  },
};

/** The game, for a guess only a player in this round can make, in this way; tells the sender why not otherwise. */
function guessing(ctx: Ctx, from: Sender, round: number, kind: TimelineState["guess"]): TimelineState | null {
  const g = ctx.state.timeline;
  if (!g || ctx.state.phase !== "timelineGuess" || round !== g.round) {
    ctx.error(from.conn, "wrongPhase", "That round is over");
    return null;
  }
  if (g.guess !== kind) {
    ctx.error(from.conn, "notAllowed", kind === "slot" ? "This game guesses years" : "This game places cards on the timeline");
    return null;
  }
  const id = from.player?.id;
  if (!id || !g.players.includes(id)) {
    ctx.error(from.conn, "notAllowed", "You're watching this round");
    return null;
  }
  if (guessed(g, id)) {
    ctx.error(from.conn, "notAllowed", "Your guess is already in");
    return null;
  }
  return g;
}

const guessed = (g: TimelineState, player: PlayerId): boolean => player in g.slots || player in g.years;

function afterGuess(ctx: Ctx, g: TimelineState): void {
  if (g.players.every((p) => guessed(g, p))) closeGuessing(ctx, g);
  else sendRound(ctx);
}

function startRound(ctx: Ctx, g: TimelineState, round: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  g.players = playingPlayers(s).map((p) => p.id);
  if (g.players.length === 0) return finish(ctx, g);
  for (const p of g.players) g.scores[p] ??= 0;
  g.round = round;
  g.slots = {};
  g.years = {};
  g.backs = {};
  g.result = null;
  setPhase(ctx, "timelineGuess", g.seconds);
  sendRound(ctx);
}

/** The guesses are in. With bets on, and more than one year to choose between, the betting comes next. */
function closeGuessing(ctx: Ctx, g: TimelineState): void {
  if (g.bets && new Set(Object.values(g.years)).size > 1) {
    setPhase(ctx, "timelineBet", TIMELINE.betSeconds);
    return sendBets(ctx);
  }
  settle(ctx, g);
}

/** Scores the round, puts the card on the timeline and shows the answer. */
function settle(ctx: Ctx, g: TimelineState): void {
  const card = g.cards[g.round]!;
  const right = timelineSlots(g.line, card.year);
  const points: Record<PlayerId, number> = {};
  const betPoints: Record<PlayerId, number> = {};
  if (g.guess === "slot") {
    const near = g.line.length >= TIMELINE.nearFrom;
    for (const [p, slot] of Object.entries(g.slots)) {
      const off = slotsOff(right, slot);
      points[p] = off === 0 ? TIMELINE.points.slot : off === 1 && near ? TIMELINE.points.nearSlot : 0;
    }
  } else {
    const errors = [...new Set(Object.values(g.years).map((y) => Math.abs(y - card.year)))].sort((a, b) => a - b);
    for (const [p, year] of Object.entries(g.years)) {
      const err = Math.abs(year - card.year);
      points[p] = (err === errors[0] ? TIMELINE.points.closest : err === errors[1] ? TIMELINE.points.second : 0) + (err === 0 ? TIMELINE.points.exact : 0);
    }
    for (const [p, year] of Object.entries(g.backs)) betPoints[p] = Math.abs(year - card.year) === errors[0] ? TIMELINE.points.bet : 0;
  }
  for (const p of new Set([...Object.keys(points), ...Object.keys(betPoints)])) g.scores[p] = (g.scores[p] ?? 0) + (points[p] ?? 0) + (betPoints[p] ?? 0);
  // A card of the same year as one already down goes after it.
  const at = right.at(-1)!;
  g.line.splice(at, 0, card);
  g.result = { right, at, points, betPoints };
  setPhase(ctx, "timelineReveal", null);
  ctx.broadcast(revealMessage(g));
}

function finish(ctx: Ctx, g: TimelineState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: TimelineState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

function roundMessage(g: TimelineState, player: PlayerId | null): ServerMessageBody {
  const mine = player !== null && guessed(g, player) ? { slot: g.slots[player] ?? null, year: g.years[player] ?? null } : null;
  return {
    type: "timelineRound",
    round: g.round,
    totalRounds: g.cards.length,
    title: g.cards[g.round]!.title,
    line: g.line,
    guess: g.guess,
    bets: g.bets,
    players: g.players,
    done: g.players.filter((p) => guessed(g, p)),
    mine,
  };
}

function betsMessage(g: TimelineState, player: PlayerId | null): ServerMessageBody {
  const years = [...new Set(Object.values(g.years))].sort((a, b) => a - b);
  return {
    type: "timelineBets",
    round: g.round,
    totalRounds: g.cards.length,
    title: g.cards[g.round]!.title,
    line: g.line,
    options: years.map((year) => ({ year, players: Object.keys(g.years).filter((p) => g.years[p] === year) })),
    players: g.players,
    done: g.players.filter((p) => p in g.backs),
    mine: player === null ? null : (g.backs[player] ?? null),
  };
}

function revealMessage(g: TimelineState): ServerMessageBody {
  const card = g.cards[g.round]!;
  const r = g.result!;
  const who = [...new Set([...Object.keys(g.slots), ...Object.keys(g.years), ...Object.keys(g.backs)])];
  return {
    type: "timelineReveal",
    round: g.round,
    totalRounds: g.cards.length,
    card,
    guess: g.guess,
    right: r.right,
    line: g.line,
    at: r.at,
    guesses: who
      .map((player) => {
        const slot = g.slots[player] ?? null;
        const year = g.years[player] ?? null;
        const off = slot !== null ? slotsOff(r.right, slot) : year !== null ? Math.abs(year - card.year) : 0;
        return { player, slot, year, off, points: r.points[player] ?? 0, bet: g.backs[player] ?? null, betPoints: r.betPoints[player] ?? 0 };
      })
      .sort((a, b) => b.points + b.betPoints - (a.points + a.betPoints) || a.off - b.off),
    scores: scoreLines(g),
    last: g.round + 1 >= g.cards.length,
  };
}

const resultsMessage = (g: TimelineState): ServerMessageBody => ({ type: "timelineResults", scores: scoreLines(g), line: g.line });

function each(ctx: Ctx, make: (player: PlayerId | null) => ServerMessageBody): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, make(player));
}
const sendRound = (ctx: Ctx): void => each(ctx, (p) => roundMessage(ctx.state.timeline!, p));
const sendBets = (ctx: Ctx): void => each(ctx, (p) => betsMessage(ctx.state.timeline!, p));

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.timeline;
  if (!g) return;
  if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (s.phase === "timelineGuess") ctx.send(conn, roundMessage(g, player));
  else if (s.phase === "timelineBet") ctx.send(conn, betsMessage(g, player));
  else if (s.phase === "timelineReveal" && g.result) ctx.send(conn, revealMessage(g));
}
