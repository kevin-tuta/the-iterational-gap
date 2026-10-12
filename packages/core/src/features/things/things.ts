import { DEFAULT_SETTINGS, THINGS, type PlayerId, type ScoreLine, type ServerMessageBody, type ThingsEvent } from "@dtg/protocol";
import { THINGS_PROMPTS } from "../../lib/things/prompts.js";
import { prepareText } from "../../lib/text/sanitize.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { pick, shuffle } from "../../shared/rng.js";
import type { RoomState, ThingsRound, ThingsState } from "../../shared/types.js";
import { canHost, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Who Wrote That?. Each round the room shows a prompt and everyone answers it without signing. The
 * answers go up, shuffled, and the writers take turns matching one to its writer. A right guess scores,
 * puts that writer out of the round, and the guesser goes again; a wrong one passes the turn. The round
 * ends when one writer is left unmatched, and they score the most.
 *
 * The room plays the part the tabletop game gives to a reader, so nobody sits a round out to read.
 */
export const things: Feature = {
  name: "things",
  messages: {
    thingsAnswer(ctx, from, msg) {
      const s = ctx.state;
      const r = s.things?.current;
      if (!r || s.phase !== "thingsWrite") return ctx.error(from.conn, "wrongPhase", "Answers aren't being written now");
      const id = from.player?.id;
      if (!id || !r.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this round");
      const text = prepareText(msg.text, THINGS.answerMax, s.settings.familyMode);
      if (text === "") return ctx.error(from.conn, "badMessage", "Write an answer");
      r.written[id] = text;
      if (r.players.every((p) => p in r.written)) closeWriting(ctx);
      else sendRound(ctx);
    },

    thingsGuess(ctx, from, msg) {
      const s = ctx.state;
      const g = s.things;
      const r = g?.current;
      if (!g || !r || s.phase !== "thingsGuess") return ctx.error(from.conn, "wrongPhase", "Nobody is guessing now");
      const id = from.player?.id;
      if (!id || r.turn !== id) return ctx.error(from.conn, "notAllowed", "It isn't your turn");
      const answer = r.answers?.find((a) => a.id === msg.answer);
      if (!answer || answer.by !== null || answer.gone || answer.author === id) return ctx.error(from.conn, "notAllowed", "Pick an answer that isn't yours and hasn't been matched");
      if (msg.player === id || !unmatched(r).includes(msg.player)) return ctx.error(from.conn, "notAllowed", "Pick a player who hasn't been matched");
      if (answer.author !== msg.player) {
        note(r, { kind: "wrong", by: id, answer: answer.id, player: msg.player });
        return passTurn(ctx, r);
      }
      answer.by = id;
      award(g, r, id, THINGS.points.match);
      note(r, { kind: "right", by: id, answer: answer.id, player: msg.player });
      // Right: that writer is out and the guesser goes again, unless they are now the only one left.
      if (!endIfDecided(ctx, g, r)) {
        setDeadline(ctx);
        sendBoard(ctx);
      }
    },

    thingsNext(ctx, from) {
      const s = ctx.state;
      const g = s.things;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || s.phase !== "thingsReveal") return ctx.error(from.conn, "wrongPhase", "The round is not over yet");
      if (g.round + 1 < g.rounds) startRound(ctx, g, g.round + 1);
      else finish(ctx, g);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "things") return;
      const s = ctx.state;
      const rounds = Math.min(s.settings.thingsRounds ?? DEFAULT_SETTINGS.thingsRounds, THINGS_PROMPTS.length);
      const g: ThingsState = { rounds, round: 0, deck: shuffle(THINGS_PROMPTS.map((_, i) => i), ctx.rng), scores: {}, current: null };
      s.things = g;
      startRound(ctx, g, 0);
    },

    deadline(ctx) {
      const s = ctx.state;
      const r = s.things?.current;
      if (!r) return;
      if (s.phase === "thingsWrite") return closeWriting(ctx);
      if (s.phase !== "thingsGuess" || !r.turn) return;
      note(r, { kind: "timeout", by: r.turn, answer: null, player: null });
      passTurn(ctx, r);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-round watches it and plays from the next prompt.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.things;
      const r = g?.current;
      if (!g || !r || !r.players.includes(e.player)) return;
      if (s.phase === "thingsWrite") {
        // What they wrote goes with them.
        r.players = r.players.filter((p) => p !== e.player);
        delete r.written[e.player];
        if (r.players.length < 2) return finish(ctx, g);
        if (r.players.every((p) => p in r.written)) return closeWriting(ctx);
        return sendRound(ctx);
      }
      if (s.phase !== "thingsGuess") return;
      // Their answer is shown as theirs, and nobody scores it.
      const answer = r.answers?.find((a) => a.author === e.player && a.by === null);
      if (answer) answer.gone = true;
      note(r, { kind: "left", by: e.player, answer: answer?.id ?? null, player: null });
      if (endIfDecided(ctx, g, r)) return;
      if (r.turn === e.player) return passTurn(ctx, r);
      sendBoard(ctx);
    },

    backToLobby(ctx) {
      ctx.state.things = null;
    },
  },
};

/** Writers who have not been matched (and are still here). */
const unmatched = (r: ThingsRound): PlayerId[] => r.players.filter((p) => r.answers?.some((a) => a.author === p && a.by === null && !a.gone));

function note(r: ThingsRound, e: Omit<ThingsEvent, "id">): void {
  r.last = { id: ++r.seq, ...e };
}

function award(g: ThingsState, r: ThingsRound, player: PlayerId, points: number): void {
  r.points[player] = (r.points[player] ?? 0) + points;
  g.scores[player] = (g.scores[player] ?? 0) + points;
}

