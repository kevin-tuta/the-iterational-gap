import { type PlayerId, REVEAL_MIN_SHOW_MS, type ServerMessageBody, type StoryStep } from "@dtg/protocol";
import type { Ctx, Feature } from "../../shared/context.js";
import { shuffle } from "../../shared/rng.js";
import type { GameState, StepState } from "../../shared/types.js";
import { canHost, chainById, setPhase, storySteps } from "../../shared/view.js";

/** Lead time so every device has the story before it starts playing. */
export const STORY_LEAD_MS = 1500;
export const STEP_LEAD_MS = 300;

/**
 * The reveal: each story's full data goes out once with a start timestamp; devices replay it
 * in lockstep. The host or the chain's originator paces it step by step. No authorship is
 * sent until the story is unmasked.
 */
export const reveal: Feature = {
  name: "reveal",
  messages: {
    advanceReveal(ctx, from) {
      const s = ctx.state;
      const game = s.game;
      const r = game?.reveal;
      if (!game || !r || (s.phase !== "reveal" && s.phase !== "unmask")) return ctx.error(from.conn, "wrongPhase", "Nothing to advance");
      const chain = chainById(game, r.order[r.story]!);
      const allowed = canHost(s, from) || (from.player !== null && from.player.id === chain.originator);
      if (!allowed) return ctx.error(from.conn, "notAllowed", "Only the host or this story's starter can move on");
      // Nobody can rush the room: each step (and each unmask) stays up at least REVEAL_MIN_SHOW_MS.
      const shownAt = s.phase === "reveal" ? r.stepAt : (r.unmaskAt ?? 0);
      if (ctx.now < shownAt + REVEAL_MIN_SHOW_MS) return ctx.error(from.conn, "notAllowed", "Give everyone a moment to see it");
      if (s.phase === "reveal") {
        const steps = storySteps(chain);
        if (r.step < steps.length - 1) {
          r.step++;
          r.stepAt = ctx.now + STEP_LEAD_MS;
          ctx.broadcast({ type: "revealStep", story: r.story, step: r.step, at: r.stepAt });
        } else {
          ctx.emit({ type: "storyEnded", story: r.story });
        }
        return;
      }
      // Unmask phase: move on once the authors are out.
      if (!r.unmasked) return ctx.error(from.conn, "wrongPhase", "Still collecting votes");
      if (r.story + 1 < r.order.length) startStory(ctx, r.story + 1);
      else ctx.emit({ type: "revealComplete" });
    },
  },
  events: {
    roundsComplete(ctx) {
      const game = ctx.state.game!;
      const order = shuffle(
        game.chains.filter((c) => storySteps(c).length > 0).map((c) => c.id),
        ctx.rng,
      );
      game.reveal = { order, story: 0, step: 0, startAt: 0, stepAt: 0, collecting: false, unmasked: false };
      if (order.length === 0) ctx.emit({ type: "revealComplete" });
      else startStory(ctx, 0);
    },

    storyScored(ctx, e) {
      const game = ctx.state.game!;
      const r = game.reveal!;
      const chain = chainById(game, r.order[e.story]!);
      const steps = storySteps(chain);
      r.unmasked = true;
      r.unmaskAt = ctx.now;
      for (const st of steps) if (!game.unmasked.includes(st.id)) game.unmasked.push(st.id);
      const count = (id: string, reaction: string) => game.votes.filter((v) => v.step === id && v.reaction === reaction).length;
      const reactions = steps.map((st) => ({
        step: st.id,
        up: count(st.id, "up"),
        down: count(st.id, "down"),
        match: count(st.id, "match"),
        matched: e.matched.includes(st.id),
      }));
      setPhase(ctx, "unmask", null);
      ctx.broadcast({
        type: "unmask",
        story: e.story,
        at: ctx.now,
        authors: steps.map((st) => ({ step: st.id, player: st.author })),
        points: Object.entries(e.points).map(([player, points]) => ({ player, points })),
        reactions,
      });
    },

    playerResumed(ctx, e) {
      // A device that reconnects mid-reveal gets the current story and catches up.
      const game = ctx.state.game;
      const r = game?.reveal;
      if (!game || !r || (ctx.state.phase !== "reveal" && ctx.state.phase !== "unmask")) return;
      ctx.send(e.conn, storyMessage(ctx, game, e.conn));
      if (r.step > 0) ctx.send(e.conn, { type: "revealStep", story: r.story, step: r.step, at: r.stepAt });
    },

    screenJoined(ctx, e) {
      // A big screen that (re)joins mid-reveal gets the current story and catches up.
      const game = ctx.state.game;
      const r = game?.reveal;
      if (!game || !r || (ctx.state.phase !== "reveal" && ctx.state.phase !== "unmask")) return;
      ctx.send(e.conn, storyMessage(ctx, game, e.conn));
      if (r.step > 0) ctx.send(e.conn, { type: "revealStep", story: r.story, step: r.step, at: r.stepAt });
    },
  },
};

function startStory(ctx: Ctx, index: number): void {
  const game = ctx.state.game!;
  const r = game.reveal!;
  r.story = index;
  r.step = 0;
  r.startAt = ctx.now + STORY_LEAD_MS;
  r.stepAt = r.startAt;
  r.collecting = false;
  r.unmasked = false;
  game.votedThisStory = [];
  setPhase(ctx, "reveal", null);
  for (const conn of Object.keys(ctx.state.conns)) ctx.send(conn, storyMessage(ctx, game, conn));
}

function storyMessage(ctx: Ctx, game: GameState, conn: string): ServerMessageBody {
  const r = game.reveal!;
  const chain = chainById(game, r.order[r.story]!);
  const s = ctx.state;
  const player: PlayerId | null = s.conns[conn] ?? null;
  const screen = s.screenConns?.[conn];
  const isOriginator = player !== null && chain.originator === player;
  const hostScreen = screen !== undefined && screen === (s.hostScreen ?? null);
  return {
    type: "story",
    index: r.story,
    total: r.order.length,
    steps: storySteps(chain).map(toStoryStep),
    startAt: r.startAt,
    canAdvance: isOriginator || hostScreen || (player !== null && s.hostId === player),
  };
}

function toStoryStep(st: StepState): StoryStep {
  if (st.kind === "drawing") return { id: st.id, kind: "drawing", drawing: st.drawing ?? { fv: 1, bg: "#ffffff", ops: [], dur: 0 } };
  return { id: st.id, kind: st.kind, text: st.text ?? "" };
}
