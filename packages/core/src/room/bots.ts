import { type ClientMessageBody, type Drawing, type Frame, LIMITS, type Point, type Reaction, type StrokeOp } from "@dtg/protocol";
import { drawPrompts } from "../lib/prompts/packs.js";
import { textsMatch } from "../lib/text/match.js";
import type { Rng } from "../shared/rng.js";
import type { BotsState, PlayerState, RoomState } from "../shared/types.js";
import { assignmentOf, chainById, latestText, matchInfo, storySteps, taskFor } from "../shared/view.js";
import { bluffBotMove, bluffBotTask } from "./bluff-bot.js";
import { codesBotMove, codesBotTask } from "./codes-bot.js";
import { imposterBotMove, imposterBotTask } from "./imposter-bot.js";
import { mapBotMove, mapBotTask } from "./map-bot.js";
import { mindBotMove, mindBotTask } from "./mind-bot.js";
import { patchBotMove, patchBotTask } from "./patch-bot.js";
import { probeBotMove, probeBotTask } from "./probe-bot.js";
import { thingsBotMove, thingsBotTask } from "./things-bot.js";
import { tilesBotMove } from "./tiles-bot.js";
import { timelineBotMove, timelineBotTask } from "./timeline-bot.js";
import { dialBotMove, dialBotTask } from "./dial-bot.js";
import { shadeBotMove, shadeBotTask } from "./shade-bot.js";
import { harvestBotMove, harvestBotTask } from "./harvest-bot.js";
import { townsBotMove, townsBotTask } from "./towns-bot.js";

/**
 * Testing bots: computer players the host can add in the lobby so one person can play a whole game.
 * A bot has no socket. The room asks this module what each bot owes (a prompt, a drawing, a guess,
 * votes), schedules it a few seconds out on the room's one alarm, and then feeds the bot's message
 * through the same handlers a person's message goes through, so bots exercise the real rules.
 */

/** Connection id prefix for bot messages; the room drops anything addressed to one. */
export const BOT_CONN = "bot:";

const isBot = (p: PlayerState): boolean => p.bot === true && p.status === "playing";

export function botsOf(state: RoomState): PlayerState[] {
  return state.players.filter(isBot);
}

function botsState(state: RoomState): BotsState {
  return (state.bots ??= { plan: {}, done: {} });
}

/** What a bot owes right now: a key naming the task and how long a person might take over it (ms). */
function pendingTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  if (state.phase === "tiles") {
    // One move at a time (a word placed, a peel, a dump), paced so a person playing along can keep up.
    const t = state.tiles;
    if (!t || t.over || !t.players.includes(bot.id)) return null;
    return { key: `t${t.botMoves?.[bot.id] ?? 0}`, min: 10_000, max: 20_000 };
  }
  if (state.imposter) return imposterBotTask(state, bot);
  if (state.probe) return probeBotTask(state, bot);
  if (state.bluff) return bluffBotTask(state, bot);
  if (state.things) return thingsBotTask(state, bot);
  if (state.patch) return patchBotTask(state, bot);
  if (state.map) return mapBotTask(state, bot);
  if (state.mind) return mindBotTask(state, bot);
  if (state.codes) return codesBotTask(state, bot);
  if (state.timeline) return timelineBotTask(state, bot);
  if (state.dial) return dialBotTask(state, bot);
  if (state.shade) return shadeBotTask(state, bot);
  if (state.harvest) return harvestBotTask(state, bot);
  if (state.towns) return townsBotTask(state, bot);
  const game = state.game;
  if (!game) return null;
  if ((state.phase === "prompts" || state.phase === "draw" || state.phase === "guess") && game.roundOpen) {
    if (game.submitted.includes(bot.id)) return null;
    const task = taskFor(state, bot.id);
    if (!task) return null;
    const key = `r${game.round}`;
    if (task.kind === "prompt") return { key, min: 2000, max: 5000 };
    if (task.kind === "draw") return { key, min: 5000, max: 12_000 };
    if (task.kind === "guess") return { key, min: 3000, max: 7000 };
    return null;
  }
  const r = game.reveal;
  if (state.phase === "unmask" && r?.collecting && !game.votedThisStory.includes(bot.id)) return { key: `v${r.story}`, min: 800, max: 3000 };
  if (state.phase === "favourite" && !(bot.id in game.favourites)) return { key: "fav", min: 2000, max: 6000 };
  return null;
}

/**
 * Brings every bot's plan up to date with the room: a new task gets a time a few seconds from now
 * (never past the round's deadline), a finished or vanished task is dropped.
 */
