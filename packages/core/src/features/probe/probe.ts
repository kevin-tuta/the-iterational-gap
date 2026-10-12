import { PROBE, PROBE_DOT, probeCards, probeRackProblem, probeSlotValue, type PlayerId, type ProbeEvent, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { containsBlocked } from "../../lib/text/filter.js";
import { isWord } from "../../lib/words/dictionary.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { pick } from "../../shared/rng.js";
import type { ProbeRack, ProbeState, RoomState } from "../../shared/types.js";
import { findPlayer, playingPlayers, setPhase } from "../../shared/view.js";

/**
 * Letter Probe. Everyone hides a word on a rack of face-down cards, padded with blank "dots" at either
 * end if they like, to hide its length. On your turn you ask one opponent for a letter. If they have it,
 * one such card is turned face up (its holder chooses which, when there are several), you score that
 * slot's value and ask again; a miss ends the turn. Anyone may guess a whole word at any time while it
 * still has enough cards hidden. Once only one word has cards face down, the others get a last few turns
 * at it; whatever it still hides then is its owner's.
 *
 * The room knows every word, so it answers each question itself: nobody can answer wrongly by mistake.
 */
export const probe: Feature = {
  name: "probe",
  messages: {
    probeWord(ctx, from, msg) {
      const s = ctx.state;
      const g = s.probe;
      if (!g || s.phase !== "probeWords") return ctx.error(from.conn, "wrongPhase", "Words are chosen before the game starts");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this game");
      const word = msg.word.trim().toUpperCase();
      const problem = probeRackProblem(word, msg.before, msg.after);
      if (problem === "letters" || problem === "length") return ctx.error(from.conn, "notAllowed", `A word has ${PROBE.minWord} to ${PROBE.maxWord} letters, and letters only`);
      if (problem) return ctx.error(from.conn, "notAllowed", `Up to ${PROBE.maxDots} dots, and no more than ${PROBE.slots} cards in all`);
      if (!isWord(word)) return ctx.error(from.conn, "notAllowed", `${word} isn't in the word list`);
      if (s.settings.familyMode && containsBlocked(word)) return ctx.error(from.conn, "notAllowed", "Try a different word");
      g.chosen[id] = { word, before: msg.before, after: msg.after };
      if (g.players.every((p) => p in g.chosen)) startPlay(ctx, g);
      else sendSetup(ctx, g);
    },

    probeAsk(ctx, from, msg) {
      const g = playing(ctx.state);
      if (!g) return ctx.error(from.conn, "wrongPhase", "No game is being played");
      const id = from.player?.id;
      if (!id || g.turn !== id) return ctx.error(from.conn, "notAllowed", "It isn't your turn");
      if (g.pending) return ctx.error(from.conn, "notAllowed", "Wait for the card to be turned over");
      const rack = msg.target === id ? undefined : g.racks[msg.target];
      if (!rack || hiddenSlots(rack).length === 0) return ctx.error(from.conn, "notAllowed", "Ask a player who still has cards face down");
      (g.asked[msg.target] ??= []).push(msg.letter);
      const slots = hiddenSlots(rack).filter((i) => rack.cards[i] === msg.letter);
      if (slots.length === 0) {
        const missed = ((g.missed ??= {})[msg.target] ??= []);
        if (!missed.includes(msg.letter)) missed.push(msg.letter);
        const cost = msg.letter === PROBE_DOT ? PROBE.points.dotWrong : 0;
        g.scores[id] = (g.scores[id] ?? 0) - cost;
        note(g, { kind: cost > 0 ? "dotMiss" : "miss", by: id, target: msg.target, text: msg.letter, points: cost > 0 ? -cost : 0 });
        return endTurn(ctx, g);
      }
      // Several of them: the holder chooses which to turn over. A bot, or a player who isn't there, isn't waited for.
      const holder = findPlayer(ctx.state, msg.target);
      if (slots.length > 1 && holder && !holder.bot && holder.connected) {
        g.pending = { asker: id, target: msg.target, letter: msg.letter, slots };
        setDeadline(ctx, PROBE.chooseSeconds);
        return sendState(ctx, g);
      }
      expose(ctx, g, id, msg.target, msg.letter, cheapest(slots));
    },

    probeExpose(ctx, from, msg) {
      const g = playing(ctx.state);
      const p = g?.pending;
      if (!g || !p) return ctx.error(from.conn, "wrongPhase", "There is no card to choose");
      if (from.player?.id !== p.target || !p.slots.includes(msg.slot)) return ctx.error(from.conn, "notAllowed", "Choose one of the cards asked for");
      g.pending = null;
      expose(ctx, g, p.asker, p.target, p.letter, msg.slot);
    },

    probeGuess(ctx, from, msg) {
      const g = playing(ctx.state);
      if (!g) return ctx.error(from.conn, "wrongPhase", "No game is being played");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this game");
      const rack = msg.target === id ? undefined : g.racks[msg.target];
      if (!rack) return ctx.error(from.conn, "notAllowed", "Guess another player's word");
      const hidden = hiddenSlots(rack);
      if (hidden.length < PROBE.guessMinHidden) return ctx.error(from.conn, "notAllowed", `A word can be guessed only while ${PROBE.guessMinHidden} or more of its cards are face down`);
      const word = msg.word.trim().toUpperCase();
      if (!/^[A-Z]+$/.test(word)) return ctx.error(from.conn, "badMessage", "A guess is a word");
      if (word !== rack.word) {
        g.scores[id] = (g.scores[id] ?? 0) - PROBE.points.wordWrong;
        note(g, { kind: "guessWrong", by: id, target: msg.target, text: word, points: -PROBE.points.wordWrong });
        return sendState(ctx, g);
      }
      // Right: the whole rack is turned over, and every card that was face down counts.
      const points = PROBE.points.wordRight + hidden.reduce((sum, i) => sum + probeSlotValue(i), 0);
      rack.up = rack.up.map(() => true);
      g.scores[id] = (g.scores[id] ?? 0) + points;
      note(g, { kind: "guessRight", by: id, target: msg.target, text: word, points });
      // A card of this rack that was waiting to be chosen is face up now anyway.
      if (g.pending?.target === msg.target) {
        g.pending = null;
        setDeadline(ctx, PROBE.turnSeconds);
      }
      carryOn(ctx, g);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "probe") return;
      const s = ctx.state;
      const players = playingPlayers(s).map((p) => p.id);
      s.probe = { players, chosen: {}, racks: {}, scores: Object.fromEntries(players.map((p) => [p, 0])), turn: null, pending: null, final: null, last: null, seq: 0, asked: {}, missed: {}, hideAsked: s.settings.probeHideAsked ?? false, over: null };
      setPhase(ctx, "probeWords", PROBE.wordSeconds);
      sendSetup(ctx, s.probe);
    },

    deadline(ctx) {
      const s = ctx.state;
      const g = s.probe;
      if (!g || g.over) return;
      if (s.phase === "probeWords") {
        // Anyone who hasn't chosen is given a word.
        for (const p of g.players) g.chosen[p] ??= { word: pick(SPARE_WORDS, ctx.rng), before: 0, after: 0 };
        return startPlay(ctx, g);
      }
      if (s.phase !== "probe") return;
      const p = g.pending;
      if (p) {
        g.pending = null;
        return expose(ctx, g, p.asker, p.target, p.letter, cheapest(p.slots));
      }
      if (g.turn) note(g, { kind: "timeout", by: g.turn, target: null, text: null, points: 0 });
      endTurn(ctx, g);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-game watches this one and plays the next.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.probe;
      if (!g || g.over || !g.players.includes(e.player)) return;
      const next = after(g, e.player);
      g.players = g.players.filter((p) => p !== e.player);
      delete g.chosen[e.player];
      if (s.phase === "probeWords") {
        if (g.players.length < PROBE.minPlayers) return finish(ctx, g);
        if (g.players.every((p) => p in g.chosen)) return startPlay(ctx, g);
        return sendSetup(ctx, g);
      }
      // Their word leaves the game with them: nobody scores it.
      delete g.racks[e.player];
      if (g.final) delete g.final.left[e.player];
      note(g, { kind: "left", by: e.player, target: null, text: null, points: 0 });
      if (g.pending && (g.pending.asker === e.player || g.pending.target === e.player)) {
        g.pending = null;
        setDeadline(ctx, PROBE.turnSeconds);
      }
      if (g.players.length < PROBE.minPlayers) return finish(ctx, g);
      if (g.turn === e.player) {
        g.turn = null;
        return takeTurn(ctx, g, next);
      }
      carryOn(ctx, g);
    },

    backToLobby(ctx) {
      ctx.state.probe = null;
    },
  },
};

