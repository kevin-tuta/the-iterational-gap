import { BLUFF, DEFAULT_SETTINGS, type PlayerId, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { BLUFF_WORDS } from "../../lib/bluff/words.js";
import { textsMatch } from "../../lib/text/match.js";
import { prepareText } from "../../lib/text/sanitize.js";
import type { Ctx, Feature, Sender } from "../../shared/context.js";
import { shuffle } from "../../shared/rng.js";
import type { BluffOption, BluffRound, BluffState, RoomState } from "../../shared/types.js";
import { canHost, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Fake Definitions. Each round the room shows an obscure word and everyone writes a made-up definition.
 * The real one is shuffled in among them and everyone picks the one they think is real. Picking the real
 * one scores; so does every player who picks yours. Someone who writes the real definition, near enough,
 * scores for knowing the word and sits the picking out.
 *
 * The room plays the part the tabletop game gives to a reader, so nobody sits a round out to read.
 */
export const bluff: Feature = {
  name: "bluff",
  messages: {
    bluffDefinition(ctx, from, msg) {
      const s = ctx.state;
      const r = roundIn(ctx, from, "bluffWrite");
      if (!r) return;
      const id = from.player!.id;
      const text = prepareText(msg.text, BLUFF.definitionMax, s.settings.familyMode);
      if (text === "") return ctx.error(from.conn, "badMessage", "Write a definition");
      r.written[id] = text;
      if (r.players.every((p) => p in r.written)) closeWriting(ctx);
      else sendRound(ctx);
    },

    bluffVote(ctx, from, msg) {
      const r = roundIn(ctx, from, "bluffVote");
      if (!r) return;
      const id = from.player!.id;
      const option = r.options?.find((o) => o.id === msg.option);
      if (r.knew.includes(id)) return ctx.error(from.conn, "notAllowed", "You wrote the real one, so you don't pick");
      if (!option || option.authors.includes(id)) return ctx.error(from.conn, "notAllowed", "Pick a definition that isn't yours");
      r.votes[id] = option.id;
      if (voters(r).every((p) => p in r.votes)) closeVoting(ctx);
      else sendOptions(ctx);
    },

    bluffNext(ctx, from) {
      const s = ctx.state;
      const g = s.bluff;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || s.phase !== "bluffReveal") return ctx.error(from.conn, "wrongPhase", "The round is not over yet");
      if (g.round + 1 < g.rounds) startRound(ctx, g, g.round + 1);
      else finish(ctx, g);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "bluff") return;
      const s = ctx.state;
      const rounds = Math.min(s.settings.bluffRounds ?? DEFAULT_SETTINGS.bluffRounds, BLUFF_WORDS.length);
      const g: BluffState = { rounds, round: 0, deck: shuffle(BLUFF_WORDS.map((_, i) => i), ctx.rng), scores: {}, current: null };
      s.bluff = g;
      startRound(ctx, g, 0);
    },

    deadline(ctx) {
      const s = ctx.state;
      if (!s.bluff?.current) return;
      if (s.phase === "bluffWrite") closeWriting(ctx);
      else if (s.phase === "bluffVote") closeVoting(ctx);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-round watches it and plays from the next word.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.bluff;
      const r = g?.current;
      if (!g || !r || !r.players.includes(e.player) || s.phase === "results") return;
      r.players = r.players.filter((p) => p !== e.player);
      if (s.phase === "bluffWrite") {
        // What they wrote goes with them.
        delete r.written[e.player];
        if (r.players.length < 2) return finish(ctx, g);
        if (r.players.every((p) => p in r.written)) return closeWriting(ctx);
        return sendRound(ctx);
      }
      if (s.phase === "bluffVote") {
        // Their fake stays on offer; their pick doesn't count.
        delete r.votes[e.player];
        if (voters(r).every((p) => p in r.votes)) return closeVoting(ctx);
        sendOptions(ctx);
      }
    },

    backToLobby(ctx) {
      ctx.state.bluff = null;
    },
  },
};

/** The round, for a move only a player in it can make in this phase; tells the sender why not otherwise. */
function roundIn(ctx: Ctx, from: Sender, phase: "bluffWrite" | "bluffVote"): BluffRound | null {
  const r = ctx.state.bluff?.current;
  if (!r || ctx.state.phase !== phase) {
    ctx.error(from.conn, "wrongPhase", phase === "bluffWrite" ? "Definitions aren't being written now" : "Definitions aren't being picked now");
    return null;
  }
  if (!from.player || !r.players.includes(from.player.id)) {
    ctx.error(from.conn, "notAllowed", "You're watching this round");
    return null;
  }
  return r;
}

/** Players who pick: everyone in the round but those who wrote the real definition. */
const voters = (r: BluffRound): PlayerId[] => r.players.filter((p) => !r.knew.includes(p));