/** Sets the clock for a guess. Nothing is handed in when it runs out, so the room closes it right on time. */
function setDeadline(ctx: Ctx): void {
  ctx.state.deadline = ctx.now + THINGS.turnSeconds * 1000;
  ctx.state.closeAt = ctx.state.deadline;
}

function startRound(ctx: Ctx, g: ThingsState, round: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  const players = playingPlayers(s).map((p) => p.id);
  const next = g.deck.pop();
  const prompt = next === undefined ? undefined : THINGS_PROMPTS[next];
  if (!prompt || players.length < 2) return finish(ctx, g);
  for (const p of players) g.scores[p] ??= 0;
  g.round = round;
  g.current = { prompt, players, written: {}, answers: null, turn: null, last: null, seq: 0, survivor: null, points: {} };
  setPhase(ctx, "thingsWrite", THINGS.writeSeconds);
  sendRound(ctx);
}

/** Writing is over: the answers go up, shuffled, and one of their writers starts the guessing. */
function closeWriting(ctx: Ctx): void {
  const g = ctx.state.things!;
  const r = g.current!;
  // Only those who wrote take part in the guessing: there is nothing of anyone else's to match.
  r.players = r.players.filter((p) => p in r.written);
  r.answers = shuffle(r.players, ctx.rng).map((author, id) => ({ id, text: r.written[author]!, author, by: null }));
  // With too few answers there is nothing to work out: the round is laid open with no points.
  if (r.players.length < THINGS.minAnswers) return endRound(ctx, g, r);
  r.turn = pick(r.players, ctx.rng);
  setPhase(ctx, "thingsGuess", THINGS.turnSeconds);
  ctx.state.closeAt = ctx.state.deadline;
  sendBoard(ctx);
}

/** The turn goes to the next writer in order who hasn't been matched. */
function passTurn(ctx: Ctx, r: ThingsRound): void {
  const left = unmatched(r);
  const from = r.turn ? r.players.indexOf(r.turn) : -1;
  r.turn = null;
  for (let i = 1; i <= r.players.length; i++) {
    const p = r.players[(from + i) % r.players.length]!;
    if (left.includes(p)) {
      r.turn = p;
      break;
    }
  }
  setDeadline(ctx);
  sendBoard(ctx);
}

/** Ends the round once at most one writer is left unmatched; that writer scores for it. Returns whether it ended. */
function endIfDecided(ctx: Ctx, g: ThingsState, r: ThingsRound): boolean {
  const left = unmatched(r);
  if (left.length > 1) return false;
  if (left.length === 1) {
    r.survivor = left[0]!;
    award(g, r, r.survivor, THINGS.points.last);
  }
  endRound(ctx, g, r);
  return true;
}

function endRound(ctx: Ctx, g: ThingsState, r: ThingsRound): void {
  r.turn = null;
  setPhase(ctx, "thingsReveal", null);
  ctx.broadcast(revealMessage(g, r));
}

function finish(ctx: Ctx, g: ThingsState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: ThingsState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

function roundMessage(g: ThingsState, r: ThingsRound, player: PlayerId | null): ServerMessageBody {
  return { type: "thingsRound", round: g.round, totalRounds: g.rounds, prompt: r.prompt, players: r.players, done: r.players.filter((p) => p in r.written), mine: player === null ? null : (r.written[player] ?? null) };
}

function boardMessage(s: RoomState, g: ThingsState, r: ThingsRound, player: PlayerId | null): ServerMessageBody {
  const answers = r.answers ?? [];
  const left = unmatched(r);
  return {
    type: "thingsBoard",
    round: g.round,
    totalRounds: g.rounds,
    prompt: r.prompt,
    // A writer shows only once matched (or gone).
    answers: answers.map((a) => ({ id: a.id, text: a.text, author: a.by !== null || a.gone ? a.author : null })),
    players: r.players,
    out: r.players.filter((p) => !left.includes(p)),
    turn: r.turn,
    deadline: s.deadline,
    own: player === null ? null : (answers.find((a) => a.author === player)?.id ?? null),
    last: r.last,
    scores: scoreLines(g),
  };
}

function revealMessage(g: ThingsState, r: ThingsRound): ServerMessageBody {
  return {
    type: "thingsReveal",
    round: g.round,
    totalRounds: g.rounds,
    prompt: r.prompt,
    answers: (r.answers ?? []).map((a) => ({ id: a.id, text: a.text, author: a.author, by: a.by })),
    survivor: r.survivor,
    points: Object.entries(r.points).map(([player, points]) => ({ player, points })),
    scores: scoreLines(g),
    last: g.round + 1 >= g.rounds,
  };
}

const resultsMessage = (g: ThingsState): ServerMessageBody => ({ type: "thingsResults", scores: scoreLines(g) });

function each(ctx: Ctx, make: (player: PlayerId | null) => ServerMessageBody): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, make(player));
}
const sendRound = (ctx: Ctx): void => each(ctx, (p) => roundMessage(ctx.state.things!, ctx.state.things!.current!, p));
const sendBoard = (ctx: Ctx): void => each(ctx, (p) => boardMessage(ctx.state, ctx.state.things!, ctx.state.things!.current!, p));

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.things;
  if (!g) return;
  const r = g.current;
  if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (r && s.phase === "thingsWrite") ctx.send(conn, roundMessage(g, r, player));
  else if (r && s.phase === "thingsGuess") ctx.send(conn, boardMessage(s, g, r, player));
  else if (r && s.phase === "thingsReveal") ctx.send(conn, revealMessage(g, r));
}