/** Words for players who run out of time choosing one. */
export const SPARE_WORDS: readonly string[] = ["LANTERN", "PUZZLE", "HARBOR", "WINDOW", "GARDEN", "ROCKET", "BLANKET", "CASTLE", "MARBLE", "THUNDER", "PEPPER", "JUNGLE"];

/** The game while it is being played, or null (no game, words still being chosen, or it is over). */
function playing(state: RoomState): ProbeState | null {
  const g = state.probe;
  return state.phase === "probe" && g && !g.over ? g : null;
}

const hiddenSlots = (rack: ProbeRack): number[] => rack.up.flatMap((up, i) => (up ? [] : [i]));
/** The slot worth least to whoever asked (the leftmost such): what a holder who doesn't choose gives up. */
const cheapest = (slots: readonly number[]): number => slots.reduce((best, i) => (probeSlotValue(i) < probeSlotValue(best) ? i : best));
/** Players who still have cards face down. */
const holders = (g: ProbeState): PlayerId[] => g.players.filter((p) => hiddenSlots(g.racks[p]!).length > 0);
/** Whether a player has anyone to ask. */
const canAsk = (g: ProbeState, player: PlayerId): boolean => holders(g).some((p) => p !== player);
/** The player after this one in turn order. */
const after = (g: ProbeState, player: PlayerId): PlayerId => g.players[(g.players.indexOf(player) + 1) % g.players.length]!;