function startRound(ctx: Ctx, g: BluffState, round: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  const players = playingPlayers(s).map((p) => p.id);
  const next = g.deck.pop();
  const entry = next === undefined ? undefined : BLUFF_WORDS[next];
  if (!entry || players.length < 2) return finish(ctx, g);
  for (const p of players) g.scores[p] ??= 0;
  g.round = round;
  g.current = { word: entry.word, definition: entry.definition, players, written: {}, options: null, knew: [], votes: {}, points: null };
  setPhase(ctx, "bluffWrite", BLUFF.writeSeconds);
  sendRound(ctx);
}

/**
 * A definition as it is shown among the others: a capital to start and no full stop to end, so the real
 * one can't be told from the fakes by how it is punctuated.
 */
export function presentDefinition(text: string): string {
  const t = text.trim().replace(/[.\s]+$/, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Writing is over: the fakes (the same one from two players counts once, for both) are shuffled in with the real definition. */
function closeWriting(ctx: Ctx): void {
  const g = ctx.state.bluff!;
  const r = g.current!;
  const options: Omit<BluffOption, "id">[] = [{ text: r.definition, real: true, authors: [] }];
  for (const p of r.players) {
    const text = r.written[p];
    if (text === undefined) continue;
    if (textsMatch(r.definition, text)) {
      r.knew.push(p);
      continue;
    }
    const same = options.find((o) => !o.real && textsMatch(o.text, text));
    if (same) same.authors.push(p);
    else options.push({ text, real: false, authors: [p] });
  }
  r.options = shuffle(options, ctx.rng).map((o, id) => ({ id, ...o, text: presentDefinition(o.text) }));
  // With nobody left to pick (everyone knew it, or nobody wrote anything to pick between), the round is laid open at once.
  if (options.length < 2 || voters(r).length === 0) return closeVoting(ctx);
  setPhase(ctx, "bluffVote", BLUFF.voteSeconds);
  sendOptions(ctx);
}

function closeVoting(ctx: Ctx): void {
  const g = ctx.state.bluff!;
  const r = g.current!;
  const points: Record<PlayerId, number> = {};
  const add = (p: PlayerId, n: number): void => void (points[p] = (points[p] ?? 0) + n);
  for (const p of r.knew) add(p, BLUFF.points.knew);
  for (const [voter, id] of Object.entries(r.votes)) {
    const option = r.options?.find((o) => o.id === id);
    if (!option) continue;
    if (option.real) add(voter, BLUFF.points.real);
    else for (const author of option.authors) add(author, BLUFF.points.fooled);
  }
  r.points = points;
  for (const [p, n] of Object.entries(points)) g.scores[p] = (g.scores[p] ?? 0) + n;
  setPhase(ctx, "bluffReveal", null);
  ctx.broadcast(revealMessage(g, r));
}

function finish(ctx: Ctx, g: BluffState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: BluffState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

function roundMessage(g: BluffState, r: BluffRound, player: PlayerId | null): ServerMessageBody {
  return { type: "bluffRound", round: g.round, totalRounds: g.rounds, word: r.word, players: r.players, done: r.players.filter((p) => p in r.written), mine: player === null ? null : (r.written[player] ?? null) };
}

function optionsMessage(g: BluffState, r: BluffRound, player: PlayerId | null): ServerMessageBody {
  const options = r.options ?? [];
  return {
    type: "bluffOptions",
    round: g.round,
    totalRounds: g.rounds,
    word: r.word,
    options: options.map((o) => ({ id: o.id, text: o.text })),
    players: voters(r),
    voted: voters(r).filter((p) => p in r.votes),
    own: player === null ? null : (options.find((o) => o.authors.includes(player))?.id ?? null),
    vote: player === null ? null : (r.votes[player] ?? null),
    knew: player !== null && r.knew.includes(player),
  };
}

function revealMessage(g: BluffState, r: BluffRound): ServerMessageBody {
  return {
    type: "bluffReveal",
    round: g.round,
    totalRounds: g.rounds,
    word: r.word,
    options: (r.options ?? []).map((o) => ({ ...o, voters: Object.entries(r.votes).flatMap(([voter, id]) => (id === o.id ? [voter] : [])) })),
    knew: r.knew,
    points: Object.entries(r.points ?? {}).map(([player, points]) => ({ player, points })),
    scores: scoreLines(g),
    last: g.round + 1 >= g.rounds,
  };
}

const resultsMessage = (g: BluffState): ServerMessageBody => ({ type: "bluffResults", scores: scoreLines(g) });

function each(ctx: Ctx, make: (player: PlayerId | null) => ServerMessageBody): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, make(player));
}
const sendRound = (ctx: Ctx): void => each(ctx, (p) => roundMessage(ctx.state.bluff!, ctx.state.bluff!.current!, p));
const sendOptions = (ctx: Ctx): void => each(ctx, (p) => optionsMessage(ctx.state.bluff!, ctx.state.bluff!.current!, p));

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s: RoomState = ctx.state;
  const g = s.bluff;
  if (!g) return;
  const r = g.current;
  if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (r && s.phase === "bluffWrite") ctx.send(conn, roundMessage(g, r, player));
  else if (r && s.phase === "bluffVote") ctx.send(conn, optionsMessage(g, r, player));
  else if (r && s.phase === "bluffReveal") ctx.send(conn, revealMessage(g, r));
}
