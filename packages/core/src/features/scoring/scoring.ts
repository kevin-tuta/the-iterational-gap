import type { Award, PlayerId, StepId } from "@dtg/protocol";
import type { Ctx, Feature } from "../../shared/context.js";
import { emptyTally, type GameState, type Tally } from "../../shared/types.js";
import { chainById, matchInfo, setPhase, storySteps } from "../../shared/view.js";

/** Points, simple enough to explain at the table. */
export const POINTS = {
  /** Each thumbs up on your step. */
  up: 1,
  /** Each thumbs down on your step. */
  down: -1,
  /** To both the drawer and the guesser when the room votes the guess a match. */
  match: 2,
  /** Each favourite vote (when the host turns the favourite vote on). */
  favourite: 2,
} as const;

/**
 * Turns closed votes into points and awards. Listens only to events from voting, so either can change
 * without editing the other. Thumbs go to the step's author. A guess right after a drawing is a match when
 * more than half of the story's voters (not counting the drawer and the guesser) said so; people judge,
 * so typos and different wording are fine. Scores run for the whole game and start again with the next one.
 * Tied players share an award and a rank.
 */
export const scoring: Feature = {
  name: "scoring",
  events: {
    storyVotesClosed(ctx, e) {
      const s = ctx.state;
      const game = s.game!;
      const points: Record<PlayerId, number> = {};
      const matched: StepId[] = [];
      const add = (p: PlayerId | null, n: number) => {
        if (!p || !(p in game.scores)) return;
        game.scores[p] = (game.scores[p] ?? 0) + n;
        points[p] = (points[p] ?? 0) + n;
      };
      if (s.settings.voting !== "none") {
        const steps = storySteps(chainById(game, game.reveal!.order[e.story]!));
        const byId = new Map(steps.map((st) => [st.id, st]));
        for (const v of e.votes) {
          const st = byId.get(v.step);
          if (!st?.author || st.author === v.voter || v.reaction === "match") continue;
          if (v.reaction === "up") {
            add(st.author, POINTS.up);
            tally(game, st.author).up++;
          } else {
            add(st.author, POINTS.down);
            tally(game, st.author).down++;
          }
        }
        steps.forEach((st, i) => {
          const info = matchInfo(steps, i);
          if (!info || !st.author) return;
          const judges = e.voters.filter((p) => p !== st.author && p !== info.drawer);
          const yes = e.votes.filter((v) => v.step === st.id && v.reaction === "match" && judges.includes(v.voter)).length;
          if (judges.length === 0 || yes * 2 <= judges.length) return;
          matched.push(st.id);
          add(st.author, POINTS.match);
          add(info.drawer, POINTS.match);
          tally(game, st.author).matchedGuesses++;
          if (info.drawer) tally(game, info.drawer).matchedDrawings++;
        });
      }
      ctx.emit({ type: "storyScored", story: e.story, points, matched });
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
    best("mostLiked", (t) => t.up);
    best("bestArtist", (t) => t.matchedDrawings);
    best("bestGuesser", (t) => t.matchedGuesses);
    best("crowdFavourite", (t) => t.favourites);
    best("mostBooed", (t) => t.down);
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