function note(g: ProbeState, e: Omit<ProbeEvent, "id">): void {
  g.last = { id: ++g.seq, ...e };
}

/** Sets the clock for the turn, or for choosing a card. Nothing is handed in when it runs out, so the room closes it right on time. */
function setDeadline(ctx: Ctx, seconds: number): void {
  ctx.state.deadline = ctx.now + seconds * 1000;
  ctx.state.closeAt = ctx.state.deadline;
}

function startPlay(ctx: Ctx, g: ProbeState): void {
  for (const p of g.players) {
    const c = g.chosen[p]!;
    const cards = probeCards(c.word, c.before, c.after);
    g.racks[p] = { word: c.word, cards, up: cards.map(() => false) };
  }
  g.turn = pick(g.players, ctx.rng);
  setPhase(ctx, "probe", PROBE.turnSeconds);
  ctx.state.closeAt = ctx.state.deadline;
  for (const p of g.players) ctx.toPlayer(p, rackMessage(g, p));
  sendState(ctx, g);
}

/** Turns a card over for whoever asked for it, and carries on with their turn. */
function expose(ctx: Ctx, g: ProbeState, asker: PlayerId, target: PlayerId, letter: string, slot: number): void {
  const rack = g.racks[target];
  if (!rack) return carryOn(ctx, g);
  rack.up[slot] = true;
  const last = hiddenSlots(rack).length === 0;
  const points = probeSlotValue(slot) + (last ? PROBE.points.lastCard : 0);
  g.scores[asker] = (g.scores[asker] ?? 0) + points;
  note(g, { kind: "hit", by: asker, target, text: letter, points });
  setDeadline(ctx, PROBE.turnSeconds);
  carryOn(ctx, g);
}

/**
 * After anything that may have turned cards over: ends the game when no word (or only the last one, with
 * its last turns used up) has cards face down, starts the last turns when one word outlasts the rest, and
 * moves the turn on if whoever has it has nobody left to ask.
 */
function carryOn(ctx: Ctx, g: ProbeState): void {
  const left = holders(g);
  if (left.length === 0) return finish(ctx, g);
  if (left.length === 1 && !g.final) {
    const survivor = left[0]!;
    g.final = { survivor, left: Object.fromEntries(g.players.filter((p) => p !== survivor).map((p) => [p, PROBE.finalTurns])), free: g.turn !== survivor ? g.turn : null };
    note(g, { kind: "final", by: survivor, target: null, text: null, points: 0 });
  }
  if (g.turn && !canAsk(g, g.turn)) return endTurn(ctx, g);
  sendState(ctx, g);
}

