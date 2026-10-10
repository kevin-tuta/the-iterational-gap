import { DEFAULT_SETTINGS, type ErrorCode, type Phase, type PlayerId, type PublicPlayer, type ServerMessage, type Settings, type Task } from "@dtg/protocol";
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

/** Everything the screens need to know about the room, built from server messages. */
export interface RoomView {
  status: ConnectionStatus;
  /** True once the server has sent `welcome`; before that there is nothing to show. */
  welcomed: boolean;
  /** This device's player id, or null for a big screen. */
  you: PlayerId | null;
  phase: Phase;
  round: number;
  totalRounds: number;
  deadline: number | null;
  players: PublicPlayer[];
  hostId: PlayerId | null;
  settings: Settings;
  progress: { done: number; total: number } | null;
  task: Task | null;
  notice: Notice | null;
  noticeSeq: number;
  fatal: Fatal | null;
}

export function initialView(): RoomView {
  return {
    status: "connecting",
    welcomed: false,
    you: null,
    phase: "lobby",
    round: 0,
    totalRounds: 0,
    deadline: null,
    players: [],
    hostId: null,
    settings: DEFAULT_SETTINGS,
    progress: null,
    task: null,
    notice: null,
    noticeSeq: 0,
    fatal: null,
  };
}

export type RoomAction =
  | { type: "status"; status: ConnectionStatus }
  | { type: "message"; message: ServerMessage }
  | { type: "fatal"; fatal: Fatal }
  | { type: "dismissNotice" };

export function roomReducer(state: RoomView, action: RoomAction): RoomView {
  switch (action.type) {
    case "status":
      return state.status === action.status ? state : { ...state, status: action.status };
    case "dismissNotice":
      return state.notice ? { ...state, notice: null } : state;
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
        phase: m.room.phase,
        round: m.room.round,
        totalRounds: m.room.totalRounds,
        deadline: m.room.deadline,
        players: m.room.players,
        hostId: m.room.hostId,
        settings: m.room.settings,
      };
    case "roomUpdate":
      return { ...state, players: m.players, hostId: m.hostId, settings: m.settings };
    case "phase":
      return { ...state, phase: m.phase, round: m.round, totalRounds: m.totalRounds, deadline: m.deadline, task: m.task, progress: null };
    case "progress":
      return { ...state, progress: { done: m.done, total: m.total } };
    case "error": {
      const noticeSeq = state.noticeSeq + 1;
      return { ...state, noticeSeq, notice: { id: noticeSeq, code: m.code, message: m.message } };
    }
    default:
      // timeSync is handled by the connection; story, unmask, results and the rest arrive with the screens that show them.
      return state;
  }
}

/* ------------------------------------------------------------------ selectors */

export const isHost = (v: RoomView): boolean => v.you !== null && v.hostId === v.you;
export const hostOf = (v: RoomView): PublicPlayer | null => v.players.find((p) => p.id === v.hostId) ?? null;
/** Players who will take part in the next game: not waiting to join and not gone. */
export const playingPlayers = (v: RoomView): PublicPlayer[] => v.players.filter((p) => p.status === "playing");
/** Players the lobby lists: everyone who hasn't left. */
export const presentPlayers = (v: RoomView): PublicPlayer[] => v.players.filter((p) => p.status !== "left");