export function planBots(state: RoomState, now: number, rng: Rng): void {
  const bots = botsOf(state);
  if (bots.length === 0 && !state.bots) return;
  const b = botsState(state);
  if (state.phase === "lobby" || state.phase === "setup") {
    b.plan = {};
    b.done = {};
    return;
  }
  const ids = new Set(bots.map((p) => p.id));
  for (const id of Object.keys(b.plan)) if (!ids.has(id)) delete b.plan[id];
  for (const bot of bots) {
    const t = pendingTask(state, bot);
    if (!t || b.done[bot.id] === t.key) {
      delete b.plan[bot.id];
      continue;
    }
    if (b.plan[bot.id]?.key === t.key) continue;
    let at = now + t.min + Math.round(rng.next() * (t.max - t.min));
    if (state.deadline !== null) at = Math.max(now + 200, Math.min(at, state.deadline - 1000));
    b.plan[bot.id] = { key: t.key, at };
  }
}

export function nextBotAt(state: RoomState): number | null {
  const plans = Object.values(state.bots?.plan ?? {});
  return plans.length ? Math.min(...plans.map((p) => p.at)) : null;
}

/**
 * One bot whose planned time has come and whose task is still the one planned (marked done), or null.
 * Taken one at a time because each bot's move can change the room (end a round) for the next.
 */
export function takeDueBot(state: RoomState, now: number): PlayerState | null {
  const b = state.bots;
  if (!b) return null;
  for (const bot of botsOf(state)) {
    const plan = b.plan[bot.id];
    if (!plan || plan.at > now) continue;
    delete b.plan[bot.id];
    if (pendingTask(state, bot)?.key !== plan.key) continue;
    b.done[bot.id] = plan.key;
    return bot;
  }
  return null;
}

/** The message a bot sends for its current task, built from the room as it is now. */
export function botMessage(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  if (state.phase === "tiles") return tilesBotMove(state, bot, rng);
  if (state.imposter) return imposterBotMove(state, bot, rng);
  if (state.probe) return probeBotMove(state, bot, rng);
  if (state.bluff) return bluffBotMove(state, bot, rng);
  if (state.things) return thingsBotMove(state, bot, rng);
  if (state.patch) return patchBotMove(state, bot, rng, botDoodle);
  if (state.map) return mapBotMove(state, bot, rng);
  if (state.mind) return mindBotMove(state, bot);
  if (state.codes) return codesBotMove(state, bot, rng);
  if (state.timeline) return timelineBotMove(state, bot, rng);
  if (state.dial) return dialBotMove(state, bot, rng);
  if (state.shade) return shadeBotMove(state, bot, rng);
  if (state.harvest) return harvestBotMove(state, bot, rng);
  if (state.towns) return townsBotMove(state, bot, rng);
  const game = state.game;
  if (!game) return null;
  const task = taskFor(state, bot.id);
  if (task?.kind === "prompt") {
    if (task.allowSurprise) return { type: "submitPrompt", round: game.round, text: "", surprise: true };
    return { type: "submitPrompt", round: game.round, text: drawPrompts(state.settings.pack, 1, rng)[0]! };
  }
  if (task?.kind === "draw") return { type: "submitDrawing", round: game.round, drawing: botDoodle(rng) };
  if (task?.kind === "guess") {
    const c = assignmentOf(game, bot.id);
    const seen = c === null ? null : latestText(chainById(game, c));
    return { type: "submitGuess", round: game.round, text: botGuess(seen ?? "", rng) };
  }
  const r = game.reveal;
  if (state.phase === "unmask" && r?.collecting) {
    const steps = storySteps(chainById(game, r.order[r.story]!));
    const votes: { step: string; reaction: Reaction }[] = [];
    steps.forEach((st, i) => {
      const roll = rng.next();
      if (roll < 0.4) votes.push({ step: st.id, reaction: "up" });
      else if (roll < 0.55) votes.push({ step: st.id, reaction: "down" });
      // Bots judge a match the lenient way people might: same meaning, typos forgiven.
      const info = matchInfo(steps, i);
      if (info && st.text && textsMatch(info.target, st.text)) votes.push({ step: st.id, reaction: "match" });
    });
    return { type: "storyVotes", story: r.story, votes };
  }
  if (state.phase === "favourite") {
    const options = game.chains.flatMap((ch) => storySteps(ch)).filter((st) => st.author !== null && st.author !== bot.id);
    if (options.length === 0) return null;
    return { type: "favouriteVote", step: options[rng.int(options.length)]!.id };
  }
  return null;
}

/* ------------------------------------------------------------------ what bots write and draw */

