import { CODES, CODES_TEAMS, DEFAULT_SETTINGS, isOneWord, otherTeam, type CodesEvent, type CodesKind, type CodesTeam, type PlayerId, type ServerMessageBody } from "@dtg/protocol";
import { CODE_WORDS } from "../../lib/codes/words.js";
import { prepareText } from "../../lib/text/sanitize.js";
import type { Ctx, Feature, Sender } from "../../shared/context.js";
import { shuffle } from "../../shared/rng.js";
import type { CodesState } from "../../shared/types.js";
import { canHost, findPlayer, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Cover Names (the board game Codenames, under a working name). Twenty-five words go on the table. Each
 * team's spymaster sees which words are whose and gives a one-word clue with a number; their team then
 * picks words, one more than the number at most. A pick that isn't theirs ends the turn, and picking the
 * assassin loses the game. The first team to find all its words wins.
 *
 * The game starts with teams dealt at random; anyone can change sides or take the spymaster's seat before
 * the host starts play.
 */
export const codes: Feature = {
  name: "codes",
  messages: {
    codesTeam(ctx, from, msg) {
      const g = setup(ctx, from);
      const id = from.player?.id;
      if (!g || !id) return;
      if (!(id in g.teams)) return ctx.error(from.conn, "notAllowed", "You're watching this game");
      if (g.teams[id] === msg.team) return;
      // Changing sides gives up the spymaster's seat.
      for (const t of CODES_TEAMS) if (g.spymaster[t] === id) g.spymaster[t] = null;
      g.teams[id] = msg.team;
      sendSetup(ctx, g);
    },

    codesSpymaster(ctx, from, msg) {
      const g = setup(ctx, from);
      const id = from.player?.id;
      const team = id ? g?.teams[id] : undefined;
      if (!g || !id || !team) return;
      if (msg.on) g.spymaster[team] = id;
      else if (g.spymaster[team] === id) g.spymaster[team] = null;
      sendSetup(ctx, g);
    },

    codesShuffle(ctx, from) {
      const g = setup(ctx, from);
      if (!g) return;
      if (!canHost(ctx.state, from)) return ctx.error(from.conn, "notHost", "Only the host can shuffle the teams");
      dealTeams(ctx, g);
      sendSetup(ctx, g);
    },

    codesBegin(ctx, from) {
      const g = setup(ctx, from);
      if (!g) return;
      if (!canHost(ctx.state, from)) return ctx.error(from.conn, "notHost", "Only the host can start");
      if (!canBegin(g)) return ctx.error(from.conn, "notAllowed", "Each team needs a spymaster and someone to guess");
      begin(ctx, g);
    },

    codesClue(ctx, from, msg) {
      const s = ctx.state;
      const g = s.codes;
      if (!g || s.phase !== "codes" || g.stage !== "clue") return ctx.error(from.conn, "wrongPhase", "No clue is wanted now");
      const id = from.player?.id;
      if (!id || g.spymaster[g.turn] !== id) return ctx.error(from.conn, "notAllowed", "It isn't your clue to give");
      const word = prepareText(msg.word, CODES.clueMax, s.settings.familyMode);
      if (!isOneWord(word)) return ctx.error(from.conn, "badMessage", "A clue is one word");
      // A word still face down on the table can't be the clue.
      if (g.words.some((w, i) => !g.shown[i] && w.toLowerCase() === word.toLowerCase())) return ctx.error(from.conn, "notAllowed", "That word is on the table");
      g.clue = { word, count: msg.count };
      g.stage = "guess";
      g.picksLeft = msg.count + 1;
      g.picksMade = 0;
      g.turns.push({ team: g.turn, clue: g.clue, picks: [] });
      note(g, { kind: "clue", team: g.turn, by: id, card: null, result: null });
      clock(ctx);
      sendBoard(ctx, g);
    },

    codesGuess(ctx, from, msg) {
      const s = ctx.state;
      const g = s.codes;
      if (!g || s.phase !== "codes" || g.stage !== "guess") return ctx.error(from.conn, "wrongPhase", "Nobody is guessing now");
      const id = from.player?.id;
      if (!id || g.teams[id] !== g.turn || g.spymaster[g.turn] === id) return ctx.error(from.conn, "notAllowed", "It isn't your guess to make");
      if (g.shown[msg.card]) return ctx.error(from.conn, "notAllowed", "That word has been picked");
      const kind = g.key[msg.card]!;
      g.shown[msg.card] = true;
      g.picksLeft -= 1;
      g.picksMade += 1;
      g.turns.at(-1)?.picks.push({ card: msg.card, result: kind });
      note(g, { kind: "guess", team: g.turn, by: id, card: msg.card, result: kind });
      if (kind === "assassin") return finish(ctx, g, otherTeam(g.turn), "assassin");
      for (const t of CODES_TEAMS) if (left(g, t) === 0) return finish(ctx, g, t, "found");
      // Their own word and picks to spare: they go on. Anything else ends the turn.
      if (kind === g.turn && g.picksLeft > 0) return sendBoard(ctx, g);
      nextTurn(ctx, g);
    },

    codesPass(ctx, from) {
      const s = ctx.state;
      const g = s.codes;
      if (!g || s.phase !== "codes" || g.stage !== "guess") return ctx.error(from.conn, "wrongPhase", "Nobody is guessing now");
      const id = from.player?.id;
      if (!id || g.teams[id] !== g.turn || g.spymaster[g.turn] === id) return ctx.error(from.conn, "notAllowed", "It isn't your turn to end");
      if (g.picksMade === 0) return ctx.error(from.conn, "notAllowed", "Pick at least one word first");
      note(g, { kind: "pass", team: g.turn, by: id, card: null, result: null });
      nextTurn(ctx, g);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "codes") return;
      const g: CodesState = {
        teams: {},
        spymaster: { red: null, blue: null },
        words: [],
        key: [],
        shown: [],
        turn: "red",
        stage: "clue",
        clue: null,
        picksLeft: 0,
        picksMade: 0,
        turnSeconds: ctx.state.settings.codesTurnSeconds ?? DEFAULT_SETTINGS.codesTurnSeconds,
        turns: [],
        seq: 0,
        last: null,
        over: null,
      };
      ctx.state.codes = g;
      dealTeams(ctx, g);
      setPhase(ctx, "codesTeams", null);
      sendSetup(ctx, g);
    },

    deadline(ctx) {
      const g = ctx.state.codes;
      if (!g || ctx.state.phase !== "codes") return;
      // Out of time: no clue, or no more picks. The turn passes.
      note(g, { kind: "timeout", team: g.turn, by: null, card: null, result: null });
      if (g.stage === "clue") g.turns.push({ team: g.turn, clue: null, picks: [] });
      nextTurn(ctx, g);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      const s = ctx.state;
      const g = s.codes;
      if (!g || !e.midGame || s.phase === "results") return;
      // No need to sit a game out: a late joiner goes straight onto the smaller team, as a guesser.
      const p = findPlayer(s, e.player);
      if (p && Object.keys(g.teams).length < CODES.maxPlayers) {
        p.status = "playing";
        g.teams[e.player] = size(g, "red") <= size(g, "blue") ? "red" : "blue";
        ctx.broadcast(roomUpdate(s));
      }
      if (s.phase === "codesTeams") sendSetup(ctx, g);
      else sendBoard(ctx, g);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.codes;
      if (!g || !(e.player in g.teams)) return;
      const team = g.teams[e.player]!;
      delete g.teams[e.player];
      if (g.spymaster[team] === e.player) g.spymaster[team] = null;
      if (s.phase === "codesTeams") return sendSetup(ctx, g);
      if (s.phase !== "codes") return;
      // A team needs a spymaster and a guesser: one of the rest takes the empty seat, and with too few left the game is over.
      const rest = Object.keys(g.teams).filter((p) => g.teams[p] === team);
      if (rest.length < 2) return finish(ctx, g, otherTeam(team), "left");
      g.spymaster[team] ??= rest[ctx.rng.int(rest.length)]!;
      sendBoard(ctx, g);
    },

    backToLobby(ctx) {
      ctx.state.codes = null;
    },
  },
};

