import { BLANK_DRAWING, LIMITS, storyLength } from "@dtg/protocol";
import { drawPrompts } from "../../lib/prompts/packs.js";
import { freshSchedule, pairKey } from "../../lib/schedule/generate.js";
import { replanGame } from "../../lib/schedule/replan.js";
import { prepareText } from "../../lib/text/sanitize.js";
import type { Ctx, Feature, Sender } from "../../shared/context.js";
import type { ChainState, GameState, StepState } from "../../shared/types.js";
import { emptyTally } from "../../shared/types.js";
import {
  assignedPlayers,
  assignmentOf,
  chainById,
  findPlayer,
  playingPlayers,
  roundKind,
  setPhase,
} from "../../shared/view.js";

/** Rounds missed while disconnected before a player counts as gone for good. */
export const MISSES_BEFORE_GONE = 2;

/**
 * The prompt → draw → guess loop: builds the schedule at game start, opens each round with
 * a server deadline, collects submissions, auto-fills whatever is missing at the deadline,
 * ends rounds early when everyone is done, and covers players who leave for good.
 */
export const rounds: Feature = {
  name: "rounds",
  messages: {
    submitPrompt(ctx, from, msg) {
      const step = acceptStep(ctx, from, msg.round, "prompt");
      if (!step) return;
      const s = ctx.state;
      if (msg.surprise && s.settings.promptSource !== "players") {
        step.text = curatedPrompt(ctx);
        step.curated = true;
      } else {
        step.text = prepareText(msg.text, LIMITS.promptMax, s.settings.familyMode);
        step.curated = false;
        if (!step.text) {
          step.text = curatedPrompt(ctx);
          step.curated = true;
        }
      }
      markSubmitted(ctx, from.player!.id);
    },
    submitDrawing(ctx, from, msg) {
      const step = acceptStep(ctx, from, msg.round, "drawing");
      if (!step) return;
      step.drawing = msg.drawing;
      markSubmitted(ctx, from.player!.id);
    },
    submitGuess(ctx, from, msg) {
      const step = acceptStep(ctx, from, msg.round, "guess");
      if (!step) return;
      step.text = prepareText(msg.text, LIMITS.guessMax, ctx.state.settings.familyMode);
      markSubmitted(ctx, from.player!.id);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "telephone") return;
      const s = ctx.state;
      const players = playingPlayers(s).map((p) => p.id);
      // A story is the prompt plus a drawing and a guess per generation. With more steps than players,
      // people come back to a story (never twice in a row).
      const total = storyLength(s.settings.generations);
      const sched = freshSchedule(players, total, ctx.rng);
      const chains: ChainState[] = [];
      const row0 = sched.rounds[0]!;
      for (const [c, p] of Object.entries(row0)) chains.push({ id: Number(c), originator: p!, startRound: 0, steps: [] });
      const game: GameState = {
        totalRounds: total,
        round: 0,
        roundOpen: false,
        chains,
        plan: sched.rounds.map((r) => ({ ...r }) as Record<string, string | null>),
        active: players,
        usedPairs: [],
        submitted: [],
        pendingJoin: [],
        reveal: null,
        votes: [],
        votedThisStory: [],
        favourites: {},
        scores: Object.fromEntries(players.map((p) => [p, 0])),
        tallies: Object.fromEntries(players.map((p) => [p, emptyTally()])),
        revisit: total > players.length,
        unmasked: [],
      };
      s.game = game;
      ctx.emit({ type: "roundStarting", round: 0 });
    },

    roundStarting(ctx, e) {
      const s = ctx.state;
      const game = s.game!;
      game.round = e.round;
      game.roundOpen = true;
      game.submitted = [];
      const row = game.plan[e.round] ?? {};
      for (const ch of game.chains) {
        if (!(String(ch.id) in row)) continue;
        const author = row[String(ch.id)] ?? null;
        const kind = ch.startRound === e.round ? "prompt" : roundKind(e.round) === "draw" ? "drawing" : "guess";
        const prev = lastAuthor(ch);
        ch.steps.push({
          id: ctx.nextId("s"),
          chain: ch.id,
          round: e.round,
          kind,
          author,
          text: null,
          drawing: null,
          skipped: author === null,
          curated: false,
        });
        if (author !== null && prev !== null) game.usedPairs.push(pairKey(prev, author));
      }
      // Curated-only games skip writing: prompts are dealt instantly.
      if (s.settings.promptSource === "packs") {
        for (const st of currentSteps(game)) {
          if (st.kind === "prompt" && st.author) {
            st.text = curatedPrompt(ctx);
            st.curated = true;
            game.submitted.push(st.author);
          }
        }
      }
      if (e.round === 0 && s.settings.promptSource === "packs") {
        endRound(ctx);
        return;
      }
      const kind = roundKind(e.round);
      const seconds = kind === "prompt" ? s.settings.promptSeconds : kind === "draw" ? s.settings.drawSeconds : s.settings.guessSeconds;
      setPhase(ctx, kind === "prompt" ? "prompts" : kind, seconds);
      broadcastProgress(ctx);
      if (assignedPlayers(game).every((p) => game.submitted.includes(p))) endRound(ctx);
    },

    deadline(ctx) {
      const s = ctx.state;
      if (s.game?.roundOpen) endRound(ctx);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const game = s.game;
      if (!game) return;
      game.pendingJoin = game.pendingJoin.filter((p) => p !== e.player);
      if (!game.active.includes(e.player)) return;
      game.active = game.active.filter((p) => p !== e.player);
      const inRounds = s.phase === "prompts" || s.phase === "draw" || s.phase === "guess";
      if (!inRounds) return;
      if (!game.roundOpen) {
        // Between rounds: the next round has not started yet, so plan it again.
        replanGame(game, game.round + 1, ctx.rng);
        return;
      }
      // Their unfinished step this round is skipped; the next worker gets the previous step.
      const c = assignmentOf(game, e.player);
      if (c !== null && !game.submitted.includes(e.player)) {
        const st = chainById(game, c).steps.at(-1)!;
        if (st.round === game.round && st.author === e.player) {
          if (st.kind === "prompt") {
            st.text = curatedPrompt(ctx);
            st.curated = true;
          } else {
            st.skipped = true;
          }
        }
        game.plan[game.round]![String(c)] = null;
      }
      replanGame(game, game.round + 1, ctx.rng);
      broadcastProgress(ctx);
      if (assignedPlayers(game).every((p) => game.submitted.includes(p))) endRound(ctx);
    },
  },
};

