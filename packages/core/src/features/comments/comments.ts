import { EMOJI, LIMITS } from "@dtg/protocol";
import { prepareText } from "../../lib/text/sanitize.js";
import type { Feature } from "../../shared/context.js";
import type { EmojiCounts } from "../../shared/types.js";

/**
 * The live comment log and quick-reaction emoji. Comments are named; a player who comments on
 * their own step outs themselves — the system never does it for them. Each comment costs a room
 * wake-up, hence the per-player rate limit and length cap; emoji arrive pre-batched.
 */
export const comments: Feature = {
  name: "comments",
  messages: {
    comment(ctx, from, msg) {
      const p = from.player;
      if (!p || p.status === "left") return ctx.error(from.conn, "notAllowed", "Join the room to comment");
      if (ctx.now - p.lastCommentAt < LIMITS.commentGapMs) return ctx.error(from.conn, "rateLimited", "Slow down a little");
      const text = prepareText(msg.text, LIMITS.commentMax, ctx.state.settings.familyMode);
      if (!text) return;
      p.lastCommentAt = ctx.now;
      ctx.broadcast({ type: "commentPosted", from: p.id, name: p.name, text, at: ctx.now });
    },

    reactions(ctx, from, msg) {
      const p = from.player;
      if (!p || p.status === "left") return;
      if (ctx.now - p.lastReactionAt < LIMITS.reactionGapMs) return;
      p.lastReactionAt = ctx.now;
      const counts: EmojiCounts = {};
      let any = false;
      for (const e of EMOJI) {
        const n = msg.counts[e];
        if (n) {
          counts[e] = Math.min(n, 20);
          any = true;
        }
      }
      if (any) ctx.broadcast({ type: "reactionsPosted", counts });
    },
  },
};