/** The game's state while teams are being picked, for a sender who may change them. */
function setup(ctx: Ctx, from: Sender): CodesState | null {
  const g = ctx.state.codes;
  if (!g || ctx.state.phase !== "codesTeams") {
    ctx.error(from.conn, "wrongPhase", "Teams can't change now");
    return null;
  }
  return g;
}

const size = (g: CodesState, team: CodesTeam): number => Object.values(g.teams).filter((t) => t === team).length;
const canBegin = (g: CodesState): boolean => CODES_TEAMS.every((t) => g.spymaster[t] !== null && size(g, t) >= 2);
/** Words a team still has to find. */
const left = (g: CodesState, team: CodesTeam): number => g.key.filter((k, i) => k === team && !g.shown[i]).length;

function note(g: CodesState, e: Omit<CodesEvent, "id">): void {
  g.last = { id: ++g.seq, ...e };
}

/** Two even teams at random (red gets the extra player), each with a spymaster picked at random. */
function dealTeams(ctx: Ctx, g: CodesState): void {
  const players = shuffle(playingPlayers(ctx.state).map((p) => p.id), ctx.rng).slice(0, CODES.maxPlayers);
  g.teams = Object.fromEntries(players.map((p, i) => [p, i % 2 === 0 ? "red" : "blue"]));
  for (const t of CODES_TEAMS) g.spymaster[t] = players.find((p) => g.teams[p] === t) ?? null;
}