function acceptStep(ctx: Ctx, from: Sender, round: number, kind: StepState["kind"]): StepState | null {
  const s = ctx.state;
  const game = s.game;
  const p = from.player;
  if (!game || !p) {
    ctx.error(from.conn, "wrongPhase", "No game is running");
    return null;
  }
  const expectedPhase = kind === "prompt" ? (s.phase === "prompts" || s.phase === "guess") : s.phase === (kind === "drawing" ? "draw" : "guess");
  if (!expectedPhase || round !== game.round || !game.roundOpen) {
    ctx.error(from.conn, "wrongPhase", "That round is over");
    return null;
  }
  const c = assignmentOf(game, p.id);
  const step = c === null ? undefined : chainById(game, c).steps.at(-1);
  if (!step || step.round !== game.round || step.author !== p.id || step.kind !== kind) {
    ctx.error(from.conn, "notAllowed", "That is not your task");
    return null;
  }
  return step;
}

function markSubmitted(ctx: Ctx, player: string): void {
  const game = ctx.state.game!;
  if (!game.submitted.includes(player)) game.submitted.push(player);
  const p = findPlayer(ctx.state, player);
  if (p) p.missed = 0;
  broadcastProgress(ctx);
  if (assignedPlayers(game).every((x) => game.submitted.includes(x))) endRound(ctx);
}

function broadcastProgress(ctx: Ctx): void {
  const game = ctx.state.game!;
  const assigned = assignedPlayers(game);
  ctx.broadcast({ type: "progress", done: assigned.filter((p) => game.submitted.includes(p)).length, total: assigned.length });
}

function currentSteps(game: GameState): StepState[] {
  return game.chains.flatMap((ch) => ch.steps.filter((st) => st.round === game.round));
}

function lastAuthor(ch: ChainState): string | null {
  for (let i = ch.steps.length - 1; i >= 0; i--) {
    const st = ch.steps[i]!;
    if (!st.skipped && st.author) return st.author;
  }
  return null;
}

function curatedPrompt(ctx: Ctx): string {
  const game = ctx.state.game;
  const used = new Set<string>();
  if (game) for (const ch of game.chains) for (const st of ch.steps) if (st.curated && st.text) used.add(st.text);
  return drawPrompts(ctx.state.settings.pack, 1, ctx.rng, used)[0]!;
}

/** Fills in anything missing, records misses, then moves to the next round or the reveal. */
function endRound(ctx: Ctx): void {
  const s = ctx.state;
  const game = s.game!;
  if (!game.roundOpen) return;
  const round = game.round;
  const gone: string[] = [];
  for (const st of currentSteps(game)) {
    if (st.skipped || !st.author) continue;
    const submitted = game.submitted.includes(st.author);
    if (!submitted) {
      if (st.kind === "prompt") {
        st.text = curatedPrompt(ctx);
        st.curated = true;
      } else if (st.kind === "drawing") st.drawing = BLANK_DRAWING;
      else st.text = "";
      const p = findPlayer(s, st.author);
      if (p && !p.connected) {
        p.missed++;
        if (p.missed >= MISSES_BEFORE_GONE) gone.push(p.id);
      }
    }
  }
  game.roundOpen = false;
  s.closeAt = null;
  s.deadline = null;
  ctx.emit({ type: "roundEnded", round });
  for (const id of gone) ctx.emit({ type: "playerRemoved", player: id, reason: "gone" });
  if (round + 1 < game.totalRounds) ctx.emit({ type: "roundStarting", round: round + 1 });
  else ctx.emit({ type: "roundsComplete" });
}
