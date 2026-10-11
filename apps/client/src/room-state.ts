import {
  DEFAULT_SETTINGS,
  type Award,
  type Emoji,
  type ErrorCode,
  type Phase,
  type PlayerId,
  type PublicPlayer,
  type ScoreLine,
  type ServerMessage,
  type Settings,
  type StepId,
  type StoryStep,
  type Task,
} from "@dtg/protocol";
import type { ConnectionStatus } from "./net/connection.js";

/** A reason the connection ended for good, shown as a full-page message. `roomGone` is the client's own (the room was deleted). */
export type FatalCode = ErrorCode | "roomGone";
export interface Fatal {
  code: FatalCode;
  message: string;
}

/** A refused request ("Only the host can start"), shown briefly. `id` changes with every notice so a repeat restarts the timer. */
export interface Notice {
  id: number;
  code: ErrorCode;
  message: string;
}

/** The story being revealed: its steps, when each step started (server time), and whether this device paces it. */
export interface StoryView {
  index: number;
  total: number;
  steps: StoryStep[];
  /** Server time each step started; the length says how many steps are showing. */
  stepAts: number[];
  canAdvance: boolean;
}

export interface UnmaskView {
  story: number;
  /** Server time the authors were shown. */
  at: number;
  authors: Record<StepId, PlayerId | null>;
  points: ScoreLine[];
  reactions: Record<StepId, { up: number; down: number; match: number; matched: boolean }>;
}

export interface ResultsView {
  scores: ScoreLine[];
  awards: { award: Award; players: PlayerId[]; count: number }[];
  favourites: { step: StepId; votes: number }[];
}

/** A burst of emoji from someone in the room, for the floating reactions. */
export interface EmojiBurst {
  id: number;
  counts: Partial<Record<Emoji, number>>;
}

/** Everything the screens need to know about the room, built from server messages. */
export interface RoomView {
  status: ConnectionStatus;
  /** True once the server has sent `welcome`; before that there is nothing to show. */
  welcomed: boolean;
  /** This device's player id, or null for a big screen. */
  you: PlayerId | null;
  /** This big screen's id (null on a phone). */
  screen: string | null;
  /** The big screen that hosts, if one does (then `hostId` is null). */
  hostScreen: string | null;
  phase: Phase;
  round: number;
  totalRounds: number;
  deadline: number | null;
  players: PublicPlayer[];
  hostId: PlayerId | null;
  settings: Settings;
  progress: { done: number; total: number } | null;
  task: Task | null;
  /** The round this device has already handed in, so a re-sent phase (reconnect) doesn't ask again. */
  submittedRound: number | null;
  story: StoryView | null;
  unmask: UnmaskView | null;
  results: ResultsView | null;
  /** Every story step seen this game (for the favourite vote and results) and every author unmasked. */
  seenSteps: Record<StepId, StoryStep>;
  authors: Record<StepId, PlayerId | null>;
  emoji: EmojiBurst | null;
  notice: Notice | null;
  noticeSeq: number;
  fatal: Fatal | null;
}

export function initialView(): RoomView {
  return {
    status: "connecting",
    welcomed: false,
    you: null,
    screen: null,
    hostScreen: null,
    phase: "lobby",
    round: 0,
    totalRounds: 0,
    deadline: null,
    players: [],
    hostId: null,
    settings: DEFAULT_SETTINGS,
    progress: null,
    task: null,
    submittedRound: null,
    story: null,
    unmask: null,
    results: null,
    seenSteps: {},
    authors: {},
    emoji: null,
    notice: null,
    noticeSeq: 0,
    fatal: null,
  };
}

export type RoomAction =
  | { type: "status"; status: ConnectionStatus }
  | { type: "message"; message: ServerMessage }
  | { type: "fatal"; fatal: Fatal }
  | { type: "dismissNotice" }
  /** This device handed in its work for the current round. */
  | { type: "submitted"; round: number };

export function roomReducer(state: RoomView, action: RoomAction): RoomView {
  switch (action.type) {
    case "status":
      return state.status === action.status ? state : { ...state, status: action.status };
    case "dismissNotice":
      return state.notice ? { ...state, notice: null } : state;
    case "submitted":
      return { ...state, submittedRound: action.round };
    case "fatal":
      return { ...state, fatal: action.fatal };
    case "message":
      return state.fatal ? state : applyMessage(state, action.message);
  }
}

