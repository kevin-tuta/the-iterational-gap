import { DEFAULT_SETTINGS, MIND, mindLevels, mindLives, mindReward, type MindEvent, type PlayerId, type ServerMessageBody } from "@dtg/protocol";
import type { Ctx, Feature } from "../../shared/context.js";
import { shuffle } from "../../shared/rng.js";
import type { MindState } from "../../shared/types.js";
import { canHost, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * In Sync (the card game The Mind, under a working name). Everyone holds numbered cards, a card more each
 * level, and the room must play every card in rising order without saying or signalling what anyone holds.
 * Playing a card while someone else holds a lower one is a mistake: the room loses a life, and every lower
 * card is thrown out for all to see.
 *
 * It is the one game here where a fraction of a second matters, so plays are timed from when they were
 * tapped, not from when they arrived:
 *  - a play carries the device's synced clock time, trusted up to `MIND.backMs` back;
 *  - a play with nothing lower out there is right whatever the timing, and goes down at once;
 *  - a play with something lower out there waits. If the lower cards are played within the grace the host
 *    has set (two cards slapped down together), they go under it and nothing is lost. Otherwise it is a
 *    mistake once every earlier tap has had time to arrive.
 */
export const mind: Feature = {
  name: "mind",
  messages: {
    mindPlay(ctx, from, msg) {
      const s = ctx.state;
      const g = s.mind;
      if (!g || s.phase !== "mind" || msg.level !== g.level) return ctx.error(from.conn, "wrongPhase", "That level is over");
      const id = from.player?.id;
      const hand = id ? g.hands[id] : undefined;
      if (!id || !hand || hand.length === 0) return ctx.error(from.conn, "notAllowed", "You have no cards to play");
      // Taps during the pause after a deal or a mistake, and a second tap while the first is being settled, do nothing.
      if (ctx.now < g.pausedUntil || g.pending.some((p) => p.player === id)) return;
      const stamp = Math.max(ctx.now - MIND.backMs, Math.min(ctx.now, msg.at ?? ctx.now));
      g.pending.push({ player: id, card: hand[0]!, stamp });
      settle(ctx, g);
    },

    mindStar(ctx, from, msg) {
      const s = ctx.state;
      const g = s.mind;
      if (!g || s.phase !== "mind") return ctx.error(from.conn, "wrongPhase", "No level is being played");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this game");
      if (g.stars <= 0) return ctx.error(from.conn, "notAllowed", "There are no throwing stars left");
      g.starVotes = g.starVotes.filter((p) => p !== id);
      if (msg.on) g.starVotes.push(id);
      if (!useStarIfAgreed(ctx, g)) sendState(ctx, g);
    },

    mindNext(ctx, from) {
      const s = ctx.state;
      const g = s.mind;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can deal the next level");
      if (!g || s.phase !== "mindLevel") return ctx.error(from.conn, "wrongPhase", "The level is not over yet");
      deal(ctx, g, g.level + 1);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "mind") return;
      const players = playingPlayers(ctx.state).length;
      const g: MindState = {
        level: 1,
        levels: mindLevels(players),
        lives: mindLives(players),
        stars: MIND.startStars,
        graceMs: ctx.state.settings.mindGraceMs ?? DEFAULT_SETTINGS.mindGraceMs,
        players: [],
        hands: {},
        pile: [],
        pending: [],
        starVotes: [],
        pausedUntil: 0,
        seq: 0,
        last: null,
        mistakes: 0,
        over: null,
      };
      ctx.state.mind = g;
      deal(ctx, g, 1);
    },

    deadline(ctx) {
      const g = ctx.state.mind;
      if (g && ctx.state.phase === "mind") settle(ctx, g);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-level watches it and is dealt in at the next one.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.mind;
      if (!g || !g.players.includes(e.player)) return;
      const cards = g.hands[e.player] ?? [];
      g.players = g.players.filter((p) => p !== e.player);
      delete g.hands[e.player];
      g.pending = g.pending.filter((p) => p.player !== e.player);
      g.starVotes = g.starVotes.filter((p) => p !== e.player);
      if (s.phase !== "mind" && s.phase !== "mindLevel") return;
      if (g.players.length < MIND.minPlayers) return finish(ctx, g, false);
      if (s.phase !== "mind") return;
      // Their cards are out of the game, face up.
      note(ctx, g, { kind: "left", by: e.player, card: null, caught: cards.length > 0 ? [{ player: e.player, cards }] : [] });
      if (levelDone(ctx, g) || useStarIfAgreed(ctx, g)) return;
      settle(ctx, g);
    },

    backToLobby(ctx) {
      ctx.state.mind = null;
    },
  },
};

