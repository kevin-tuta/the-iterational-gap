import type { Award, PlayerId } from "@dtg/protocol";
import { textsMatch } from "../../lib/text/match.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { emptyTally, type GameState, type Tally } from "../../shared/types.js";
import { chainById, setPhase, storySteps } from "../../shared/view.js";

/** Placeholder values, to tune in playtesting. */
export const POINTS = {
  nailed: 10,
  funny: 10,
  cleanHandoff: 15,
  favourite: 30,
} as const;

/**
 * Turns closed votes into points and awards. Listens only to events from voting, so either
 * can change without editing the other. Tie-breaking is still undecided in the design, so
 * tied players share an award and a rank.
 */
export const scoring: Feature = {
  name: "scoring",
  events: {
    storyVotesClosed(ctx, e) {
      const s = ctx.state;
      const game = s.game!;
      const points: Record<PlayerId, number> = {};
      const add = (p: PlayerId | null, n: number) => {
        if (!p || !(p in game.scores)) return;
        game.scores[p] = (game.scores[p] ?? 0) + n;
        points[p] = (points[p] ?? 0) + n;
      };
      if (s.settings.voting !== "none") {
        const chain = chainById(game, game.reveal!.order[e.story]!);
        const steps = storySteps(chain);
        const byId = new Map(steps.map((st) => [st.id, st]));
        for (const v of e.votes) {
          const st = byId.get(v.step);
          if (!st?.author || st.author === v.voter) continue;
          const t = tally(game, st.author);
          if (v.reaction === "nailed") {
            add(st.author, POINTS.nailed);
            if (st.kind === "drawing") t.nailedDrawings++;
            else t.nailedGuesses++;
          } else {
            add(st.author, POINTS.funny);
            t.funny++;
          }
        }
        // Clean handoff: text → drawing → a guess that matches the text.
        for (let i = 1; i + 1 < steps.length; i++) {
          const before = steps[i - 1]!;
          const drawing = steps[i]!;
          const guess = steps[i + 1]!;
          if (drawing.kind !== "drawing" || guess.kind !== "guess" || before.kind === "drawing") continue;
          if (!drawing.drawing?.ops.length) continue;
          if (before.text && guess.text && textsMatch(before.text, guess.text)) {
            add(drawing.author, POINTS.cleanHandoff);
            add(guess.author, POINTS.cleanHandoff);
          }
        }
      }
      ctx.emit({ type: "storyScored", story: e.story, points });
    },

    favouritesClosed(ctx, e) {
      const s = ctx.state;
      const game = s.game!;
      const allSteps = game.chains.flatMap((c) => storySteps(c));
      const counts = new Map<string, number>();
      for (const [voter, stepId] of Object.entries(e.picks)) {
        const st = allSteps.find((x) => x.id === stepId);
        if (!st?.author || st.author === voter) continue;
        counts.set(stepId, (counts.get(stepId) ?? 0) + 1);
        if (st.author in game.scores) {
          game.scores[st.author] = (game.scores[st.author] ?? 0) + POINTS.favourite;
          tally(game, st.author).favourites++;
        }
      }
      announceResults(ctx, counts);
    },
  },
};

function tally(game: GameState, p: PlayerId): Tally {
  return (game.tallies[p] ??= emptyTally());
}

function announceResults(ctx: Ctx, favouriteCounts: Map<string, number>): void {
  const s = ctx.state;
  const game = s.game!;
  const scores = Object.entries(game.scores)
    .map(([player, points]) => ({ player, points }))
    .sort((a, b) => b.points - a.points);
  const awards: { award: Award; players: PlayerId[]; count: number }[] = [];
  if (s.settings.voting !== "none") {
    const best = (award: Award, of: (t: Tally) => number) => {
      let max = 0;
      for (const t of Object.values(game.tallies)) max = Math.max(max, of(t));
      if (max === 0) return;
      const players = Object.entries(game.tallies).filter(([, t]) => of(t) === max).map(([p]) => p);
      awards.push({ award, players, count: max });
    };
    best("bestDerailment", (t) => t.funny);
    best("mostFaithfulArtist", (t) => t.nailedDrawings);
    best("sharpestGuesser", (t) => t.nailedGuesses);
    best("crowdFavourite", (t) => t.favourites);
  }
  setPhase(ctx, "results", null);
  ctx.broadcast({
    type: "results",
    scores,
    awards,
    favourites: [...favouriteCounts.entries()].map(([step, votes]) => ({ step, votes })).sort((a, b) => b.votes - a.votes),
  });
  ctx.emit({ type: "gameOver" });
}
