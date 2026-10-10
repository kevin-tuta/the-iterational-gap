import { votingHasFavourite, votingHasReactions } from "@dtg/protocol";
import type { Ctx, Feature } from "../../shared/context.js";
import type { VoteRecord } from "../../shared/types.js";
import { chainById, matchInfo, setPhase, storySteps } from "../../shared/view.js";

/** How long the room waits for each device's batched story votes. */
export const VOTE_COLLECT_SECONDS = 6;
export const FAVOURITE_SECONDS = 40;

/**
 * Story votes (thumbs up or down on any step, "match" on a guess) and the final favourite vote.
 *
 * Mock votes: every device shows voting controls on every step, including the player's own,
 * and sends those votes like any other. The server discards a vote on your own step here, and
 * nowhere else; the client never knows, so there is no different code path or timing.
 * Progress counts include mock votes.
 */
export const voting: Feature = {
  name: "voting",
  messages: {
    storyVotes(ctx, from, msg) {
      const s = ctx.state;
      const game = s.game;
      const r = game?.reveal;
      const voter = from.player;
      if (!game || !r || !voter || s.phase !== "unmask" || !r.collecting || msg.story !== r.story) return;
      if (voter.status !== "playing" || game.votedThisStory.includes(voter.id)) return;
      const chain = chainById(game, r.order[r.story]!);
      const list = storySteps(chain);
      const index = new Map(list.map((st, i) => [st.id, i]));
      const thumbed = new Set<string>();
      const matched = new Set<string>();
      for (const v of msg.votes) {
        const i = index.get(v.step);
        if (i === undefined) continue;
        const st = list[i]!;
        if (v.reaction === "match") {
          // Only a guess that follows a drawing, once per voter; the drawer and the guesser are mock votes.
          const info = matchInfo(list, i);
          if (!info || matched.has(v.step)) continue;
          matched.add(v.step);
          if (st.author === voter.id || info.drawer === voter.id) continue;
        } else {
          // One thumb per step: the first one counts.
          if (thumbed.has(v.step)) continue;
          thumbed.add(v.step);
          if (st.author === voter.id) continue; // mock vote: accepted, then discarded
        }
        game.votes.push({ story: r.story, voter: voter.id, step: v.step, reaction: v.reaction });
      }
      game.votedThisStory.push(voter.id);
      const eligible = eligibleVoters(ctx);
      ctx.broadcast({ type: "progress", done: game.votedThisStory.length, total: eligible.length });
      if (eligible.every((id) => game.votedThisStory.includes(id))) closeStoryVotes(ctx);
    },

    favouriteVote(ctx, from, msg) {
      const s = ctx.state;
      const game = s.game;
      const voter = from.player;
      if (!game || !voter || s.phase !== "favourite" || voter.status !== "playing") return;
      const step = game.chains.flatMap((c) => storySteps(c)).find((st) => st.id === msg.step);
      if (!step || step.author === voter.id || step.author === null) return ctx.error(from.conn, "notAllowed", "You can't pick that one");
      game.favourites[voter.id] = msg.step;
      const eligible = eligibleVoters(ctx);
      const done = eligible.filter((id) => id in game.favourites).length;
      ctx.broadcast({ type: "progress", done, total: eligible.length });
      if (done === eligible.length) closeFavourites(ctx);
    },
  },

  events: {
    storyEnded(ctx, e) {
      const s = ctx.state;
      const r = s.game!.reveal!;
      if (votingHasReactions(s.settings.voting)) {
        r.collecting = true;
        setPhase(ctx, "unmask", VOTE_COLLECT_SECONDS);
        ctx.broadcast({ type: "progress", done: 0, total: eligibleVoters(ctx).length });
      } else {
        ctx.emit({ type: "storyVotesClosed", story: e.story, votes: [], voters: [] });
      }
    },

    deadline(ctx) {
      const s = ctx.state;
      if (s.phase === "unmask" && s.game?.reveal?.collecting) closeStoryVotes(ctx);
      else if (s.phase === "favourite") closeFavourites(ctx);
    },

    playerDisconnected(ctx) {
      // Don't wait for someone who has gone away.
      const s = ctx.state;
      const game = s.game;
      if (!game) return;
      const eligible = eligibleVoters(ctx);
      if (s.phase === "unmask" && game.reveal?.collecting && eligible.every((id) => game.votedThisStory.includes(id))) closeStoryVotes(ctx);
      if (s.phase === "favourite" && eligible.every((id) => id in game.favourites)) closeFavourites(ctx);
    },

    revealComplete(ctx) {
      const s = ctx.state;
      if (votingHasFavourite(s.settings.voting)) {
        s.game!.favourites = {};
        setPhase(ctx, "favourite", FAVOURITE_SECONDS);
      } else {
        ctx.emit({ type: "favouritesClosed", picks: {} });
      }
    },
  },
};

function eligibleVoters(ctx: Ctx): string[] {
  return ctx.state.players.filter((p) => p.status === "playing" && p.connected).map((p) => p.id);
}

function closeStoryVotes(ctx: Ctx): void {
  const game = ctx.state.game!;
  const r = game.reveal!;
  if (!r.collecting) return;
  r.collecting = false;
  ctx.state.closeAt = null;
  ctx.state.deadline = null;
  const votes: VoteRecord[] = game.votes.filter((v) => v.story === r.story);
  ctx.emit({ type: "storyVotesClosed", story: r.story, votes, voters: [...game.votedThisStory] });
}

function closeFavourites(ctx: Ctx): void {
  const s = ctx.state;
  if (s.phase !== "favourite") return;
  // Leave the favourite phase at once so nothing can close it twice; scoring announces results.
  s.phase = "results";
  s.closeAt = null;
  s.deadline = null;
  ctx.emit({ type: "favouritesClosed", picks: { ...s.game!.favourites } });
}
