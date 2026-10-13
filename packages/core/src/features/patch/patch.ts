import { BLANK_DRAWING, DEFAULT_SETTINGS, PATCH, PATCH_SIDES, isBlankDrawing, patchGridSize, patchNeighbours, patchPoints, type Drawing, type PlayerId, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { assignSheets, pickSquare } from "../../lib/patch/assign.js";
import { drawPrompts } from "../../lib/prompts/packs.js";
import { prepareText } from "../../lib/text/sanitize.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { shuffle } from "../../shared/rng.js";
import type { PatchSheet, PatchState } from "../../shared/types.js";
import { canHost, findPlayer, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Patchwork. Everyone writes a prompt, and each prompt gets a sheet cut into squares. Every turn each
 * player draws one square of one sheet, starting with their own and then moving to other people's,
 * seeing the prompt and the edges of the squares next to theirs. When every square is drawn the sheets go
 * on show one at a time, each square's time-lapse in the order it was drawn, and the room rates each
 * sheet from 0 to 5. Everyone who drew on a sheet scores its rating, and its prompt's writer a bit more.
 *
 * Who draws where is worked out turn by turn, so a player leaving only means a sheet takes a turn longer.
 */
export const patch: Feature = {
  name: "patch",
  messages: {
    patchPrompt(ctx, from, msg) {
      const s = ctx.state;
      const g = s.patch;
      if (!g || s.phase !== "patchPrompts") return ctx.error(from.conn, "wrongPhase", "Prompts aren't being written now");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this game");
      const text = prepareText(msg.text, PATCH.promptMax, s.settings.familyMode);
      g.written[id] = text === "" ? dealPrompt(ctx, g) : text;
      if (g.players.every((p) => p in g.written)) startDrawing(ctx, g);
      else sendPrompts(ctx);
    },

    patchDrawing(ctx, from, msg) {
      const s = ctx.state;
      const g = s.patch;
      if (!g || s.phase !== "patchDraw" || msg.turn !== g.turn) return ctx.error(from.conn, "wrongPhase", "That turn is over");
      const player = from.player;
      const job = player ? g.jobs[player.id] : undefined;
      if (!player || !job || job.done) return ctx.error(from.conn, "notAllowed", "You have no square to draw");
      place(g, job, player.id, msg.drawing);
      job.done = true;
      player.missed = 0;
      ctx.toPlayer(player.id, turnMessage(ctx, g, player.id));
      if (allDrawn(g)) endTurn(ctx, g);
      else sendProgress(ctx, g);
    },

    patchVote(ctx, from, msg) {
      const s = ctx.state;
      const g = s.patch;
      const r = g?.reveal;
      if (!g || !r || s.phase !== "patchVote" || msg.sheet !== r.index) return ctx.error(from.conn, "wrongPhase", "That sheet isn't being rated now");
      const id = from.player?.id;
      if (!id || !r.voters.includes(id)) return ctx.error(from.conn, "notAllowed", "You don't rate this sheet");
      r.votes[id] = msg.stars;
      if (r.voters.every((p) => p in r.votes)) closeVoting(ctx, g);
      else sendVoting(ctx);
    },

    patchNext(ctx, from) {
      const s = ctx.state;
      const g = s.patch;
      const r = g?.reveal;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || !r || s.phase !== "patchScore") return ctx.error(from.conn, "wrongPhase", "The sheet is not scored yet");
      if (r.index + 1 < r.order.length) showSheet(ctx, g, r.index + 1);
      else if (g.game + 1 < g.games) startGame(ctx, g, g.game + 1);
      else finish(ctx, g);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "patch") return;
      const st = ctx.state.settings;
      const { cols, rows } = patchGridSize(st.patchGrid ?? DEFAULT_SETTINGS.patchGrid);
      const g: PatchState = {
        games: st.patchGames ?? DEFAULT_SETTINGS.patchGames,
        game: 0,
        cols,
        rows,
        drawSeconds: st.patchDrawSeconds ?? DEFAULT_SETTINGS.patchDrawSeconds,
        players: [],
        written: {},
        sheets: [],
        turn: 0,
        jobs: {},
        last: {},
        reveal: null,
        scores: {},
        dealt: [],
      };
      ctx.state.patch = g;
      startGame(ctx, g, 0);
    },

    deadline(ctx) {
      const s = ctx.state;
      const g = s.patch;
      if (!g) return;
      if (s.phase === "patchPrompts") startDrawing(ctx, g);
      else if (s.phase === "patchDraw") endTurn(ctx, g);
      else if (s.phase === "patchReveal") openVoting(ctx, g);
      else if (s.phase === "patchVote") closeVoting(ctx, g);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-game watches it and plays from the next one.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.patch;
      if (!g || !g.players.includes(e.player)) return;
      g.players = g.players.filter((p) => p !== e.player);
      if (s.phase === "patchPrompts") {
        delete g.written[e.player];
        if (g.players.length < PATCH.minPlayers) return finish(ctx, g);
        if (g.players.every((p) => p in g.written)) return startDrawing(ctx, g);
        return sendPrompts(ctx);
      }
      if (s.phase === "patchDraw") {
        // Their square stays empty and goes to someone else in a later turn.
        delete g.jobs[e.player];
        if (g.players.length < PATCH.minPlayers) return finish(ctx, g);
        if (allDrawn(g)) return endTurn(ctx, g);
        return sendProgress(ctx, g);
      }
      const r = g.reveal;
      if (s.phase !== "patchVote" || !r || !r.voters.includes(e.player)) return;
      r.voters = r.voters.filter((p) => p !== e.player);
      delete r.votes[e.player];
      if (r.voters.every((p) => p in r.votes)) closeVoting(ctx, g);
      else sendVoting(ctx);
    },

    backToLobby(ctx) {
      ctx.state.patch = null;
    },
  },
};

