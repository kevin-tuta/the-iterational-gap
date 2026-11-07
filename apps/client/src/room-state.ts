import type { ModeVote } from "@dtg/protocol";
import {
  DEFAULT_SETTINGS,
  GAME_MAX_PLAYERS,
  GAME_MIN_PLAYERS,
  countGameVotes,
  leadingGames,
  type Award,
  type Drawing,
  type Emoji,
  type ErrorCode,
  type GameId,
  type PatchSide,
  type Phase,
  type PlayerId,
  type PublicPlayer,
  type ScoreLine,
  type ServerMessage,
  type ServerMessageOf,
  type Settings,
  type StepId,
  type StoryStep,
  type Task,
  type Tile,
  type TileCell,
  type TilesRefusal,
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

/** The word tile game as this device sees it: its own tiles, and how everyone is doing. */
export interface TilesView {
  hand: Tile[];
  /** The layout the room has saved for this player (used to restore the board after a refresh). */
  grid: TileCell[];
  /** Tiles drawn in the last deal, and a counter that changes with every deal. */
  drew: number[];
  deal: number;
  bunch: number;
  players: { player: PlayerId; tiles: number; placed: number; peels: number; score: number | null }[];
  /** Scrabble mode: what this player's board is worth, as of the last save (null in the plain game). */
  score: number | null;
  /** Everyone's board as it stands: only a big screen gets these, and only when the host has turned it on. */
  boards: { player: PlayerId; tiles: Tile[]; grid: TileCell[] }[] | null;
  peel: { player: PlayerId; at: number } | null;
  /** Runs on this player's board that the room says aren't words, as of the last save. */
  badWords: string[];
  /** The last refused peel. `id` changes with every refusal. */
  refused: { id: number; reason: TilesRefusal; words: string[] } | null;
  results: TilesResultsView | null;
}

export interface TilesResultsView {
  winner: PlayerId | null;
  out: PlayerId | null;
  reason: "bananas" | "time";
  boards: { player: PlayerId; tiles: Tile[]; grid: TileCell[]; left: number; bad: string[]; score: number | null }[];
}

type Body<T extends ServerMessage["type"]> = ServerMessageOf<T>;

/** Imposter as this device sees it: each part is the room's last word on it. */
export interface ImposterView {
  /** While words are written before the first round. */
  writing: Body<"imposterWriting"> | null;
  /** This player's card for a round (`word` is null on the imposter's). */
  card: Body<"imposterCard"> | null;
  round: Body<"imposterRound"> | null;
  /** The result of the round just played. */
  result: Body<"imposterResult"> | null;
  /** The whole game, once it is over. */
  results: Body<"imposterResults"> | null;
}

/** Letter Probe as this device sees it: each part is the room's last word on it. */
export interface ProbeView {
  /** While words are chosen. */
  setup: Body<"probeSetup"> | null;
  /** This player's own cards, dots included. */
  rack: string[] | null;
  state: Body<"probeState"> | null;
  results: Body<"probeResults"> | null;
}

const emptyProbe = (): ProbeView => ({ setup: null, rack: null, state: null, results: null });

/** Fake Definitions as this device sees it: the part of the round the room last sent. */
export interface BluffView {
  round: Body<"bluffRound"> | null;
  options: Body<"bluffOptions"> | null;
  reveal: Body<"bluffReveal"> | null;
  results: Body<"bluffResults"> | null;
}

const emptyBluff = (): BluffView => ({ round: null, options: null, reveal: null, results: null });

/** Who Wrote That? as this device sees it: the part of the round the room last sent. */
export interface ThingsView {
  round: Body<"thingsRound"> | null;
  board: Body<"thingsBoard"> | null;
  reveal: Body<"thingsReveal"> | null;
  results: Body<"thingsResults"> | null;
}

const emptyThings = (): ThingsView => ({ round: null, board: null, reveal: null, results: null });

/** Patchwork as this device sees it: the part of the game the room last sent, with the drawings that came after it. */
export interface PatchView {
  prompts: Body<"patchPrompts"> | null;
  turn: Body<"patchTurn"> | null;
  /** The squares next to this player's, for the turn above, as they arrive. */
  edges: Partial<Record<PatchSide, Drawing>>;
  /** The sheet on show, and its squares as they arrive. */
  sheet: Body<"patchSheet"> | null;
  squares: Record<number, Drawing>;
  voting: Body<"patchVoting"> | null;
  score: Body<"patchScore"> | null;
  results: Body<"patchResults"> | null;
}

/** Pinpoint as this device sees it: the place being found, then its answer. */
export interface MapView {
  round: Body<"mapRound"> | null;
  /** Teams voting on a pin: this device's team's pins and who has voted. */
  vote: Body<"mapTeamVote"> | null;
  /** Bets: every pin, and who has bet. */
  bets: Body<"mapBets"> | null;
  reveal: Body<"mapReveal"> | null;
  results: Body<"mapResults"> | null;
}

const emptyMap = (): MapView => ({ round: null, vote: null, bets: null, reveal: null, results: null });

/** In Sync as this device sees it: its own hand, the table, and the result of a level or of the game. */
export interface MindView {
  hand: Body<"mindHand"> | null;
  state: Body<"mindState"> | null;
  level: Body<"mindLevel"> | null;
  results: Body<"mindResults"> | null;
}

const emptyMind = (): MindView => ({ hand: null, state: null, level: null, results: null });

/** Cover Names as this device sees it: the teams while they are picked, then the table. */
export interface CodesView {
  setup: Body<"codesSetup"> | null;
  board: Body<"codesBoard"> | null;
}

const emptyCodes = (): CodesView => ({ setup: null, board: null });

/** Then & Now as this device sees it: the part of the round the room last sent. */
export interface TimelineView {
  round: Body<"timelineRound"> | null;
  bets: Body<"timelineBets"> | null;
  reveal: Body<"timelineReveal"> | null;
  results: Body<"timelineResults"> | null;
}

const emptyTimeline = (): TimelineView => ({ round: null, bets: null, reveal: null, results: null });

/** On the Dial as this device sees it: the round (with the target, for its reader), the answer, the results. */
export interface DialView {
  round: Body<"dialRound"> | null;
  reveal: Body<"dialReveal"> | null;
  results: Body<"dialResults"> | null;
}

const emptyDial = (): DialView => ({ round: null, reveal: null, results: null });

/** Shade Hunt as this device sees it: the round (with the target, for its cue giver), the answer, the results. */
export interface ShadeView {
  round: Body<"shadeRound"> | null;
  reveal: Body<"shadeReveal"> | null;
  results: Body<"shadeResults"> | null;
}

const emptyShade = (): ShadeView => ({ round: null, reveal: null, results: null });

/** Hex Harvest as this device sees it: the table, with this player's own cards. */
export interface HarvestView {
  board: Body<"harvestBoard"> | null;
}

/** Tile Towns as this device sees it: the map and the turn, then the results. */
export interface TownsView {
  state: Body<"townsState"> | null;
  results: Body<"townsResults"> | null;
  /** Where a tile could go with a mason or saboteur, when this phone asked. */
  powerOptions?: Body<"townsPowerOptions"> | null;
}

const emptyPatch = (): PatchView => ({ prompts: null, turn: null, edges: {}, sheet: null, squares: {}, voting: null, score: null, results: null });

const emptyImposter = (): ImposterView => ({ writing: null, card: null, round: null, result: null, results: null });

const emptyTiles = (): TilesView => ({ hand: [], grid: [], drew: [], deal: 0, bunch: 0, players: [], peel: null, score: null, boards: null, badWords: [], refused: null, results: null });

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
  /** The game being played; null in the lobby. */
  game: GameId | null;
  round: number;
  totalRounds: number;
  deadline: number | null;
  players: PublicPlayer[];
  hostId: PlayerId | null;
  settings: Settings;
  /** In setup: the players' votes on the chosen game's modes. */
  modeVotes: ModeVote[];
  progress: { done: number; total: number } | null;
  task: Task | null;
  /** The round this device has already handed in, so a re-sent phase (reconnect) doesn't ask again. */
  submittedRound: number | null;
  story: StoryView | null;
  unmask: UnmaskView | null;
  results: ResultsView | null;
  /** The word tile game, while one is being played or its results are showing. */
  tiles: TilesView | null;
  /** Imposter, while one is being played or its results are showing. */
  imposter: ImposterView | null;
  /** Letter Probe, while one is being played or its results are showing. */
  probe: ProbeView | null;
  /** Fake Definitions, while one is being played or its results are showing. */
  bluff: BluffView | null;
  /** Who Wrote That?, while one is being played or its results are showing. */
  things: ThingsView | null;
  /** Patchwork, while one is being played or its results are showing. */
  patch: PatchView | null;
  /** Pinpoint, while one is being played or its results are showing. */
  map: MapView | null;
  /** In Sync, while one is being played or its results are showing. */
  mind: MindView | null;
  /** Cover Names, while one is being played or its results are showing. */
  codes: CodesView | null;
  /** Then & Now, while one is being played or its results are showing. */
  timeline: TimelineView | null;
  /** On the Dial, while one is being played or its results are showing. */
  dial: DialView | null;
  /** Shade Hunt, while one is being played or its results are showing. */
  shade: ShadeView | null;
  /** Hex Harvest, while one is being played or its results are showing. */
  harvest: HarvestView | null;
  /** Tile Towns, while one is being played or its results are showing. */
  towns: TownsView | null;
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
    game: null,
    round: 0,
    totalRounds: 0,
    deadline: null,
    players: [],
    hostId: null,
    settings: DEFAULT_SETTINGS,
    modeVotes: [],
    progress: null,
    task: null,
    submittedRound: null,
    story: null,
    unmask: null,
    results: null,
    tiles: null,
    imposter: null,
    probe: null,
    bluff: null,
    things: null,
    patch: null,
    map: null,
    mind: null,
    codes: null,
    timeline: null,
    dial: null,
    shade: null,
    harvest: null,
    towns: null,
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
        game: m.room.game,
        round: m.room.round,
        totalRounds: m.room.totalRounds,
        deadline: m.room.deadline,
        players: m.room.players,
        hostId: m.room.hostId,
        settings: m.room.settings,
        modeVotes: m.room.modeVotes,
      };
    case "roomUpdate":
      return { ...state, players: m.players, hostId: m.hostId, hostScreen: m.hostScreen, settings: m.settings, modeVotes: m.modeVotes };
    case "phase": {
      const sameRound = m.phase === state.phase && m.round === state.round;
      const next: RoomView = { ...state, phase: m.phase, game: m.game, round: m.round, totalRounds: m.totalRounds, deadline: m.deadline, task: m.task };
      if (!sameRound) next.progress = null;
      if (!sameRound && ROUND_PHASES.includes(m.phase)) next.submittedRound = null;
      if (m.phase === "lobby" || (ROUND_PHASES.includes(m.phase) && !ROUND_PHASES.includes(state.phase))) {
        // A new game (or back to the lobby): forget the last one.
        Object.assign(next, { story: null, unmask: null, results: null, seenSteps: {}, authors: {}, submittedRound: null });
      }
      if (m.phase === "lobby" || m.game !== "tiles") next.tiles = null;
      else if (m.phase === "tiles" && state.phase !== "tiles") next.tiles = emptyTiles();
      if (m.phase === "lobby" || m.game !== "imposter") next.imposter = null;
      else if (m.phase === "imposterWords" && state.phase !== "imposterWords") next.imposter = emptyImposter();
      if (m.phase === "lobby" || m.game !== "probe") next.probe = null;
      else if (m.phase === "probeWords" && state.phase !== "probeWords") next.probe = emptyProbe();
      if (m.phase === "lobby" || m.game !== "bluff") next.bluff = null;
      if (m.phase === "lobby" || m.game !== "things") next.things = null;
      if (m.phase === "lobby" || m.game !== "patch") next.patch = null;
      if (m.phase === "lobby" || m.game !== "map") next.map = null;
      if (m.phase === "lobby" || m.game !== "mind") next.mind = null;
      if (m.phase === "lobby" || m.game !== "codes") next.codes = null;
      if (m.phase === "lobby" || m.game !== "timeline") next.timeline = null;
      if (m.phase === "lobby" || m.game !== "dial") next.dial = null;
      if (m.phase === "lobby" || m.game !== "shade") next.shade = null;
      if (m.phase === "lobby" || m.game !== "harvest") next.harvest = null;
      if (m.phase === "lobby" || m.game !== "towns") next.towns = null;
      return next;
    }
    case "imposterWriting": {
      return { ...state, imposter: { ...(state.imposter ?? emptyImposter()), writing: m } };
    }
    case "imposterCard": {
      return { ...state, imposter: { ...(state.imposter ?? emptyImposter()), card: m } };
    }
    case "imposterRound": {
      return { ...state, imposter: { ...(state.imposter ?? emptyImposter()), writing: null, round: m, result: null } };
    }
    case "imposterResult": {
      return { ...state, imposter: { ...(state.imposter ?? emptyImposter()), writing: null, result: m } };
    }
    case "bluffRound":
      return { ...state, bluff: { ...emptyBluff(), round: m } };
    case "bluffOptions":
      return { ...state, bluff: { ...emptyBluff(), options: m } };
    case "bluffReveal":
      return { ...state, bluff: { ...emptyBluff(), reveal: m } };
    case "bluffResults":
      return { ...state, bluff: { ...(state.bluff ?? emptyBluff()), results: m } };
    case "thingsRound":
      return { ...state, things: { ...emptyThings(), round: m } };
    case "thingsBoard":
      return { ...state, things: { ...emptyThings(), board: m } };
    case "thingsReveal":
      return { ...state, things: { ...emptyThings(), reveal: m } };
    case "thingsResults":
      return { ...state, things: { ...(state.things ?? emptyThings()), results: m } };
    case "shadeRound":
      return { ...state, shade: { ...emptyShade(), round: m } };
    case "shadeReveal":
      return { ...state, shade: { ...emptyShade(), reveal: m } };
    case "shadeResults":
      return { ...state, shade: { ...(state.shade ?? emptyShade()), results: m } };
    case "harvestBoard":
      return { ...state, harvest: { board: m } };
    case "townsState":
      return { ...state, towns: { state: m, results: null, powerOptions: state.towns?.powerOptions?.turn === m.turn ? state.towns.powerOptions : null } };
    case "townsResults":
      return { ...state, towns: { state: state.towns?.state ?? null, results: m } };
    case "townsPowerOptions":
      return { ...state, towns: { state: state.towns?.state ?? null, results: state.towns?.results ?? null, powerOptions: m } };
    case "dialRound":
      return { ...state, dial: { ...emptyDial(), round: m } };
    case "dialReveal":
      return { ...state, dial: { ...emptyDial(), reveal: m } };
    case "dialResults":
      return { ...state, dial: { ...(state.dial ?? emptyDial()), results: m } };
    case "timelineRound":
      return { ...state, timeline: { ...emptyTimeline(), round: m } };
    case "timelineBets":
      return { ...state, timeline: { ...emptyTimeline(), bets: m } };
    case "timelineReveal":
      return { ...state, timeline: { ...emptyTimeline(), reveal: m } };
    case "timelineResults":
      return { ...state, timeline: { ...(state.timeline ?? emptyTimeline()), results: m } };
    case "codesSetup":
      return { ...state, codes: { ...emptyCodes(), setup: m } };
    case "codesBoard":
      return { ...state, codes: { ...emptyCodes(), board: m } };
    case "mindHand":
      return { ...state, mind: { ...(state.mind ?? emptyMind()), hand: m } };
    case "mindState":
      // A fresh deal clears the last level's result.
      return { ...state, mind: { ...(state.mind ?? emptyMind()), state: m, ...(m.last?.kind === "deal" ? { level: null } : {}) } };
    case "mindLevel":
      return { ...state, mind: { ...(state.mind ?? emptyMind()), level: m } };
    case "mindResults":
      return { ...state, mind: { ...(state.mind ?? emptyMind()), results: m } };
    case "mapRound":
      return { ...state, map: { ...emptyMap(), round: m } };
    case "mapTeamVote":
      return { ...state, map: { ...emptyMap(), vote: m } };
    case "mapBets":
      return { ...state, map: { ...emptyMap(), bets: m } };
    case "mapReveal":
      return { ...state, map: { ...emptyMap(), reveal: m } };
    case "mapResults":
      return { ...state, map: { ...(state.map ?? emptyMap()), results: m } };
    case "patchPrompts":
      return { ...state, patch: { ...emptyPatch(), prompts: m } };
    case "patchTurn": {
      // The same turn sent again (handed in, or a reconnect) keeps the edges already here.
      const was = state.patch?.turn;
      const edges = was && was.game === m.game && was.turn === m.turn ? state.patch!.edges : {};
      return { ...state, patch: { ...emptyPatch(), turn: m, edges } };
    }
    case "patchEdge": {
      const p = state.patch;
      if (!p?.turn || p.turn.game !== m.game || p.turn.turn !== m.turn) return state;
      return { ...state, patch: { ...p, edges: { ...p.edges, [m.side]: m.drawing } } };
    }
    case "patchSheet": {
      const was = state.patch?.sheet;
      const same = was && was.game === m.game && was.index === m.index;
      return { ...state, patch: same ? { ...state.patch!, sheet: m } : { ...emptyPatch(), sheet: m } };
    }
    case "patchSquare": {
      const p = state.patch;
      if (!p?.sheet || p.sheet.game !== m.game || p.sheet.index !== m.index) return state;
      return { ...state, patch: { ...p, squares: { ...p.squares, [m.square]: m.drawing } } };
    }
    case "patchVoting":
      return { ...state, patch: { ...(state.patch ?? emptyPatch()), voting: m, score: null } };
    case "patchScore":
      return { ...state, patch: { ...(state.patch ?? emptyPatch()), voting: null, score: m } };
    case "patchResults":
      return { ...state, patch: { ...(state.patch ?? emptyPatch()), results: m } };
    case "probeSetup":
      return { ...state, probe: { ...(state.probe ?? emptyProbe()), setup: m } };
    case "probeRack":
      return { ...state, probe: { ...(state.probe ?? emptyProbe()), rack: m.cards } };
    case "probeState":
      return { ...state, probe: { ...(state.probe ?? emptyProbe()), setup: null, state: m } };
    case "probeResults":
      return { ...state, probe: { ...(state.probe ?? emptyProbe()), results: m } };
    case "imposterResults": {
      return { ...state, imposter: { ...(state.imposter ?? emptyImposter()), results: m } };
    }
    case "tilesHand": {
      const t = state.tiles ?? emptyTiles();
      return { ...state, tiles: { ...t, hand: m.tiles, grid: m.grid, drew: m.drew, deal: t.deal + 1 } };
    }
    case "tilesProgress": {
      const t = state.tiles ?? emptyTiles();
      return { ...state, tiles: { ...t, bunch: m.bunch, players: m.players, peel: m.peel } };
    }
    case "tilesWords": {
      const t = state.tiles ?? emptyTiles();
      return { ...state, tiles: { ...t, badWords: m.bad, score: m.score } };
    }
    case "tilesBoards": {
      const t = state.tiles ?? emptyTiles();
      return { ...state, tiles: { ...t, boards: m.boards } };
    }
    case "tilesRefused": {
      const t = state.tiles ?? emptyTiles();
      return { ...state, tiles: { ...t, refused: { id: (t.refused?.id ?? 0) + 1, reason: m.reason, words: m.words } } };
    }
    case "tilesResults": {
      const t = state.tiles ?? emptyTiles();
      return { ...state, tiles: { ...t, results: { winner: m.winner, out: m.out, reason: m.reason, boards: m.boards } } };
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
/** The games in the lead among the people who will play (one, or several on a tie), and each game's votes. */
export const gameVotes = (v: RoomView): GameId[] => playingPlayers(v).flatMap((p) => p.vote ?? []);
export const leadingGamesOf = (v: RoomView): GameId[] => leadingGames(gameVotes(v));
export const voteCounts = (v: RoomView): Record<GameId, number> => countGameVotes(gameVotes(v));
/** How many more players the game in the lead needs before the host can start (0 = ready). */
/** How many players too many there are for the game in the lead (0 = fine). */
export const playersOver = (v: RoomView): number =>
  Math.max(0, playingPlayers(v).length - Math.max(...leadingGamesOf(v).map((g) => GAME_MAX_PLAYERS[g])));
export const playersNeeded = (v: RoomView): number =>
  Math.max(0, Math.min(...leadingGamesOf(v).map((g) => GAME_MIN_PLAYERS[g])) - playingPlayers(v).length);
/** This device's own vote, if it has one. */
export const myVote = (v: RoomView): GameId | null => v.players.find((p) => p.id === v.you)?.vote ?? null;
export const botCount = (v: RoomView): number => v.players.filter((p) => p.bot && p.status !== "left").length;
/** True while this device still owes work for the current round. */
export const owesWork = (v: RoomView): boolean =>
  v.task !== null && v.task.kind !== "wait" && v.submittedRound !== v.round && v.status !== "closed";