function applyMessage(state: RoomView, m: ServerMessage): RoomView {
  switch (m.type) {
    case "welcome":
      return {
        ...state,
        welcomed: true,
        you: m.you,
        screen: m.screen,
        hostScreen: m.room.hostScreen,
        phase: m.room.phase,
        round: m.room.round,
        totalRounds: m.room.totalRounds,
        deadline: m.room.deadline,
        players: m.room.players,
        hostId: m.room.hostId,
        settings: m.room.settings,
      };
    case "roomUpdate":
      return { ...state, players: m.players, hostId: m.hostId, hostScreen: m.hostScreen, settings: m.settings };
    case "phase": {
      const sameRound = m.phase === state.phase && m.round === state.round;
      const next: RoomView = { ...state, phase: m.phase, round: m.round, totalRounds: m.totalRounds, deadline: m.deadline, task: m.task };
      if (!sameRound) next.progress = null;
      if (!sameRound && ROUND_PHASES.includes(m.phase)) next.submittedRound = null;
      if (m.phase === "lobby" || (ROUND_PHASES.includes(m.phase) && !ROUND_PHASES.includes(state.phase))) {
        // A new game (or back to the lobby): forget the last one.
        Object.assign(next, { story: null, unmask: null, results: null, seenSteps: {}, authors: {}, submittedRound: null });
      }
      return next;
    }
    case "story": {
      const seenSteps = { ...state.seenSteps };
      for (const st of m.steps) seenSteps[st.id] = st;
      const story: StoryView = { index: m.index, total: m.total, steps: m.steps, stepAts: [m.startAt], canAdvance: m.canAdvance };
      return { ...state, story, unmask: null, seenSteps };
    }
    case "revealStep": {
      const story = state.story;
      if (!story || story.index !== m.story) return state;
      const stepAts = story.stepAts.slice(0, m.step);
      while (stepAts.length < m.step) stepAts.push(m.at);
      stepAts[m.step] = m.at;
      return { ...state, story: { ...story, stepAts } };
    }
    case "unmask": {
      const authors = { ...state.authors };
      for (const a of m.authors) authors[a.step] = a.player;
      const reactions: UnmaskView["reactions"] = {};
      for (const r of m.reactions) reactions[r.step] = { up: r.up, down: r.down, match: r.match, matched: r.matched };
      return { ...state, authors, unmask: { story: m.story, at: m.at, authors: Object.fromEntries(m.authors.map((a) => [a.step, a.player])), points: m.points, reactions } };
    }
    case "results":
      return { ...state, results: { scores: m.scores, awards: m.awards, favourites: m.favourites } };
    case "reactionsPosted":
      return { ...state, emoji: { id: (state.emoji?.id ?? 0) + 1, counts: m.counts } };
    case "progress":
      return { ...state, progress: { done: m.done, total: m.total } };
    case "error": {
      const noticeSeq = state.noticeSeq + 1;
      return { ...state, noticeSeq, notice: { id: noticeSeq, code: m.code, message: m.message } };
    }
    default:
      // timeSync is handled by the connection; comments have no screen yet.
      return state;
  }
}

const ROUND_PHASES: readonly Phase[] = ["prompts", "draw", "guess"];

/* ------------------------------------------------------------------ selectors */

export const isHost = (v: RoomView): boolean => v.you !== null && v.hostId === v.you;
/** A big screen is hosting the room (phones then only play). */
export const screenHosts = (v: RoomView): boolean => v.hostScreen !== null;
/** This device is the big screen that hosts. */
export const isScreenHost = (v: RoomView): boolean => v.screen !== null && v.screen === v.hostScreen;
export const hostOf = (v: RoomView): PublicPlayer | null => v.players.find((p) => p.id === v.hostId) ?? null;
/** Players who will take part in the next game: not waiting to join and not gone. */
export const playingPlayers = (v: RoomView): PublicPlayer[] => v.players.filter((p) => p.status === "playing");
/** Players the lobby lists: everyone who hasn't left. */
export const presentPlayers = (v: RoomView): PublicPlayer[] => v.players.filter((p) => p.status !== "left");
export const playerName = (v: RoomView, id: PlayerId | null | undefined): string => v.players.find((p) => p.id === id)?.name ?? "Someone";
export const botCount = (v: RoomView): number => v.players.filter((p) => p.bot && p.status !== "left").length;
/** True while this device still owes work for the current round. */
export const owesWork = (v: RoomView): boolean =>
  v.task !== null && v.task.kind !== "wait" && v.submittedRound !== v.round && v.status !== "closed";