/** Lays the table: 25 words, a team to go first with nine of them, the other with eight, seven bystanders and the assassin. */
function begin(ctx: Ctx, g: CodesState): void {
  const first: CodesTeam = ctx.rng.next() < 0.5 ? "red" : "blue";
  const kinds: CodesKind[] = [
    ...Array.from({ length: CODES.first }, () => first),
    ...Array.from({ length: CODES.second }, () => otherTeam(first)),
    ...Array.from({ length: CODES.neutral }, () => "neutral" as const),
    ...Array.from({ length: CODES.assassin }, () => "assassin" as const),
  ];
  g.words = shuffle(CODE_WORDS, ctx.rng).slice(0, CODES.size);
  g.key = shuffle(kinds, ctx.rng);
  g.shown = g.key.map(() => false);
  g.turn = first;
  g.stage = "clue";
  g.clue = null;
  g.turns = [];
  setPhase(ctx, "codes", g.turnSeconds > 0 ? g.turnSeconds : null);
  clock(ctx);
  sendBoard(ctx, g);
}

/** Starts the clock for a clue or for the guessing, if the host has set one. Nothing is handed in at the end, so the room closes right on time. */
function clock(ctx: Ctx): void {
  const s = ctx.state;
  const seconds = s.codes?.turnSeconds ?? 0;
  s.deadline = seconds > 0 ? ctx.now + seconds * 1000 : null;
  s.closeAt = s.deadline;
}

function nextTurn(ctx: Ctx, g: CodesState): void {
  g.turn = otherTeam(g.turn);
  g.stage = "clue";
  g.clue = null;
  g.picksLeft = 0;
  g.picksMade = 0;
  clock(ctx);
  sendBoard(ctx, g);
}

function finish(ctx: Ctx, g: CodesState, winner: CodesTeam, reason: "found" | "assassin" | "left"): void {
  g.over = { winner, reason };
  setPhase(ctx, "results", null);
  sendBoard(ctx, g);
}

/* ------------------------------------------------------------------ messages */

const teamList = (g: CodesState) => Object.entries(g.teams).map(([player, team]) => ({ player, team }));

const setupMessage = (g: CodesState): ServerMessageBody => ({ type: "codesSetup", teams: teamList(g), spymasters: g.spymaster, canBegin: canBegin(g) });

function boardMessage(ctx: Ctx, g: CodesState, player: PlayerId | null): ServerMessageBody {
  // Only a spymaster sees what every word is, until the game is over.
  const spy = player !== null && CODES_TEAMS.some((t) => g.spymaster[t] === player);
  return {
    type: "codesBoard",
    words: g.words,
    shown: g.key.map((k, i) => (g.shown[i] ? k : null)),
    key: spy || g.over ? g.key : null,
    teams: teamList(g),
    spymasters: g.spymaster,
    turn: g.turn,
    stage: g.stage,
    clue: g.clue,
    picksLeft: g.picksLeft,
    picksMade: g.picksMade,
    left: { red: left(g, "red"), blue: left(g, "blue") },
    deadline: ctx.state.deadline,
    last: g.last,
    turns: g.turns,
    over: g.over,
  };
}

const sendSetup = (ctx: Ctx, g: CodesState): void => ctx.broadcast(setupMessage(g));
function sendBoard(ctx: Ctx, g: CodesState): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, boardMessage(ctx, g, player));
}

/** Everything one connection needs to pick the game up where it is (a refresh, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.codes;
  if (!g) return;
  if (s.phase === "codesTeams") ctx.send(conn, setupMessage(g));
  else if (s.phase === "codes" || s.phase === "results") ctx.send(conn, boardMessage(ctx, g, player));
}