/* ------------------------------------------------------------------ prompts */

function startGame(ctx: Ctx, g: PatchState, game: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  g.players = playingPlayers(s).map((p) => p.id);
  if (g.players.length < PATCH.minPlayers) return finish(ctx, g);
  for (const p of g.players) g.scores[p] ??= 0;
  Object.assign(g, { game, written: {}, sheets: [], turn: 0, jobs: {}, last: {}, reveal: null });
  setPhase(ctx, "patchPrompts", PATCH.promptSeconds);
  sendPrompts(ctx);
}

/** A prompt from the room's pack, for a player who asked for one or ran out of time. */
function dealPrompt(ctx: Ctx, g: PatchState): string {
  const text = drawPrompts(ctx.state.settings.pack, 1, ctx.rng, new Set([...g.dealt, ...Object.values(g.written)]))[0]!;
  g.dealt.push(text);
  return text;
}

/** Writing is over: every player's prompt gets a blank sheet, and the first turn starts. */
function startDrawing(ctx: Ctx, g: PatchState): void {
  g.sheets = g.players.map((author, id) => ({ id, author, prompt: g.written[author] ?? dealPrompt(ctx, g), squares: Array.from({ length: g.cols * g.rows }, () => null) }));
  g.turn = -1;
  nextTurn(ctx, g);
}

/* ------------------------------------------------------------------ drawing turns */

const isFull = (sheet: PatchSheet): boolean => sheet.squares.every((q) => q !== null);
const allDrawn = (g: PatchState): boolean => Object.values(g.jobs).every((j) => j.done);

/** The picture alone: a square is a still drawing, so any animation frames are dropped. */
const still = (d: Drawing): Drawing => ({ fv: 1, bg: d.bg, ops: d.ops, dur: d.dur });

function place(g: PatchState, job: { sheet: number; square: number }, by: PlayerId | null, drawing: Drawing): void {
  const d = still(drawing);
  g.sheets[job.sheet]!.squares[job.square] = { by: isBlankDrawing(d) ? null : by, turn: g.turn, drawing: d };
}

/** Deals this turn's squares, or moves on to the reveal once every sheet is full. */
function nextTurn(ctx: Ctx, g: PatchState): void {
  if (g.sheets.every(isFull)) return startReveal(ctx, g);
  g.turn++;
  const plans = g.sheets.map((sh) => ({ id: sh.id, author: sh.author, drawn: sh.squares.map((q) => (q === null ? undefined : q.by)) }));
  const sheetOf = assignSheets(g.players, plans, g.last, g.turn === 0, ctx.rng);
  g.jobs = {};
  for (const [player, sheet] of Object.entries(sheetOf)) {
    const square = pickSquare(plans[sheet]!.drawn, g.cols, g.rows, ctx.rng);
    if (square !== null) g.jobs[player] = { sheet, square, done: false };
  }
  setPhase(ctx, "patchDraw", g.drawSeconds);
  for (const [conn, player] of Object.entries(ctx.state.conns)) sendTurn(ctx, g, conn, player);
  sendProgress(ctx, g);
}

