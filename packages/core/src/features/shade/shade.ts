import { DEFAULT_SETTINGS, SHADE, shadeDistance, shadePoints, type PlayerId, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { prepareText } from "../../lib/text/sanitize.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { shuffle } from "../../shared/rng.js";
import type { ShadeState } from "../../shared/types.js";
import { canHost, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Shade Hunt. Each round one player, the cue giver (everyone takes a turn), is dealt a square of the colour
 * grid and gives a one-word clue, which can't be a colour's name. Everyone else picks the square they think
 * it is. With a second clue on, the cue giver then adds a clue of up to two words and everyone picks again.
 * Every pick scores: 3 on the target, 2 next to it, 1 a square further out. The cue giver scores 1 for each
 * pick on the target or next to it. If the cue giver gives no first clue in time, the round scores nothing.
 */
export const shade: Feature = {
  name: "shade",
  messages: {
    shadeClue(ctx, from, msg) {
      const s = ctx.state;
      const g = s.shade;
      if (!g || s.phase !== "shadeClue" || msg.round !== g.round) return ctx.error(from.conn, "wrongPhase", "No clue is being given now");
      if (from.player?.id !== g.cue) return ctx.error(from.conn, "notAllowed", "Only the cue giver gives clues");
      const text = prepareText(msg.text, SHADE.clueMax, s.settings.familyMode);
      const words = text.split(/\s+/).filter((w) => w !== "");
      if (words.length === 0) return ctx.error(from.conn, "badMessage", "Write a clue");
      const most = SHADE.words[g.stage - 1]!;
      if (words.length > most) return ctx.error(from.conn, "badMessage", most === 1 ? "The first clue is one word" : `This clue is ${most} words at most`);
      const named = words.map((w) => w.toLowerCase().replace(/[^a-z]/g, "")).find((w) => (SHADE.banned as readonly string[]).includes(w));
      if (named) return ctx.error(from.conn, "badMessage", `No colour names: "${named}" isn't allowed`);
      g.clues.push(text);
      if (g.players.length === 0) return settle(ctx, g);
      setPhase(ctx, "shadePick", g.seconds);
      sendRound(ctx);
    },

    shadePick(ctx, from, msg) {
      const s = ctx.state;
      const g = s.shade;
      if (!g || s.phase !== "shadePick" || msg.round !== g.round || msg.stage !== g.stage) return ctx.error(from.conn, "wrongPhase", "Squares can't be picked now");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", id === g.cue ? "You gave the clue" : "You're watching this round");
      if (picked(g, id)) return ctx.error(from.conn, "notAllowed", "Your pick is already in");
      g.picks.push({ player: id, stage: g.stage, square: msg.square });
      if (g.players.every((p) => picked(g, p))) afterPicks(ctx, g);
      else sendRound(ctx);
    },

    shadeNext(ctx, from) {
      const s = ctx.state;
      const g = s.shade;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || s.phase !== "shadeReveal") return ctx.error(from.conn, "wrongPhase", "The round is not over yet");
      if (g.round + 1 >= g.rounds) finish(ctx, g);
      else startRound(ctx, g, g.round + 1);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "shade") return;
      const st = { ...DEFAULT_SETTINGS, ...ctx.state.settings };
      const g: ShadeState = {
        round: 0,
        rounds: st.shadeRounds,
        seconds: st.shadeSeconds,
        stages: st.shadeSecond ? 2 : 1,
        order: shuffle(playingPlayers(ctx.state).map((p) => p.id), ctx.rng),
        turn: 0,
        cue: "",
        target: { col: 0, row: 0 },
        stage: 1,
        clues: [],
        players: [],
        picks: [],
        cuePoints: null,
        scores: {},
      };
      ctx.state.shade = g;
      startRound(ctx, g, 0);
    },

    deadline(ctx) {
      const s = ctx.state;
      const g = s.shade;
      if (!g) return;
      // No clue in time: the round is over (with only a second clue missing, the first picks still score).
      if (s.phase === "shadeClue") settle(ctx, g);
      else if (s.phase === "shadePick") afterPicks(ctx, g);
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
      const g = s.shade;
      if (!g) return;
      g.order = g.order.filter((p) => p !== e.player);
      if (s.phase !== "shadeClue" && s.phase !== "shadePick") return;
      // Without its cue giver the round is over: the picks already in still score.
      if (e.player === g.cue) return settle(ctx, g);
      if (!g.players.includes(e.player)) return;
      g.players = g.players.filter((p) => p !== e.player);
      g.picks = g.picks.filter((p) => p.player !== e.player);
      if (s.phase === "shadePick" && g.players.every((p) => picked(g, p))) afterPicks(ctx, g);
      else sendRound(ctx);
    },

    backToLobby(ctx) {
      ctx.state.shade = null;
    },
  },
};