/** The turn is over (a miss, or time ran out): the next player who can ask takes it. */
function endTurn(ctx: Ctx, g: ProbeState): void {
  const was = g.turn;
  g.pending = null;
  if (!was) return finish(ctx, g);
  if (g.final) {
    // The turn that was under way when the last turns began isn't one of them.
    if (g.final.free === was) g.final.free = null;
    else if (was in g.final.left) g.final.left[was] = Math.max(0, g.final.left[was]! - 1);
  }
  takeTurn(ctx, g, after(g, was));
}

/** Gives the turn to `from`, or to the next player after them who has someone to ask and (in the last turns) a turn left. */
function takeTurn(ctx: Ctx, g: ProbeState, from: PlayerId): void {
  let p = from;
  for (let i = 0; i < g.players.length; i++) {
    if (canAsk(g, p) && (!g.final || (g.final.left[p] ?? 0) > 0)) {
      g.turn = p;
      setDeadline(ctx, PROBE.turnSeconds);
      return sendState(ctx, g);
    }
    p = after(g, p);
  }
  finish(ctx, g);
}

/** Ends the game. A word that still has cards face down earns its owner those cards and a bonus. */
function finish(ctx: Ctx, g: ProbeState): void {
  const left = holders(g);
  let survivor: { player: PlayerId; points: number } | null = null;
  if (left.length === 1 && Object.keys(g.racks).length >= PROBE.minPlayers) {
    const player = left[0]!;
    const hidden = hiddenSlots(g.racks[player]!);
    const points = hidden.reduce((sum, i) => sum + probeSlotValue(i), 0) + PROBE.points.survivor + (hidden.length >= PROBE.guessMinHidden ? PROBE.points.survivorHidden : 0);
    g.scores[player] = (g.scores[player] ?? 0) + points;
    survivor = { player, points };
  }
  g.turn = null;
  g.pending = null;
  g.over = { survivor };
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: ProbeState): ScoreLine[] => g.players.map((player) => ({ player, points: g.scores[player] ?? 0 })).sort((a, b) => b.points - a.points);

function setupMessage(g: ProbeState, player: PlayerId | null): ServerMessageBody {
  return { type: "probeSetup", players: g.players, ready: g.players.filter((p) => p in g.chosen), mine: (player && g.chosen[player]) || null };
}

function sendSetup(ctx: Ctx, g: ProbeState): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, setupMessage(g, player));
}

/** A player's own cards. Only ever sent to that player. */
function rackMessage(g: ProbeState, player: PlayerId): ServerMessageBody {
  return { type: "probeRack", cards: g.racks[player]?.cards ?? [] };
}

function stateMessage(s: RoomState, g: ProbeState): ServerMessageBody {
  return {
    type: "probeState",
    players: g.players,
    racks: g.players.map((player) => {
      const rack = g.racks[player]!;
      return { player, cards: rack.cards.map((c, i) => (rack.up[i] ? c : null)) };
    }),
    scores: scoreLines(g),
    turn: g.turn,
    pending: g.pending ? { asker: g.pending.asker, target: g.pending.target, letter: g.pending.letter } : null,
    deadline: s.deadline,
    final: g.final ? { survivor: g.final.survivor, left: Object.entries(g.final.left).map(([player, turns]) => ({ player, turns })) } : null,
    last: g.last,
    ruledOut: g.hideAsked ? g.players.map((player) => ({ player, letters: g.missed?.[player] ?? [] })) : null,
  };
}

function sendState(ctx: Ctx, g: ProbeState): void {
  ctx.broadcast(stateMessage(ctx.state, g));
}

function resultsMessage(g: ProbeState): ServerMessageBody {
  return {
    type: "probeResults",
    scores: scoreLines(g),
    racks: g.players.flatMap((player) => (g.racks[player] ? [{ player, cards: g.racks[player].cards, word: g.racks[player].word }] : [])),
    survivor: g.over?.survivor ?? null,
    last: g.last,
  };
}

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.probe;
  if (!g) return;
  if (g.over) return ctx.send(conn, resultsMessage(g));
  if (s.phase === "probeWords") return ctx.send(conn, setupMessage(g, player));
  if (player && g.racks[player]) ctx.send(conn, rackMessage(g, player));
  ctx.send(conn, stateMessage(s, g));
}