/** Closes the turn: a square nobody handed in is left blank, and players who keep missing turns while away are taken out. */
function endTurn(ctx: Ctx, g: PatchState): void {
  const s = ctx.state;
  const gone: PlayerId[] = [];
  for (const [id, job] of Object.entries(g.jobs)) {
    g.last[id] = job.sheet;
    if (job.done) continue;
    place(g, job, null, BLANK_DRAWING);
    const p = findPlayer(s, id);
    if (p && !p.connected && ++p.missed >= PATCH.missesBeforeGone) gone.push(id);
  }
  g.jobs = {};
  s.deadline = null;
  s.closeAt = null;
  g.players = g.players.filter((p) => !gone.includes(p));
  for (const id of gone) ctx.emit({ type: "playerRemoved", player: id, reason: "gone" });
  if (g.players.length < PATCH.minPlayers) return finish(ctx, g);
  nextTurn(ctx, g);
}

/* ------------------------------------------------------------------ the reveal */

function startReveal(ctx: Ctx, g: PatchState): void {
  g.reveal = { order: shuffle(g.sheets.map((sh) => sh.id), ctx.rng), index: 0, startAt: 0, voters: [], votes: {}, result: null };
  showSheet(ctx, g, 0);
}

const sheetOnShow = (g: PatchState): PatchSheet => g.sheets[g.reveal!.order[g.reveal!.index]!]!;

/** A sheet's squares in the order they were drawn. */
const drawOrder = (sheet: PatchSheet): number[] =>
  sheet.squares
    .map((q, i) => ({ i, turn: q?.turn ?? 0 }))
    .sort((a, b) => a.turn - b.turn || a.i - b.i)
    .map((x) => x.i);

function showSheet(ctx: Ctx, g: PatchState, index: number): void {
  const r = g.reveal!;
  Object.assign(r, { index, startAt: ctx.now + PATCH.revealLeadMs, voters: [], votes: {}, result: null });
  setPhase(ctx, "patchReveal", null);
  // No countdown shows, so the room moves on right when the last time-lapse has had its moment.
  ctx.state.closeAt = r.startAt + (sheetOnShow(g).squares.length - 1) * PATCH.squareMs + PATCH.lapseMs + PATCH.revealHoldMs;
  for (const conn of Object.keys(ctx.state.conns)) sendSheet(ctx, g, conn);
}

/** Everyone still in the game rates the sheet, bar whoever wrote its prompt. */
function openVoting(ctx: Ctx, g: PatchState): void {
  const r = g.reveal!;
  r.voters = g.players.filter((p) => p !== sheetOnShow(g).author);
  if (r.voters.length === 0) return closeVoting(ctx, g);
  setPhase(ctx, "patchVote", PATCH.voteSeconds);
  sendVoting(ctx);
}

function closeVoting(ctx: Ctx, g: PatchState): void {
  const r = g.reveal!;
  const sheet = sheetOnShow(g);
  const votes = Object.values(r.votes);
  const average = votes.length === 0 ? 0 : Math.round((votes.reduce((a, b) => a + b, 0) / votes.length) * 100) / 100;
  const stars = Array.from({ length: PATCH.maxStars + 1 }, (_, n) => votes.filter((v) => v === n).length);
  const { each, author } = patchPoints(average);
  const points: Record<PlayerId, number> = {};
  for (const q of sheet.squares) if (q?.by) points[q.by] = each;
  points[sheet.author] = (points[sheet.author] ?? 0) + author;
  for (const [p, n] of Object.entries(points)) g.scores[p] = (g.scores[p] ?? 0) + n;
  r.result = { average, stars, points };
  setPhase(ctx, "patchScore", null);
  ctx.broadcast(scoreMessage(g));
}

