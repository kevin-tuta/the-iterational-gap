import {
  DEFAULT_SETTINGS,
  IMPOSTER,
  IMPOSTER_CATEGORIES,
  imposterCountdownSeconds,
  imposterFound,
  imposterWordsEach,
  type PlayerId,
  type ScoreLine,
  type ServerMessageBody,
} from "@dtg/protocol";
import { IMPOSTER_TOPICS } from "../../lib/imposter/topics.js";
import { containsBlocked } from "../../lib/text/filter.js";
import { cleanText } from "../../lib/text/sanitize.js";
import type { Ctx, Feature, Sender } from "../../shared/context.js";
import { pick, shuffle } from "../../shared/rng.js";
import type { ImposterRoundState, ImposterState, RoomState } from "../../shared/types.js";
import { canHost, connsOf, findPlayer, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Imposter. Everyone writes a few words for a pool. Each round the room draws one, deals it to everyone
 * but a random imposter (never the word's author), and stays out of the way: the clues, the arguing and
 * the imposter's guess at the word all happen out loud. Players vote on their phones for who they think
 * it is, at any time, and vote to end the round; once half want to end a countdown starts, and it only
 * ever gets shorter. Taking a vote to end back takes the vote itself back with it. The imposter is found with more votes than anyone else.
 *
 * With a word grid (the Chameleon way) nobody writes anything: each round the room deals a topic card of
 * sixteen words for all to see, one of them the secret word, and an imposter who is found gets one guess
 * at which. Naming it saves them: they score, and the votes that found them lose their bonus.
 *
 * A round's points show at once when the imposter is known (found, or owning up afterwards). Otherwise
 * they are held back until the game ends, since a score would say who voted right.
 */
export const imposter: Feature = {
  name: "imposter",
  messages: {
    imposterWord(ctx, from, msg) {
      const s = ctx.state;
      const g = s.imposter;
      if (!g || s.phase !== "imposterWords") return ctx.error(from.conn, "wrongPhase", "Words are written before the first round");
      const id = from.player?.id;
      if (!id || !g.writers.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this game");
      const n = g.written[id] ?? 0;
      if (n >= g.need) return ctx.error(from.conn, "notAllowed", "You've written all your words");
      const text = cleanText(msg.text, IMPOSTER.wordMax);
      const category = g.own ? cleanText(msg.category, IMPOSTER.categoryMax) : msg.category;
      if (text === "" || category === "") return ctx.error(from.conn, "badMessage", "A word and a category are needed");
      if (!g.own && !(g.offers[id]?.[n] ?? []).includes(category)) return ctx.error(from.conn, "badMessage", "Pick one of the categories offered");
      // A masked word is no use as a secret, so in family mode a rude one is turned away instead.
      if (s.settings.familyMode && (containsBlocked(text) || containsBlocked(category))) return ctx.error(from.conn, "notAllowed", "Try a different word");

      // The same word from two players is one word with two authors: neither can be its imposter.
      const same = g.pool.find((w) => w.text.toLowerCase() === text.toLowerCase());
      if (!same) g.pool.push({ category, text, authors: [id], used: false });
      else if (!same.authors.includes(id)) same.authors.push(id);
      g.written[id] = n + 1;
      if (g.writers.every((w) => (g.written[w] ?? 0) >= g.need)) startRound(ctx, g);
      else sendWriting(ctx, g);
    },

    imposterBegin(ctx, from) {
      const s = ctx.state;
      const g = s.imposter;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can start the first round");
      if (!g || s.phase !== "imposterWords") return ctx.error(from.conn, "wrongPhase", "The rounds have already started");
      if (g.pool.length < g.rounds) return ctx.error(from.conn, "notAllowed", "There aren't enough words yet");
      startRound(ctx, g);
    },

    imposterVote(ctx, from, msg) {
      const r = roundFor(ctx, from);
      if (!r) return;
      const id = from.player!.id;
      if (msg.target === null) {
        delete r.votes[id];
        // Wanting to end goes with having voted.
        r.ending = r.ending.filter((p) => p !== id);
      } else {
        if (msg.target === id || !r.players.includes(msg.target)) return ctx.error(from.conn, "notAllowed", "Vote for another player in this round");
        r.votes[id] = msg.target;
      }
      updateCountdown(ctx, r);
      sendRound(ctx);
    },

    imposterEnd(ctx, from, msg) {
      const r = roundFor(ctx, from);
      if (!r) return;
      const id = from.player!.id;
      if (msg.end && !(id in r.votes)) return ctx.error(from.conn, "notAllowed", "Vote for someone first");
      r.ending = r.ending.filter((p) => p !== id);
      if (msg.end) r.ending.push(id);
      // Taking it back takes the whole vote back, so a player is never unsure whether theirs is still in.
      else delete r.votes[id];
      updateCountdown(ctx, r);
      sendRound(ctx);
    },

    imposterReveal(ctx, from) {
      // Every phone has the button. Anyone but the imposter pressing it gets no answer at all, so nothing gives them away.
      const s = ctx.state;
      const g = s.imposter;
      const r = g ? current(g) : null;
      if (!g || !r || s.phase !== "imposterResult" || known(r) || from.player?.id !== r.imposter) return;
      r.revealed = true;
      ctx.broadcast(resultMessage(g, r, null));
    },

    imposterGuess(ctx, from, msg) {
      const s = ctx.state;
      const g = s.imposter;
      const r = g ? current(g) : null;
      if (!g || !r || s.phase !== "imposterResult" || r.guess !== "pending") return ctx.error(from.conn, "wrongPhase", "There is no guess to make");
      if (from.player?.id !== r.imposter) return ctx.error(from.conn, "notAllowed", "Only the imposter guesses");
      if (!r.grid?.includes(msg.word)) return ctx.error(from.conn, "badMessage", "Pick a word from the grid");
      resolveGuess(ctx, g, r, msg.word);
    },

    imposterNext(ctx, from) {
      const s = ctx.state;
      const g = s.imposter;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || s.phase !== "imposterResult") return ctx.error(from.conn, "wrongPhase", "The round is not over yet");
      if (current(g)?.guess === "pending") return ctx.error(from.conn, "notAllowed", "Wait for the imposter's guess");
      if (g.round + 1 < g.rounds) startRound(ctx, g);
      else finishGame(ctx, g);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "imposter") return;
      const s = ctx.state;
      const set = { ...DEFAULT_SETTINGS, ...s.settings };
      const writers = playingPlayers(s).map((p) => p.id);
      const own = set.imposterCategories === "own";
      const need = imposterWordsEach(set.imposterRounds, writers.length);
      const off = new Set(set.imposterCategoriesOff);
      const on = IMPOSTER_CATEGORIES.filter((c) => !off.has(c));
      const categories = on.length > 0 ? on : IMPOSTER_CATEGORIES;
      const g: ImposterState = { rounds: set.imposterRounds, round: -1, own, showVotes: set.imposterShowVotes, need, writers, offers: {}, written: {}, pool: [], history: [] };
      for (const p of writers) {
        g.written[p] = 0;
        // Each word gets its own ten to choose from.
        g.offers[p] = own ? [] : Array.from({ length: need }, () => shuffle(categories, ctx.rng).slice(0, IMPOSTER.categoriesOffered));
      }
      s.imposter = g;
      if (set.imposterSource === "grid") {
        // Nothing to write: the room deals the words.
        g.writers = [];
        g.topics = shuffle(IMPOSTER_TOPICS.map((_, i) => i), ctx.rng);
        g.guessOn = set.imposterGuess;
        return startRound(ctx, g);
      }
      setPhase(ctx, "imposterWords", null);
      sendWriting(ctx, g);
    },

    deadline(ctx) {
      const g = ctx.state.imposter;
      if (!g) return;
      const r = running(ctx.state, g);
      if (r) return finishRound(ctx, g, r, false);
      // The found imposter ran out of time to name the word.
      const last = current(g);
      if (last && ctx.state.phase === "imposterResult" && last.guess === "pending") resolveGuess(ctx, g, last, null);
    },

    playerResumed(ctx, e) {
      sendState(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-game watches the round in progress and is dealt in from the next one.
      if (e.midGame) for (const c of connsOf(ctx.state, e.player)) sendState(ctx, c, e.player);
    },

    screenJoined(ctx, e) {
      sendState(ctx, e.conn, null);
    },

    playerConnected(ctx) {
      recount(ctx);
    },

    playerDisconnected(ctx) {
      recount(ctx);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.imposter;
      if (!g) return;
      if (s.phase === "imposterWords") {
        // Their words stay in the pool.
        if (!g.writers.includes(e.player)) return;
        g.writers = g.writers.filter((p) => p !== e.player);
        if (g.writers.every((w) => (g.written[w] ?? 0) >= g.need)) startRound(ctx, g);
        else sendWriting(ctx, g);
        return;
      }
      // A found imposter who leaves before guessing has not named the word.
      const done = current(g);
      if (done && s.phase === "imposterResult" && done.guess === "pending" && done.imposter === e.player) return resolveGuess(ctx, g, done, null);
      const r = running(s, g);
      if (!r || !r.players.includes(e.player)) return;
      r.players = r.players.filter((p) => p !== e.player);
      delete r.votes[e.player];
      r.ending = r.ending.filter((p) => p !== e.player);
      for (const [voter, target] of Object.entries(r.votes)) {
        if (target !== e.player) continue;
        delete r.votes[voter];
        r.ending = r.ending.filter((p) => p !== voter);
      }
      // Without its imposter the round has nothing left to find.
      if (e.player === r.imposter) return finishRound(ctx, g, r, true);
      updateCountdown(ctx, r);
      sendRound(ctx);
    },

    backToLobby(ctx) {
      ctx.state.imposter = null;
    },
  },
};

const current = (g: ImposterState): ImposterRoundState | null => g.history[g.round] ?? null;

/** The round being played, or null (no game, between rounds, or the round is over). */
function running(state: RoomState, g: ImposterState): ImposterRoundState | null {
  const r = current(g);
  return state.phase === "imposterRound" && r && !r.over ? r : null;
}

/** Whether the room may be told who the imposter was. */
const known = (r: ImposterRoundState): boolean => r.found || r.revealed || r.left;

/** For a move only someone dealt into the round can make; tells the sender why not otherwise. */
function roundFor(ctx: Ctx, from: Sender): ImposterRoundState | null {
  const g = ctx.state.imposter;
  const r = g ? running(ctx.state, g) : null;
  if (!r) {
    ctx.error(from.conn, "wrongPhase", "No round is being played");
    return null;
  }
  if (!from.player || !r.players.includes(from.player.id)) {
    ctx.error(from.conn, "notAllowed", "You're watching this round");
    return null;
  }
  return r;
}

/** Draws a word nobody has had yet and deals the round; ends the game when that can't be done. */
function startRound(ctx: Ctx, g: ImposterState): void {
  const s = ctx.state;
  // The pool may have come up short (the host started early, or two players wrote the same word).
  if (g.round < 0) g.rounds = Math.min(g.rounds, g.topics ? g.topics.length : g.pool.length);
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  const players = playingPlayers(s).map((p) => p.id);
  const dealt = players.length < 3 ? null : g.topics ? dealTopic(ctx, g, players) : dealWord(ctx, g, players);
  if (!dealt) return finishGame(ctx, g);
  const r: ImposterRoundState = {
    category: dealt.category,
    word: dealt.word,
    ...(dealt.grid ? { grid: dealt.grid } : {}),
    players,
    imposter: dealt.imposter,
    starter: pick(players, ctx.rng),
    votes: {},
    ending: [],
    countdownSeconds: null,
    over: false,
    found: false,
    revealed: false,
    left: false,
    points: {},
  };
  g.history.push(r);
  g.round = g.history.length - 1;
  setPhase(ctx, "imposterRound", null);
  for (const p of players) ctx.toPlayer(p, cardMessage(g, r, p));
  sendRound(ctx);
}

interface Deal {
  category: string;
  word: string;
  imposter: PlayerId;
  grid?: string[];
}

/** A word from the players' pool that nobody has had yet, with an imposter who didn't write it. Null when there is none. */
function dealWord(ctx: Ctx, g: ImposterState, players: PlayerId[]): Deal | null {
  // A word needs someone who didn't write it to be its imposter.
  const open = g.pool.filter((w) => !w.used && players.some((p) => !w.authors.includes(p)));
  if (open.length === 0) return null;
  const word = pick(open, ctx.rng);
  word.used = true;
  // Drawn afresh every round from everyone who didn't write the word, so nobody can be ruled out by turn.
  return { category: word.category, word: word.text, imposter: pick(players.filter((p) => !word.authors.includes(p)), ctx.rng) };
}

/** The next topic card: one of its sixteen words is the secret, and anyone may be the imposter. */
function dealTopic(ctx: Ctx, g: ImposterState, players: PlayerId[]): Deal | null {
  const next = g.topics?.pop();
  const card = next === undefined ? undefined : IMPOSTER_TOPICS[next];
  if (!card) return null;
  return { category: card.topic, word: pick(card.words, ctx.rng), imposter: pick(players, ctx.rng), grid: [...card.words] };
}

/**
 * Starts, shortens or stops the countdown to match how many of the players who are here want to end.
 * A running countdown is never lengthened; it stops only when fewer than half still want to end.
 */
function updateCountdown(ctx: Ctx, r: ImposterRoundState): void {
  const s = ctx.state;
  const here = r.players.filter((p) => findPlayer(s, p)?.connected);
  const seconds = imposterCountdownSeconds(here.filter((p) => r.ending.includes(p)).length, here.length);
  if (seconds === null) {
    s.deadline = null;
    r.countdownSeconds = null;
  } else {
    const at = ctx.now + seconds * 1000;
    if (s.deadline === null) r.countdownSeconds = seconds;
    s.deadline = s.deadline === null ? at : Math.min(s.deadline, at);
  }
  // Nothing is handed in when a round ends, so the room closes it right on time.
  s.closeAt = s.deadline;
}

/** Someone came or went: the share who want to end is of the players who are here. */
function recount(ctx: Ctx): void {
  const g = ctx.state.imposter;
  const r = g ? running(ctx.state, g) : null;
  if (!r) return;
  updateCountdown(ctx, r);
  sendRound(ctx);
}

function finishRound(ctx: Ctx, g: ImposterState, r: ImposterRoundState, left: boolean): void {
  r.over = true;
  r.left = left;
  r.countdownSeconds = null;
  if (!left) r.found = imposterFound(r.imposter, Object.values(r.votes));
  // With a word grid, a found imposter gets one guess at the word before anything is scored.
  if (r.found && r.grid && g.guessOn) {
    r.guess = "pending";
    setPhase(ctx, "imposterResult", IMPOSTER.guessSeconds);
    ctx.state.closeAt = ctx.state.deadline;
    return ctx.broadcast(resultMessage(g, r, ctx.state.deadline));
  }
  if (!left) scoreRound(r);
  setPhase(ctx, "imposterResult", null);
  ctx.broadcast(resultMessage(g, r, null));
}

/** A round's points, once everything that decides them is known. Naming the word undoes being found, for the scores. */
function scoreRound(r: ImposterRoundState): void {
  const caught = r.found && r.guess !== "right";
  for (const [voter, target] of Object.entries(r.votes)) {
    if (target === r.imposter) r.points[voter] = IMPOSTER.points.vote + (caught ? IMPOSTER.points.found : 0);
  }
  if (!r.found) r.points[r.imposter] = IMPOSTER.points.escaped;
  else if (r.guess === "right") r.points[r.imposter] = IMPOSTER.points.guessed;
}

/** The found imposter named a word (or ran out of time, or left): the round is scored and laid open. */
function resolveGuess(ctx: Ctx, g: ImposterState, r: ImposterRoundState, said: string | null): void {
  r.guess = said === r.word ? "right" : "wrong";
  r.said = said;
  scoreRound(r);
  ctx.state.deadline = null;
  ctx.state.closeAt = null;
  ctx.broadcast(resultMessage(g, r, null));
}

function finishGame(ctx: Ctx, g: ImposterState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

/** Totals over the rounds given, for everyone who was dealt into any round of the game, highest first. */
function scoreLines(g: ImposterState, rounds: readonly ImposterRoundState[]): ScoreLine[] {
  const totals = new Map<PlayerId, number>();
  for (const r of g.history) for (const p of [...r.players, r.imposter]) totals.set(p, 0);
  for (const r of rounds) for (const [p, n] of Object.entries(r.points)) totals.set(p, (totals.get(p) ?? 0) + n);
  return [...totals].map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);
}

const pointLines = (r: ImposterRoundState): ScoreLine[] => Object.entries(r.points).map(([player, points]) => ({ player, points }));
const voteLines = (r: ImposterRoundState): { voter: PlayerId; target: PlayerId }[] => Object.entries(r.votes).map(([voter, target]) => ({ voter, target }));

function writingMessage(g: ImposterState, player: PlayerId | null): ServerMessageBody {
  const writing = player !== null && g.writers.includes(player);
  const written = writing ? (g.written[player] ?? 0) : 0;
  return {
    type: "imposterWriting",
    need: writing ? g.need : 0,
    written,
    offers: writing ? (g.offers[player]?.[written] ?? []) : [],
    own: g.own,
    players: g.writers,
    done: g.writers.filter((w) => (g.written[w] ?? 0) >= g.need),
    canBegin: g.pool.length >= g.rounds,
  };
}

function sendWriting(ctx: Ctx, g: ImposterState): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, writingMessage(g, player));
}

