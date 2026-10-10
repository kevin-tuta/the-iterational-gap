import type { Avatar, Drawing, Emoji, Phase, PlayerId, Reaction, Settings, StepId } from "@dtg/protocol";

/**
 * The whole room state. Plain JSON (no Maps, Sets or classes) so an adapter can persist it
 * as-is and rebuild the room after hibernation.
 */
export interface RoomState {
  /** State format version for persistence migrations. */
  sv: 1;
  rng: number;
  /** Monotonic counter for ids. */
  seq: number;
  phase: Phase;
  players: PlayerState[];
  hostId: PlayerId | null;
  settings: Settings;
  /** connection id → player id (null for a big-screen display). */
  conns: Record<string, PlayerId | null>;
  /** Client-facing deadline (server epoch ms). */
  deadline: number | null;
  /** When the server actually closes the phase (deadline + grace). */
  closeAt: number | null;
  /** When the host role passes on if the host has not reconnected. */
  hostHandoffAt: number | null;
  game: GameState | null;
  /** Reconnect tokens of kicked players; they cannot rejoin this room. */
  banned: string[];
}

export interface PlayerState {
  id: PlayerId;
  token: string;
  name: string;
  avatar: Avatar;
  /** Join order, used for host hand-off. */
  order: number;
  connected: boolean;
  /** "waiting": joined after the game started and has not entered yet. */
  status: "playing" | "waiting" | "left";
  /** Consecutive rounds missed while disconnected. */
  missed: number;
  lastCommentAt: number;
  lastReactionAt: number;
  /** Missing in rooms saved before avatars could be changed; read as 0. */
  lastAvatarAt?: number;
}

export type StepKind = "prompt" | "drawing" | "guess";

export interface StepState {
  id: StepId;
  chain: number;
  round: number;
  kind: StepKind;
  author: PlayerId | null;
  text: string | null;
  drawing: Drawing | null;
  /** Nobody covered this step (a player left for good). Skipped steps are left out of the reveal. */
  skipped: boolean;
  /** The text came from a curated pack. */
  curated: boolean;
}

export interface ChainState {
  id: number;
  originator: PlayerId;
  startRound: number;
  steps: StepState[];
}

export interface GameState {
  totalRounds: number;
  round: number;
  /** Submissions are being accepted for `round`. */
  roundOpen: boolean;
  chains: ChainState[];
  /** plan[round][chainId] = player (null = the chain sits this round out). */
  plan: Record<string, PlayerId | null>[];
  /** Players taking part in the schedule. */
  active: PlayerId[];
  /** Predecessor pairs used so far ("from>to"). */
  usedPairs: string[];
  /** Players who have submitted in the current round. */
  submitted: PlayerId[];
  /** Players who joined mid-game and enter at the next guessing round. */
  pendingJoin: PlayerId[];
  reveal: RevealState | null;
  votes: VoteRecord[];
  /** Players whose votes for the current story have arrived. */
  votedThisStory: PlayerId[];
  favourites: Record<PlayerId, StepId>;
  scores: Record<PlayerId, number>;
  tallies: Record<PlayerId, Tally>;
  /** Steps that have been unmasked (authors may be shown). */
  unmasked: StepId[];
}

export interface RevealState {
  /** Chain ids in reveal order. */
  order: number[];
  story: number;
  step: number;
  /** Server time the current story started playing, and the current step began. */
  startAt: number;
  stepAt: number;
  /** Votes for the current story are being collected. */
  collecting: boolean;
  /** The current story's authors have been revealed. */
  unmasked: boolean;
}

export interface VoteRecord {
  story: number;
  voter: PlayerId;
  step: StepId;
  reaction: Reaction;
}

export interface Tally {
  nailedDrawings: number;
  nailedGuesses: number;
  funny: number;
  favourites: number;
}

export const emptyTally = (): Tally => ({ nailedDrawings: 0, nailedGuesses: 0, funny: 0, favourites: 0 });

export type EmojiCounts = Partial<Record<Emoji, number>>;
