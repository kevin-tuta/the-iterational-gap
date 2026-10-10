import { replanGame } from "../../lib/schedule/replan.js";
import type { Feature } from "../../shared/context.js";
import { emptyTally } from "../../shared/types.js";
import { findPlayer, roundKind } from "../../shared/view.js";

/**
 * Late joiners wait until the next guessing round, write a prompt while everyone else
 * guesses (both are text steps, so the timing lines up), and that prompt starts a new chain
 * that someone picks up in the next drawing round. Must be registered before `rounds` so the
 * joiner is in the plan before the round's steps are created.
 */
export const lateJoin: Feature = {
  name: "lateJoin",
  events: {
    playerJoined(ctx, e) {
      const game = ctx.state.game;
      if (!e.midGame || !game) return;
      const inRounds = ctx.state.phase === "prompts" || ctx.state.phase === "draw" || ctx.state.phase === "guess";
      if (inRounds && !game.pendingJoin.includes(e.player)) game.pendingJoin.push(e.player);
    },

    roundStarting(ctx, e) {
      const s = ctx.state;
      const game = s.game!;
      if (game.pendingJoin.length === 0) return;
      // Enter only on a guessing round that leaves room for at least one drawing.
      if (roundKind(e.round) !== "guess" || e.round > game.totalRounds - 2) return;
      const joiners = game.pendingJoin.filter((id) => findPlayer(s, id)?.status === "waiting");
      game.pendingJoin = [];
      if (joiners.length === 0) return;
      const row = (game.plan[e.round] ??= {});
      let nextChain = Math.max(...game.chains.map((c) => c.id)) + 1;
      for (const id of joiners) {
        const p = findPlayer(s, id)!;
        p.status = "playing";
        game.active.push(id);
        game.scores[id] ??= 0;
        game.tallies[id] ??= emptyTally();
        const chain = { id: nextChain++, originator: id, startRound: e.round, steps: [] };
        game.chains.push(chain);
        row[String(chain.id)] = id;
      }
      replanGame(game, e.round + 1, ctx.rng);
    },
  },
};