/** A player's card: the word, or nothing for the imposter. Only ever sent to that player. */
function cardMessage(g: ImposterState, r: ImposterRoundState, player: PlayerId): ServerMessageBody {
  return { type: "imposterCard", round: g.round, word: player === r.imposter ? null : r.word };
}

function roundMessage(s: RoomState, g: ImposterState, r: ImposterRoundState, player: PlayerId | null): ServerMessageBody {
  const targets = Object.values(r.votes);
  return {
    type: "imposterRound",
    round: g.round,
    totalRounds: g.rounds,
    category: r.category,
    players: r.players,
    starter: r.starter,
    voted: r.players.filter((p) => p in r.votes),
    ending: r.ending,
    deadline: s.deadline,
    countdownSeconds: r.countdownSeconds,
    vote: player ? (r.votes[player] ?? null) : null,
    // The vote as it stands goes to big screens only, when the host has asked for it.
    tally: player === null && g.showVotes ? r.players.map((p) => ({ player: p, votes: targets.filter((t) => t === p).length })) : null,
    grid: r.grid ?? null,
  };
}

function sendRound(ctx: Ctx): void {
  const s = ctx.state;
  const g = s.imposter;
  const r = g ? running(s, g) : null;
  if (!g || !r) return;
  for (const [conn, player] of Object.entries(s.conns)) ctx.send(conn, roundMessage(s, g, r, player));
}

