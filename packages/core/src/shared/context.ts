import type { ClientMessageOf, ClientMessageType, ErrorCode, GameId, PlayerId, ServerMessageBody, StepId } from "@dtg/protocol";
import type { Rng } from "./rng.js";
import type { PlayerState, RoomState, ScreenState, VoteRecord } from "./types.js";

/**
 * Events are how features talk to each other. A feature never calls another feature:
 * it emits an event, and whoever cares subscribes. Events are queued and handled in order
 * after the current handler returns, so handlers never re-enter each other.
 */
export type RoomEvent =
  | { type: "playerJoined"; player: PlayerId; midGame: boolean }
  | { type: "playerConnected"; player: PlayerId }
  /** A player re-attached on a new connection (refresh, app switch, iOS resume). */
  | { type: "playerResumed"; player: PlayerId; conn: string }
  | { type: "playerDisconnected"; player: PlayerId }
  /** A big screen's last connection closed. */
  | { type: "screenDisconnected"; screen: string }
  /** A big screen (re)joined on this connection: it needs the story in progress, if any. */
  | { type: "screenJoined"; conn: string }
  | { type: "playerRemoved"; player: PlayerId; reason: "left" | "kicked" | "gone" }
  /** The host started the game the room voted for. Each game's features act only on their own. */
  | { type: "gameStarting"; game: GameId }
  | { type: "roundStarting"; round: number }
  | { type: "roundEnded"; round: number }
  | { type: "roundsComplete" }
  | { type: "deadline" }
  /** The time a feature asked for in `tickAt` has come. */
  | { type: "tick" }
  | { type: "hostTimeout" }
  | { type: "storyEnded"; story: number }
  /** `voters`: everyone whose votes for this story arrived (they judge the matches). */
  | { type: "storyVotesClosed"; story: number; votes: VoteRecord[]; voters: PlayerId[] }
  /** `matched`: guess steps the room voted a match. */
  | { type: "storyScored"; story: number; points: Record<PlayerId, number>; matched: StepId[] }
  | { type: "revealComplete" }
  | { type: "favouritesClosed"; picks: Record<PlayerId, StepId> }
  | { type: "gameOver" }
  | { type: "backToLobby" };

export type RoomEventType = RoomEvent["type"];
export type EventOf<T extends RoomEventType> = Extract<RoomEvent, { type: T }>;

export interface Ctx {
  readonly state: RoomState;
  readonly now: number;
  readonly rng: Rng;
  emit(e: RoomEvent): void;
  send(conn: string, m: ServerMessageBody): void;
  toPlayer(player: PlayerId, m: ServerMessageBody): void;
  broadcast(m: ServerMessageBody): void;
  error(conn: string, code: ErrorCode, message: string): void;
  close(conn: string, code: ErrorCode, message: string): void;
  nextId(prefix: string): string;
}

export interface Sender {
  conn: string;
  /** null for a display or a connection that has not joined yet. */
  player: PlayerState | null;
  isDisplay: boolean;
  /** The big screen behind this connection, if it is one. */
  screen: ScreenState | null;
}

export type MessageHandlers = {
  [T in ClientMessageType]?: (ctx: Ctx, from: Sender, msg: ClientMessageOf<T>) => void;
};
export type EventHandlers = {
  [T in RoomEventType]?: (ctx: Ctx, e: EventOf<T>) => void;
};

export interface Feature {
  name: string;
  messages?: MessageHandlers;
  events?: EventHandlers;
}