function note(ctx: Ctx, g: MindState, e: Omit<MindEvent, "id" | "at">): void {
  g.last = { id: ++g.seq, at: ctx.now, ...e };
}

/** Deals a level: late joiners come in, everyone gets `level` cards from a fresh shuffle, and play opens after a breath. */
function deal(ctx: Ctx, g: MindState, level: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  // More people than the game seats (they joined late): the first eight play.
  g.players = playingPlayers(s).map((p) => p.id).slice(0, MIND.maxPlayers);
  if (g.players.length < MIND.minPlayers) return finish(ctx, g, false);
  const deck = shuffle(Array.from({ length: MIND.cards }, (_, i) => i + 1), ctx.rng);
  g.level = level;
  g.hands = Object.fromEntries(g.players.map((p) => [p, deck.splice(0, level).sort((a, b) => a - b)]));
  g.pile = [];
  g.pending = [];
  g.starVotes = [];
  g.pausedUntil = ctx.now + MIND.dealPauseMs;
  note(ctx, g, { kind: "deal", by: null, card: null, caught: [] });
  setPhase(ctx, "mind", null);
  for (const p of g.players) sendHand(ctx, g, p);
  sendState(ctx, g);
}

/** The cards lower than `card` that other players hold, with when each was played if it has been. */
function lowerOut(g: MindState, card: number, by: PlayerId): { player: PlayerId; card: number; stamp: number | null }[] {
  const out: { player: PlayerId; card: number; stamp: number | null }[] = [];
  for (const p of g.players) {
    if (p === by) continue;
    const played = g.pending.find((x) => x.player === p);
    for (const c of g.hands[p] ?? []) if (c < card) out.push({ player: p, card: c, stamp: played?.card === c ? played.stamp : null });
  }
  return out;
}

/**
 * Works through the plays waiting to be settled: puts down every one that is safe, calls a mistake on one
 * that can no longer be right, and sets the room's clock for the next one that needs waiting on.
 */
function settle(ctx: Ctx, g: MindState): void {
  const s = ctx.state;
  const hold = g.graceMs + MIND.backMs;
  const touched = new Set<PlayerId>();
  for (;;) {
    // A mistake first: a play with a lower card out there that was tapped too long after it, or not at all in time.
    const wrong = [...g.pending]
      .sort((a, b) => a.stamp - b.stamp)
      .find((p) => {
        const lower = lowerOut(g, p.card, p.player);
        return lower.some((l) => l.stamp !== null && l.stamp > p.stamp + g.graceMs) || (ctx.now >= p.stamp + hold && lower.some((l) => l.stamp === null));
      });
    if (wrong) {
      mistake(ctx, g, wrong, touched);
      if (s.phase !== "mind") return;
      break;
    }
    // Then the lowest card waiting, if nothing lower is out there.
    const next = [...g.pending].sort((a, b) => a.card - b.card)[0];
    if (!next || lowerOut(g, next.card, next.player).length > 0) break;
    g.pending = g.pending.filter((p) => p !== next);
    g.hands[next.player] = (g.hands[next.player] ?? []).filter((c) => c !== next.card);
    g.pile.push({ card: next.card, player: next.player });
    touched.add(next.player);
    note(ctx, g, { kind: "play", by: next.player, card: next.card, caught: [] });
    if (levelDone(ctx, g)) return;
  }
  // No countdown shows in this game, so the room's one clock is free to wake it when the next waiting play runs out of time.
  s.closeAt = g.pending.length === 0 ? null : Math.min(...g.pending.map((p) => p.stamp + hold));
  for (const p of touched) sendHand(ctx, g, p);
  sendState(ctx, g);
}