function resultMessage(g: ImposterState, r: ImposterRoundState, deadline: number | null): ServerMessageBody {
  // While a guess is pending the room knows who the imposter is, but not yet what anyone scores.
  const settled = r.guess !== "pending";
  const open = known(r);
  return {
    type: "imposterResult",
    round: g.round,
    totalRounds: g.rounds,
    category: r.category,
    players: r.players,
    votes: voteLines(r),
    found: r.found,
    left: r.left,
    imposter: open ? r.imposter : null,
    points: open && settled ? pointLines(r) : null,
    // A round whose imposter is still unknown is left out, or the totals would say who voted right.
    scores: scoreLines(g, g.history.filter((h) => h.over && known(h) && h.guess !== "pending")),
    last: g.round + 1 >= g.rounds,
    grid: r.grid ?? null,
    guess: r.guess ? { state: r.guess, said: r.said ?? null, deadline } : null,
    word: r.guess && settled ? r.word : null,
  };
}

function resultsMessage(g: ImposterState): ServerMessageBody {
  const rounds = g.history.filter((r) => r.over);
  return {
    type: "imposterResults",
    scores: scoreLines(g, rounds),
    rounds: rounds.map((r) => ({ category: r.category, word: r.word, imposter: r.imposter, found: r.found, revealed: r.revealed, left: r.left, guess: r.guess === "right" || r.guess === "wrong" ? r.guess : null, votes: voteLines(r), points: pointLines(r) })),
  };
}

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendState(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.imposter;
  if (!g) return;
  const r = current(g);
  if (s.phase === "imposterWords") ctx.send(conn, writingMessage(g, player));
  else if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (r && s.phase === "imposterResult") ctx.send(conn, resultMessage(g, r, s.deadline));
  else if (r && s.phase === "imposterRound") {
    if (player && r.players.includes(player)) ctx.send(conn, cardMessage(g, r, player));
    ctx.send(conn, roundMessage(s, g, r, player));
  }
}