const SWAPS = ["potato", "wizard", "toaster", "duck", "volcano", "banana", "robot", "ghost", "cactus", "penguin", "spaghetti", "dinosaur", "sock", "moon", "llama", "pirate"];
const SMALL = new Set(["a", "an", "the", "of", "on", "in", "at", "to", "with", "and", "is", "his", "her", "its", "from", "for"]);

/** A bot's guess: usually the text it "saw" with a word or two misheard, sometimes spot on. */
export function botGuess(seen: string, rng: Rng): string {
  const words = seen.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return SWAPS[rng.int(SWAPS.length)]!;
  if (rng.next() < 0.3) return seen.trim().slice(0, LIMITS.guessMax);
  const slots = words.map((w, i) => (SMALL.has(w.toLowerCase()) ? -1 : i)).filter((i) => i >= 0);
  const swaps = 1 + rng.int(Math.min(2, Math.max(1, slots.length)));
  for (let k = 0; k < swaps && slots.length; k++) {
    const i = slots.splice(rng.int(slots.length), 1)[0]!;
    words[i] = SWAPS[rng.int(SWAPS.length)]!;
  }
  return words.join(" ").slice(0, LIMITS.guessMax);
}

const INKS: readonly string[] = ["#111214", "#E4572E", "#2E86AB", "#3BB273", "#F3A712", "#7B2CBF", "#E83F6F"];
const q = (n: number): number => Math.round(n * 10_000) / 10_000;

/**
 * A quick doodle of a few shapes, recorded like a person's strokes so it replays as a time-lapse. About one
 * in three is a little animation: the same shapes drifting across 3 or 4 frames.
 */
export function botDoodle(rng: Rng): Drawing {
  const shapes = Array.from({ length: 3 + rng.int(4) }, () => ({
    cx: 0.25 + rng.next() * 0.5,
    cy: 0.25 + rng.next() * 0.5,
    r: 0.08 + rng.next() * 0.22,
    shape: rng.int(5),
    n: 24 + rng.int(24),
    color: INKS[rng.int(INKS.length)]!,
    size: q(0.006 + rng.next() * 0.014),
  }));
  const first = doodleFrame(shapes, 0, rng);
  if (rng.next() >= 0.35) return { fv: 1, bg: "#ffffff", ops: first.ops, dur: first.dur };
  const dx = (rng.next() - 0.5) * 0.12;
  const dy = (rng.next() - 0.5) * 0.12;
  const frames: Frame[] = [];
  const count = 2 + rng.int(2);
  for (let f = 1; f <= count; f++) frames.push(doodleFrame(shapes.map((sh) => ({ ...sh, cx: sh.cx + dx * f, cy: sh.cy + dy * f })), f, rng));
  return { fv: 1, bg: "#ffffff", ops: first.ops, dur: first.dur, frames };
}

interface DoodleShape {
  cx: number;
  cy: number;
  r: number;
  shape: number;
  n: number;
  color: string;
  size: number;
}

function doodleFrame(shapes: readonly DoodleShape[], frame: number, rng: Rng): Frame {
  const ops: StrokeOp[] = [];
  let t = 0;
  for (let id = 0; id < shapes.length; id++) {
    const { cx, cy, r, shape, n, color, size } = shapes[id]!;
    const wobble = frame === 0 ? 0 : Math.sin(frame * 1.7 + id) * 0.15;
    const raw: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const a = f * Math.PI * 2 + wobble;
      if (shape === 0) raw.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8]); // loop
      else if (shape === 1) raw.push([cx - r + f * 2 * r, cy + (i % 2 ? -1 : 1) * r * 0.3]); // zigzag
      else if (shape === 2) raw.push([cx + Math.cos(a * 2) * r * f, cy + Math.sin(a * 2) * r * f]); // spiral
      else if (shape === 3) raw.push([cx - r + f * 2 * r, cy + Math.sin(a * 1.5) * r * 0.4]); // wave
      else {
        const k = Math.floor(f * 4) % 4; // box
        const g = (f * 4) % 1;
        const corners: [number, number][] = [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r], [cx - r, cy - r]];
        const [x0, y0] = corners[k]!;
        const [x1, y1] = corners[k + 1]!;
        raw.push([x0 + (x1 - x0) * g, y0 + (y1 - y0) * g]);
      }
    }
    const pts: Point[] = raw.map(([x, y]) => {
      t += 14 + rng.int(10);
      return [q(Math.min(1, Math.max(0, x))), q(Math.min(1, Math.max(0, y))), 0.5 + q(rng.next() * 0.3), t];
    });
    ops.push({ k: "stroke", id, tool: "pen", color, size, opacity: 1, pts });
    t += 250 + rng.int(400);
  }
  return { ops, dur: t };
}