/** Whether a player has picked for the clue the round is on. */
const picked = (g: ShadeState, player: PlayerId): boolean => g.picks.some((p) => p.player === player && p.stage === g.stage);

function startRound(ctx: Ctx, g: ShadeState, round: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  const playing = playingPlayers(s).map((p) => p.id);
  for (const p of playing) if (!g.order.includes(p)) g.order.push(p);
  g.order = g.order.filter((p) => playing.includes(p));
  if (g.order.length < SHADE.minPlayers) return finish(ctx, g);
  g.turn %= g.order.length;
  g.cue = g.order[g.turn]!;
  g.turn++;
  g.players = playing.filter((p) => p !== g.cue);
  for (const p of playing) g.scores[p] ??= 0;
  g.round = round;
  g.target = { col: ctx.rng.int(SHADE.cols), row: ctx.rng.int(SHADE.rows) };
  g.stage = 1;
  g.clues = [];
  g.picks = [];
  g.cuePoints = null;
  setPhase(ctx, "shadeClue", SHADE.clueSeconds);
  sendRound(ctx);
}

/** The picks for a clue are in: on to the second clue if there is one, otherwise the answer. */
function afterPicks(ctx: Ctx, g: ShadeState): void {
  if (g.stage < g.stages) {
    g.stage++;
    setPhase(ctx, "shadeClue", SHADE.clueSeconds);
    return sendRound(ctx);
  }
  settle(ctx, g);
}

/** Scores every pick, and the cue giver for each one that landed close, and shows the target. */
function settle(ctx: Ctx, g: ShadeState): void {
  let cue = 0;
  for (const p of g.picks) {
    const d = shadeDistance(p.square, g.target);
    g.scores[p.player] = (g.scores[p.player] ?? 0) + shadePoints(d);
    if (d <= 1) cue += SHADE.cuePoint;
  }
  g.cuePoints = cue;
  if (g.cue in g.scores) g.scores[g.cue] = g.scores[g.cue]! + cue;
  setPhase(ctx, "shadeReveal", null);
  ctx.broadcast(revealMessage(g));
}

function finish(ctx: Ctx, g: ShadeState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: ShadeState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

function roundMessage(g: ShadeState, player: PlayerId | null): ServerMessageBody {
  return {
    type: "shadeRound",
    round: g.round,
    totalRounds: g.rounds,
    cue: g.cue,
    stage: g.stage,
    stages: g.stages,
    clues: g.clues,
    target: player === g.cue ? g.target : null,
    players: g.players,
    done: g.players.filter((p) => picked(g, p)),
    mine: g.picks.filter((p) => p.player === player).map((p) => p.square),
    earlier: g.picks.filter((p) => p.stage < g.stage).map((p) => ({ player: p.player, square: p.square })),
  };
}

function revealMessage(g: ShadeState): ServerMessageBody {
  return {
    type: "shadeReveal",
    round: g.round,
    totalRounds: g.rounds,
    cue: g.cue,
    clues: g.clues,
    target: g.target,
    picks: g.picks
      .map((p) => {
        const distance = shadeDistance(p.square, g.target);
        return { player: p.player, stage: p.stage, square: p.square, distance, points: shadePoints(distance) };
      })
      .sort((a, b) => a.distance - b.distance || a.stage - b.stage),
    cuePoints: g.cuePoints ?? 0,
    scores: scoreLines(g),
    last: g.round + 1 >= g.rounds,
  };
}

const resultsMessage = (g: ShadeState): ServerMessageBody => ({ type: "shadeResults", scores: scoreLines(g) });

const sendRound = (ctx: Ctx): void => {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, roundMessage(ctx.state.shade!, player));
};

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.shade;
  if (!g) return;
  if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (s.phase === "shadeClue" || s.phase === "shadePick") ctx.send(conn, roundMessage(g, player));
  else if (s.phase === "shadeReveal" && g.cuePoints !== null) ctx.send(conn, revealMessage(g));
}