/** A card went down with lower cards still out: a life is lost, the lower cards are thrown out, and play stops for a moment. */
function mistake(ctx: Ctx, g: MindState, play: MindState["pending"][number], touched: Set<PlayerId>): void {
  const caught: { player: PlayerId; cards: number[] }[] = [];
  for (const p of g.players) {
    if (p === play.player) continue;
    const lower = (g.hands[p] ?? []).filter((c) => c < play.card);
    if (lower.length === 0) continue;
    caught.push({ player: p, cards: lower });
    g.hands[p] = g.hands[p]!.filter((c) => c >= play.card);
    touched.add(p);
  }
  g.hands[play.player] = (g.hands[play.player] ?? []).filter((c) => c !== play.card);
  touched.add(play.player);
  g.pile.push({ card: play.card, player: play.player });
  // Anything else tapped in that instant goes back to its hand.
  g.pending = [];
  g.starVotes = [];
  g.lives -= 1;
  g.mistakes += 1;
  g.pausedUntil = ctx.now + MIND.pauseMs;
  note(ctx, g, { kind: "mistake", by: play.player, card: play.card, caught });
  if (g.lives <= 0) return finish(ctx, g, false);
  levelDone(ctx, g);
}

/** A throwing star is used once everyone still holding cards wants it: each of them throws out their lowest card. */
function useStarIfAgreed(ctx: Ctx, g: MindState): boolean {
  const holding = g.players.filter((p) => (g.hands[p]?.length ?? 0) > 0);
  if (g.stars <= 0 || holding.length === 0 || !holding.every((p) => g.starVotes.includes(p))) return false;
  const caught = holding.map((p) => ({ player: p, cards: [g.hands[p]!.shift()!] }));
  g.stars -= 1;
  g.starVotes = [];
  g.pending = [];
  ctx.state.closeAt = null;
  note(ctx, g, { kind: "star", by: null, card: null, caught });
  if (levelDone(ctx, g)) return true;
  for (const p of holding) sendHand(ctx, g, p);
  sendState(ctx, g);
  return true;
}

/** Ends the level once every hand is empty: its reward, then the next level or the win. Returns whether it ended. */
function levelDone(ctx: Ctx, g: MindState): boolean {
  if (ctx.state.phase !== "mind" || g.players.some((p) => (g.hands[p]?.length ?? 0) > 0)) return false;
  ctx.state.closeAt = null;
  g.pending = [];
  if (g.level >= g.levels) {
    finish(ctx, g, true);
    return true;
  }
  const reward = mindReward(g.level);
  if (reward === "star") g.stars = Math.min(MIND.maxStars, g.stars + 1);
  if (reward === "life") g.lives = Math.min(MIND.maxLives, g.lives + 1);
  g.reward = reward;
  setPhase(ctx, "mindLevel", null);
  for (const p of g.players) sendHand(ctx, g, p);
  // The table as it finished, then the level's result.
  sendState(ctx, g);
  ctx.broadcast(levelMessage(g));
  return true;
}

function finish(ctx: Ctx, g: MindState, won: boolean): void {
  g.over = { won };
  g.pending = [];
  ctx.state.closeAt = null;
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

/* ------------------------------------------------------------------ messages */

const stateMessage = (g: MindState): ServerMessageBody => ({
  type: "mindState",
  level: g.level,
  levels: g.levels,
  lives: g.lives,
  stars: g.stars,
  players: g.players.map((p) => ({ player: p, cards: g.hands[p]?.length ?? 0 })),
  pile: g.pile.slice(-MIND.pileShown),
  played: g.pile.length,
  starVotes: g.starVotes,
  pausedUntil: g.pausedUntil,
  last: g.last,
});

const levelMessage = (g: MindState): ServerMessageBody => ({ type: "mindLevel", level: g.level, levels: g.levels, lives: g.lives, stars: g.stars, reward: g.reward ?? null });

const resultsMessage = (g: MindState): ServerMessageBody => ({
  type: "mindResults",
  won: g.over?.won ?? false,
  level: g.level,
  levels: g.levels,
  lives: Math.max(0, g.lives),
  stars: g.stars,
  mistakes: g.mistakes,
  last: g.last,
});

const sendState = (ctx: Ctx, g: MindState): void => ctx.broadcast(stateMessage(g));
const sendHand = (ctx: Ctx, g: MindState, player: PlayerId): void => ctx.toPlayer(player, { type: "mindHand", level: g.level, cards: g.hands[player] ?? [] });

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.mind;
  if (!g) return;
  if (s.phase === "results") return ctx.send(conn, resultsMessage(g));
  if (s.phase !== "mind" && s.phase !== "mindLevel") return;
  if (player !== null && g.players.includes(player)) ctx.send(conn, { type: "mindHand", level: g.level, cards: g.hands[player] ?? [] });
  ctx.send(conn, stateMessage(g));
  if (s.phase === "mindLevel") ctx.send(conn, levelMessage(g));
}