function finish(ctx: Ctx, g: PatchState): void {
  // The drawings are not needed again.
  g.sheets = [];
  g.reveal = null;
  g.jobs = {};
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

/* ------------------------------------------------------------------ messages */

const scoreLines = (g: PatchState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

const promptsMessage = (g: PatchState, player: PlayerId | null): ServerMessageBody => ({
  type: "patchPrompts",
  game: g.game,
  totalGames: g.games,
  players: g.players,
  done: g.players.filter((p) => p in g.written),
  mine: player === null ? null : (g.written[player] ?? null),
});

/** The neighbouring squares of a job that have something drawn in them, by side. */
function edgesOf(g: PatchState, job: { sheet: number; square: number }): { side: (typeof PATCH_SIDES)[number]; drawing: Drawing }[] {
  const sheet = g.sheets[job.sheet]!;
  const next = patchNeighbours(job.square, g.cols, g.rows);
  return PATCH_SIDES.flatMap((side) => {
    const n = next[side];
    const q = n === undefined ? null : sheet.squares[n];
    return q && !isBlankDrawing(q.drawing) ? [{ side, drawing: q.drawing }] : [];
  });
}

function turnMessage(ctx: Ctx, g: PatchState, player: PlayerId | null): ServerMessageBody {
  const job = player === null ? undefined : g.jobs[player];
  const sheet = job ? g.sheets[job.sheet]! : null;
  return {
    type: "patchTurn",
    game: g.game,
    totalGames: g.games,
    turn: g.turn,
    // A turn per square, and more only if someone left part-way.
    totalTurns: Math.max(g.cols * g.rows, g.turn + 1),
    cols: g.cols,
    rows: g.rows,
    job:
      job && sheet
        ? {
            prompt: sheet.prompt,
            square: job.square,
            filled: sheet.squares.flatMap((q, i) => (q !== null && i !== job.square ? [i] : [])),
            edges: job.done ? [] : edgesOf(g, job).map((e) => e.side),
            done: job.done,
          }
        : null,
    deadline: ctx.state.deadline,
  };
}

/** A connection's turn, then the neighbouring squares it needs (each its own message: drawings are large). */
function sendTurn(ctx: Ctx, g: PatchState, conn: string, player: PlayerId | null): void {
  ctx.send(conn, turnMessage(ctx, g, player));
  const job = player === null ? undefined : g.jobs[player];
  if (!job || job.done) return;
  for (const e of edgesOf(g, job)) ctx.send(conn, { type: "patchEdge", game: g.game, turn: g.turn, side: e.side, drawing: e.drawing });
}

function sendProgress(ctx: Ctx, g: PatchState): void {
  const jobs = Object.values(g.jobs);
  ctx.broadcast({ type: "progress", done: jobs.filter((j) => j.done).length, total: jobs.length });
}

/** The sheet on show, then its squares (each its own message). */
function sendSheet(ctx: Ctx, g: PatchState, conn: string): void {
  const r = g.reveal!;
  const sheet = sheetOnShow(g);
  ctx.send(conn, {
    type: "patchSheet",
    game: g.game,
    totalGames: g.games,
    index: r.index,
    total: r.order.length,
    prompt: sheet.prompt,
    cols: g.cols,
    rows: g.rows,
    order: drawOrder(sheet),
    startAt: r.startAt,
    stepMs: PATCH.squareMs,
  });
  sheet.squares.forEach((q, square) => {
    if (q) ctx.send(conn, { type: "patchSquare", game: g.game, index: r.index, square, drawing: q.drawing });
  });
}

function votingMessage(ctx: Ctx, g: PatchState, player: PlayerId | null): ServerMessageBody {
  const r = g.reveal!;
  return { type: "patchVoting", index: r.index, voters: r.voters, voted: r.voters.filter((p) => p in r.votes), mine: player === null ? null : (r.votes[player] ?? null), deadline: ctx.state.deadline };
}

function scoreMessage(g: PatchState): ServerMessageBody {
  const r = g.reveal!;
  const sheet = sheetOnShow(g);
  const res = r.result!;
  return {
    type: "patchScore",
    game: g.game,
    totalGames: g.games,
    index: r.index,
    total: r.order.length,
    author: sheet.author,
    artists: sheet.squares.map((q) => q?.by ?? null),
    average: res.average,
    stars: res.stars,
    points: Object.entries(res.points).map(([player, points]) => ({ player, points })),
    scores: scoreLines(g),
    next: r.index + 1 < r.order.length ? "sheet" : g.game + 1 < g.games ? "game" : "results",
  };
}

const resultsMessage = (g: PatchState): ServerMessageBody => ({ type: "patchResults", scores: scoreLines(g) });

function each(ctx: Ctx, make: (player: PlayerId | null) => ServerMessageBody): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, make(player));
}
const sendPrompts = (ctx: Ctx): void => each(ctx, (p) => promptsMessage(ctx.state.patch!, p));
const sendVoting = (ctx: Ctx): void => each(ctx, (p) => votingMessage(ctx, ctx.state.patch!, p));

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.patch;
  if (!g) return;
  if (s.phase === "results") return ctx.send(conn, resultsMessage(g));
  if (s.phase === "patchPrompts") return ctx.send(conn, promptsMessage(g, player));
  if (s.phase === "patchDraw") {
    sendTurn(ctx, g, conn, player);
    const jobs = Object.values(g.jobs);
    return ctx.send(conn, { type: "progress", done: jobs.filter((j) => j.done).length, total: jobs.length });
  }
  if (!g.reveal) return;
  sendSheet(ctx, g, conn);
  if (s.phase === "patchVote") ctx.send(conn, votingMessage(ctx, g, player));
  if (s.phase === "patchScore") ctx.send(conn, scoreMessage(g));
}
