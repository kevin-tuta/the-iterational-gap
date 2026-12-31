import type { Avatar, CodesClue, CodesEvent, CodesKind, CodesTeam, CodesTurn, Drawing, Emoji, GameId, GeoBox, LatLon, MapContinent, MapKind, MapLevel, MapTeamMode, MindEvent, ModeKey, ModeValue, Phase, PlayerId, ProbeEvent, Reaction, Settings, StepId, ThingsEvent, Tile, TileCell, TimelineCard, TimelineGuess, ShadeSquare, HarvestDev, HarvestEvent, HarvestHarbour, HarvestHex, HarvestOffer, HarvestResource, HarvestSize, HarvestStage, TownsEffects, TownsEvent, TownsFeature, TownsKind, TownsPiece, TownsPlaced, TownsPowers } from "@dtg/protocol";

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
  /** A time within a phase that a game wants to be woken at (Pinpoint's next clue), or null. */
  tickAt?: number | null;
  /** When the host role passes on if the host has not reconnected. */
  hostHandoffAt: number | null;
  game: GameState | null;
  /** Reconnect tokens of kicked players; they cannot rejoin this room. */
  banned: string[];
  /** Big screens that have joined. Absent in rooms saved before screens could host. */
  screens?: ScreenState[];
  /** connection id → big screen id. */
  screenConns?: Record<string, string>;
  /** The big screen that hosts (one does whenever one is connected); then `hostId` is null. */
  hostScreen?: string | null;
  /** The host's pick for the next game (absent until they make one). */
  pick?: GameId;
  /** In setup: each player's votes on the chosen game's modes. */
  modeVotes?: Record<PlayerId, Partial<Record<ModeKey, ModeValue>>>;
  /** While a game runs: the settings as the host left them, before the rules for modes that don't go together were applied. */
  hostSettings?: Settings | null;
  /** The game being played; null or absent in the lobby. `game` below is Drawing Telephone's own state. */
  gameId?: GameId | null;
  /** The word tile game's state while one is being played or its results are showing. */
  tiles?: TilesState | null;
  /** Imposter's state while a game of it is being played or its results are showing. */
  imposter?: ImposterState | null;
  /** Letter Probe's state while a game of it is being played or its results are showing. */
  probe?: ProbeState | null;
  /** Fake Definitions' state while a game of it is being played or its results are showing. */
  bluff?: BluffState | null;
  /** Who Wrote That?'s state while a game of it is being played or its results are showing. */
  things?: ThingsState | null;
  /** Patchwork's state while a game of it is being played or its results are showing. */
  patch?: PatchState | null;
  /** Pinpoint's state while a game of it is being played or its results are showing. */
  map?: MapState | null;
  /** In Sync's state while a game of it is being played or its results are showing. */
  mind?: MindState | null;
  /** Cover Names' state while a game of it is being played or its results are showing. */
  codes?: CodesState | null;
  /** Then & Now's state while a game of it is being played or its results are showing. */
  timeline?: TimelineState | null;
  /** On the Dial's state while a game of it is being played or its results are showing. */
  dial?: DialState | null;
  /** Shade Hunt's state while a game of it is being played or its results are showing. */
  shade?: ShadeState | null;
  /** Hex Harvest's state while a game of it is being played or its results are showing. */
  harvest?: HarvestState | null;
  /** Tile Towns' state while a game of it is being played or its results are showing. */
  towns?: TownsState | null;
  /** Testing bots: what each bot will do next and when (absent in rooms saved before bots existed). */
  bots?: BotsState;
}

export type HarvestHand = Record<HarvestResource, number>;

/** Hex Harvest: the board, everyone's pieces and cards, and where the turn has got to. */
export interface HarvestState {
  size: HarvestSize;
  hexes: HarvestHex[];
  harbours: HarvestHarbour[];
  robber: number;
  /** What stands on each corner and edge (indexed as in `harvestGeometry`). */
  vertices: ({ owner: PlayerId; city: boolean } | null)[];
  edges: (PlayerId | null)[];
  /** The seats in turn order (players who leave are taken out), and each player's colour. */
  order: PlayerId[];
  colours: Record<PlayerId, number>;
  hands: Record<PlayerId, HarvestHand>;
  /** Development cards not yet played, with the turn each was bought on (0 for none yet). */
  dev: Record<PlayerId, { card: HarvestDev; turn: number }[]>;
  knights: Record<PlayerId, number>;
  bank: HarvestHand;
  deck: HarvestDev[];
  /** Whose turn it is (an index into `order`), and how many turns have been played (0 while setting up). */
  turn: number;
  turnNo: number;
  stage: HarvestStage;
  /** Setting up: who places, in snake order, how far it has got, and the settlement just placed. */
  setup: PlayerId[];
  setupAt: number;
  lastSettlement: number | null;
  dice: [number, number] | null;
  /** After a 7: cards each player still has to put back. */
  discards: Record<PlayerId, number>;
  /** Where the turn goes back to once the robber has moved (a knight can come before the roll). */
  afterRobber: "roll" | "main";
  devPlayed: boolean;
  freeRoads: number;
  offer: HarvestOffer | null;
  offerSeq: number;
  /** Offers the active player has posted this turn. */
  offers: number;
  /** The build phase between turns (5–6 players): who is still to build, the one building now first. */
  special: PlayerId[];
  longestRoad: PlayerId | null;
  largestArmy: PlayerId | null;
  /** Counts every change, so a bot knows when there is something new to do. */
  ver: number;
  seq: number;
  last: HarvestEvent | null;
  log: HarvestEvent[];
  winner: PlayerId | null;
}

/** Tile Towns: the map, the pieces on it, the tiles still to draw, and whose turn it is. */
export interface TownsState {
  /** Who plays, in turn, and whose turn it is (an index into `order`). Turns taken so far. */
  order: PlayerId[];
  seat: number;
  turn: number;
  /** The tiles still to draw, the next first (the river's first while it lasts), and the one drawn. */
  stack: TownsKind[];
  tile: TownsKind | null;
  /** Followers each player has (absent in rooms saved before there was a choice: the base game's). */
  followers?: number;
  /** Playing with hands: whether, and each player's tiles once they are dealt (after the river). */
  handMode?: boolean;
  hands?: Record<PlayerId, TownsKind[]> | null;
  /** Finished roads, cities, monasteries and gardens, and who scored them (nodes as `tile * 16 + seg`). */
  built?: { players: PlayerId[]; nodes: number[] }[];
  /** The last tile each player laid (an index into `tiles`). */
  latest?: Record<PlayerId, number>;
  /** Playing with power pieces: what each player has, and what powers have left on the map. */
  powers?: Record<PlayerId, TownsPowers> | null;
  effects?: TownsEffects;
  tiles: TownsPlaced[];
  pieces: TownsPiece[];
  /** The river's last bend (1 right, 3 left), or null. */
  bend: number | null;
  scores: Record<PlayerId, number>;
  /** Each player's points by where they came from. */
  tally: Record<PlayerId, Record<TownsFeature, number>>;
  /** The last turn's scoring and tiles put away, for the banners; numbered so each shows once. */
  last: TownsEvent | null;
  events: number;
  /** Once the game is over: what scored at the end. */
  end: TownsEvent["scores"] | null;
}

/** Shade Hunt: a square of the colour grid a round, a cue giver who knows which, and everyone else's picks. */
export interface ShadeState {
  round: number;
  rounds: number;
  /** Seconds to pick a square, and how many clues a round has (2 with a second clue): the host's settings when the game started. */
  seconds: number;
  stages: number;
  /** Who gives the clues, in turn (players who join later go on the end), and where the turn has got to. */
  order: PlayerId[];
  turn: number;
  cue: PlayerId;
  target: ShadeSquare;
  /** Which clue the round is on (1 or 2), and the clues given. */
  stage: number;
  clues: string[];
  /** Everyone in the round but the cue giver (those who leave are taken out), and the picks, one a player for each clue. */
  players: PlayerId[];
  picks: { player: PlayerId; stage: number; square: ShadeSquare }[];
  /** The round just scored: what the cue giver earned. */
  cuePoints: number | null;
  scores: Record<PlayerId, number>;
}

/** On the Dial: a scale a round, a reader who knows where the target is, and everyone else's dials. */
export interface DialState {
  round: number;
  /** Seconds to turn the dial: the host's setting when the game started. */
  seconds: number;
  /** The scales dealt for the game, one a round, as [left, right]. */
  scales: (readonly [string, string])[];
  /** Who reads, in turn (players who join later go on the end), and where the turn has got to. */
  order: PlayerId[];
  turn: number;
  reader: PlayerId;
  target: number;
  clue: string | null;
  /** Everyone in the round but the reader (those who leave are taken out), and the dial each has set. */
  players: PlayerId[];
  dials: Record<PlayerId, number>;
  /** The round just scored: what each dial earned, and the reader. */
  result: { points: Record<PlayerId, number>; readerPoints: number } | null;
  scores: Record<PlayerId, number>;
}

/** Then & Now: a timeline that starts with one card and takes one more each round. */
export interface TimelineState {
  round: number;
  /** Seconds to guess, placing or years, and whether bets follow the guesses: the host's settings when the game started. */
  seconds: number;
  guess: TimelineGuess;
  bets: boolean;
  /** The cards dealt for the game, one a round, and the timeline so far, sorted by year. */
  cards: TimelineCard[];
  line: TimelineCard[];
  /** Players in the current round (those who leave are taken out). */
  players: PlayerId[];
  /** This round: where each player placed the card, or the year they guessed, and the year each backed. */
  slots: Record<PlayerId, number>;
  years: Record<PlayerId, number>;
  backs: Record<PlayerId, number>;
  /** The round just scored: the spots that were right, where the card went, and what each player earned. */
  result: { right: number[]; at: number; points: Record<PlayerId, number>; betPoints: Record<PlayerId, number> } | null;
  scores: Record<PlayerId, number>;
}

/** Cover Names: two teams, a table of words, and whose turn it is. */
export interface CodesState {
  teams: Record<PlayerId, CodesTeam>;
  spymaster: Record<CodesTeam, PlayerId | null>;
  /** The words on the table, what each one is, and whether it has been picked. Empty until play starts. */
  words: string[];
  key: CodesKind[];
  shown: boolean[];
  turn: CodesTeam;
  stage: "clue" | "guess";
  clue: CodesClue | null;
  /** Picks the team has left this turn (one more than the clue's number to start with), and how many it has made. */
  picksLeft: number;
  picksMade: number;
  /** Seconds for a clue, and for the guessing (0 is no clock): the host's setting when the game started. */
  turnSeconds: number;
  turns: CodesTurn[];
  seq: number;
  last: CodesEvent | null;
  over: { winner: CodesTeam; reason: "found" | "assassin" | "left" } | null;
}

/** In Sync: hands of numbered cards, played in rising order one level at a time. */
export interface MindState {
  level: number;
  levels: number;
  lives: number;
  stars: number;
  /** How long after a higher card a lower one can still go under it (the host's setting when the game started). */
  graceMs: number;
  /** Players dealt into the current level (those who leave are taken out). */
  players: PlayerId[];
  /** Each player's cards, lowest first. */
  hands: Record<PlayerId, number[]>;
  /** Cards played this level, in order. */
  pile: { card: number; player: PlayerId }[];
  /** Plays that have arrived and are waiting to be settled: the card, and the server time it was tapped. */
  pending: { player: PlayerId; card: number; stamp: number }[];
  /** Players who want to use a throwing star. */
  starVotes: PlayerId[];
  /** Nobody can play until this server time (after a deal or a mistake). */
  pausedUntil: number;
  /** Counts events. */
  seq: number;
  last: MindEvent | null;
  mistakes: number;
  /** What the level just finished earned. */
  reward?: "star" | "life" | null;
  over: { won: boolean } | null;
}

/** One thing to find. `countries` is set when the answer is a whole country (or any one of several) rather than a spot. */
export interface MapQuestion {
  kind: MapKind;
  title: string;
  detail: string | null;
  /** The answer as shown afterwards, e.g. "Nairobi, Kenya". */
  answer: string;
  /** Names in the outline data. A pin inside any of them is on the answer; empty when the answer is the spot below. */
  countries: readonly string[];
  /** What the prompt shows in place of `title`, when the title would give the answer away (a flag's country). */
  shown?: string;
  /** A picture to show with the prompt (a path on the site), if it has one. */
  image: string | null;
  /** How hard it is to find. */
  level: MapLevel;
  /** The spot itself, or the middle of the (first) country, for the map to centre on. */
  lat: number;
  lon: number;
  continents: readonly MapContinent[];
  /** For a spot: the country it is in, as players see it (a clue, with hints over time), and by its name in the outline data. */
  where?: string;
  atlas?: string;
  /** In a game zoomed in on one country: what to call the thing asked for ("Where is this state?"), and what a first clue calls it. */
  ask?: string;
  local?: string;
  /** How likely it is to come up, next to the others of its kind. */
  weight: number;
  /** Questions that share a group give each other away (a city and its country's capital), so a game asks only one of them. */
  group?: string;
}

/** A pin in Pinpoint, as measured when it came in. Its points are final once the round ends. */
export interface MapGuess {
  lat: number;
  lon: number;
  /** Whole kilometres off (0 when it counts as on the answer); on a city's streets, to ten metres. */
  km: number;
  /** The spot the distance was measured to. */
  to: LatLon;
  points: number;
  /** How much of `points` was for speed. */
  speed: number;
  /** How long after the map opened the pin came in. */
  ms: number;
  /** With hints over time: the clue (1-based) it was dropped on. */
  clue: number | null;
}

/** Pinpoint: a deck of places dealt at the start, one a round. */
export interface MapState {
  round: number;
  /** Seconds to pin once the map has opened, and how long the prompt shows alone first. */
  seconds: number;
  pauseMs: number;
  /** Whether a quick pin earns the bonus for speed. */
  speedBonus: boolean;
  /** Only the closest pin scores. */
  closest: boolean;
  /** Hints over time: the clue on show (1-based), or 0 when the game has none. */
  clue: number;
  /** Elimination: the players still in, or null when it is off. */
  alive: PlayerId[] | null;
  /** The round just scored: who won it (closest wins), and who went out (elimination). */
  winner: PlayerId | null;
  out: PlayerId[];
  /** Teams: how a team's pins become its score ("off" without teams), who is on each, and each team's points. */
  teamMode: MapTeamMode;
  teams: PlayerId[][] | null;
  teamScores: number[];
  /** Teams voting on a pin: who has a vote this round, and whose pin each has voted for. */
  voters: PlayerId[];
  picks: Record<PlayerId, PlayerId>;
  /** The round just scored, by team: its points, and whose pin counted when one pin does. */
  teamRound: { team: number; points: number; pin: PlayerId | null }[] | null;
  /** Bets: whether they are on, whose pin each player backed this round, and what each bet earned once scored. */
  bets: boolean;
  backs: Record<PlayerId, PlayerId>;
  betPoints: Record<PlayerId, number> | null;
  /** How fast points fall away with distance, how close counts as on the answer, and the map every round opens on, for where the game is played. */
  scaleKm: number;
  freeKm: number;
  view: GeoBox;
  deck: MapQuestion[];
  /** Players in the current round (those who leave are taken out). */
  players: PlayerId[];
  /** Server time the current round's map opens. */
  openAt: number;
  guesses: Record<PlayerId, MapGuess>;
  /** Pins on the map but not sent for good: they count if time runs out. Missing in rooms saved before this was kept. */
  placed?: Record<PlayerId, LatLon>;
  scores: Record<PlayerId, number>;
}

/** One drawn square of a Patchwork sheet. `by` is null when it was left blank. */
export interface PatchSquare {
  by: PlayerId | null;
  /** The turn it was drawn in: the sheet is shown in this order. */
  turn: number;
  drawing: Drawing;
}

/** A Patchwork sheet: one player's prompt, and a square per cell (null until drawn). */
export interface PatchSheet {
  id: number;
  author: PlayerId;
  prompt: string;
  squares: (PatchSquare | null)[];
}

/** The sheet on show in Patchwork: its time-lapse, then its rating, then its score. */
export interface PatchReveal {
  /** Sheet ids in the order they are shown, and which one is up. */
  order: number[];
  index: number;
  startAt: number;
  voters: PlayerId[];
  /** voter → stars. */
  votes: Record<PlayerId, number>;
  /** Set when the rating closes. */
  result: { average: number; stars: number[]; points: Record<PlayerId, number> } | null;
}

/** Patchwork: prompts, then a turn per square with everyone drawing at once, then the sheets one by one. */
export interface PatchState {
  games: number;
  game: number;
  cols: number;
  rows: number;
  drawSeconds: number;
  /** Players in this game (those who leave are taken out). */
  players: PlayerId[];
  /** While prompts are written: what each player has sent so far. */
  written: Record<PlayerId, string>;
  sheets: PatchSheet[];
  turn: number;
  /** This turn: where each player draws, and whether they have handed it in. */
  jobs: Record<PlayerId, { sheet: number; square: number; done: boolean }>;
  /** The sheet each player drew on last turn (they get a different one next). */
  last: Record<PlayerId, number>;
  reveal: PatchReveal | null;
  scores: Record<PlayerId, number>;
  /** Prompts the room has dealt, so it doesn't deal one twice. */
  dealt: string[];
}

/** One answer in Who Wrote That?: who wrote it, and who matched it to them (null while unmatched). */
export interface ThingsAnswer {
  id: number;
  text: string;
  author: PlayerId;
  by: PlayerId | null;
  /** Its writer left the room: it is shown as theirs, and nobody scores it. */
  gone?: boolean;
}

/** One round of Who Wrote That?: a prompt, what everyone wrote, then the guessing. */
export interface ThingsRound {
  prompt: string;
  /** While writing: everyone in the round. Once the guessing starts: those who wrote an answer, in turn order. */
  players: PlayerId[];
  written: Record<PlayerId, string>;
  /** Set when writing closes: the answers, shuffled. */
  answers: ThingsAnswer[] | null;
  turn: PlayerId | null;
  last: ThingsEvent | null;
  seq: number;
  /** The last writer left unmatched. */
  survivor: PlayerId | null;
  points: Record<PlayerId, number>;
}

export interface ThingsState {
  rounds: number;
  round: number;
  /** Indexes into the prompt list, shuffled; taken from the end. */
  deck: number[];
  scores: Record<PlayerId, number>;
  current: ThingsRound | null;
}

/** One definition on offer in Fake Definitions: the real one, or a fake with whoever wrote it. */
export interface BluffOption {
  id: number;
  text: string;
  real: boolean;
  authors: PlayerId[];
}

/** One round of Fake Definitions: a word, what everyone wrote, then what everyone picked. */
export interface BluffRound {
  word: string;
  definition: string;
  /** Players in the round (those who leave are taken out). */
  players: PlayerId[];
  /** What each player has written so far. */
  written: Record<PlayerId, string>;
  /** Set when writing closes: the definitions on offer, shuffled. */
  options: BluffOption[] | null;
  /** Players who wrote the real definition themselves; they score for it and don't pick. */
  knew: PlayerId[];
  /** voter → option id. */
  votes: Record<PlayerId, number>;
  /** Set when picking closes. */
  points: Record<PlayerId, number> | null;
}

export interface BluffState {
  rounds: number;
  round: number;
  /** Indexes into the word list, shuffled; taken from the end. */
  deck: number[];
  scores: Record<PlayerId, number>;
  current: BluffRound | null;
}

/** A player's rack in Letter Probe: the word, its cards (dots included) and which are face up. */
export interface ProbeRack {
  word: string;
  cards: string[];
  up: boolean[];
}

/** Letter Probe: everyone hides a word, then takes turns asking the others for letters. */
export interface ProbeState {
  /** Players in the game, in turn order. */
  players: PlayerId[];
  /** While words are chosen: what each player has set so far. */
  chosen: Record<PlayerId, { word: string; before: number; after: number }>;
  racks: Record<PlayerId, ProbeRack>;
  scores: Record<PlayerId, number>;
  /** Whose turn it is (null while words are chosen, and when the game is over). */
  turn: PlayerId | null;
  /** A letter asked for that its holder has more than once: they choose which of `slots` to turn over. */
  pending: { asker: PlayerId; target: PlayerId; letter: string; slots: number[] } | null;
  /** Once only one word has cards face down: whose, the turns the others have left, and whoever is mid-turn (that turn is not counted). */
  final: { survivor: PlayerId; left: Record<PlayerId, number>; free: PlayerId | null } | null;
  /** What happened last, for everyone to see. */
  last: ProbeEvent | null;
  /** Counts events. */
  seq: number;
  /** Letters asked of each player so far (bots use it so as not to ask twice; it is never sent to anyone). */
  asked: Record<PlayerId, string[]>;
  /** Letters each player was asked for and didn't have. Sent to everyone when `hideAsked` is on (the host's setting when the game started). */
  missed?: Record<PlayerId, string[]>;
  hideAsked?: boolean;
  /** Set when the game ends: what outlasting the rest earned, if anyone did. */
  over: { survivor: { player: PlayerId; points: number } | null } | null;
}

/** A word in Imposter's pool. Whoever wrote it can't be the imposter in the round that uses it. */
export interface ImposterWord {
  category: string;
  text: string;
  /** Usually one player; more when several wrote the same word. */
  authors: PlayerId[];
  used: boolean;
}

/** One round of Imposter: a word, an imposter, and the vote. Kept after the round for the final results. */
export interface ImposterRoundState {
  category: string;
  word: string;
  /** Players dealt in (those who leave are taken out). */
  players: PlayerId[];
  imposter: PlayerId;
  /** Who gives the first clue. */
  starter: PlayerId;
  /** voter → who they think the imposter is. */
  votes: Record<PlayerId, PlayerId>;
  /** Players who want the round to end. */
  ending: PlayerId[];
  /** Seconds the running countdown started at (null when none is running). */
  countdownSeconds: number | null;
  over: boolean;
  /** The imposter had more votes than anyone else. */
  found: boolean;
  /** The imposter was not found and owned up afterwards. */
  revealed: boolean;
  /** The imposter left the room, which ended the round with no points. */
  left: boolean;
  points: Record<PlayerId, number>;
  /** Word-grid mode: the topic card's sixteen words. */
  grid?: string[];
  /** Word-grid mode, when the imposter was found: their guess at the word, and what they named. */
  guess?: "pending" | "right" | "wrong";
  said?: string | null;
}

/** Imposter: players write a pool of words, then each round draws one and deals everyone a card. */
export interface ImposterState {
  /** Rounds this game will play. */
  rounds: number;
  /** The current round's place in `history`; -1 while words are being written. */
  round: number;
  /** Players write their own categories (otherwise they pick from those offered). */
  own: boolean;
  /** Big screens get the vote as it stands. */
  showVotes: boolean;
  /** Words each writer is asked for. */
  need: number;
  /** Players asked to write words. */
  writers: PlayerId[];
  /** offers[player][n]: the categories to pick that player's word n from. */
  offers: Record<PlayerId, string[][]>;
  written: Record<PlayerId, number>;
  pool: ImposterWord[];
  history: ImposterRoundState[];
  /** Word-grid mode: topic cards still to deal (indexes, shuffled; taken from the end), and whether a found imposter gets a guess. */
  topics?: number[];
  guessOn?: boolean;
}

/** The word tile game: each player races to fit all their tiles into their own grid of words. */
export interface TilesState {
  /** Letters still to be drawn (taken from the end). */
  bunch: string[];
  /** Id for the next tile drawn. */
  nextTile: number;
  /** Players in the game. */
  players: PlayerId[];
  hands: Record<PlayerId, Tile[]>;
  /** Where each player last said their tiles sit. */
  grids: Record<PlayerId, TileCell[]>;
  peels: Record<PlayerId, number>;
  lastPeel: { player: PlayerId; at: number } | null;
  /** Scrabble mode (set from the host's settings when the game starts): boards are scored and the best score wins. */
  scrabble?: boolean;
  /** Big screens get every board as it changes. */
  showBoards?: boolean;
  /** Set when the game ends: who went out, or nobody when time ran out. */
  over: { winner: PlayerId | null; reason: "bananas" | "time" } | null;
  /** Testing bots: moves each has made, so every next move is a new task. */
  botMoves?: Record<PlayerId, number>;
}

/** A bot's next move: `key` names the task ("r3" = round 3, "v2" = votes on story 2, "fav") so it is done once per game. */
export interface BotPlan {
  key: string;
  at: number;
}

export interface BotsState {
  plan: Record<PlayerId, BotPlan>;
  /** The last task key each bot finished. Cleared in the lobby, so keys never carry over between games. */
  done: Record<PlayerId, string>;
}

/** A big-screen display. Its token lets it take its host role back after a refresh. */
export interface ScreenState {
  id: string;
  token: string;
  /** Join order: the longest-present screen hosts first. */
  order: number;
  connected: boolean;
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
  /** A computer player added for testing: never connected over a socket, never host. */
  bot?: boolean;
  /** Their colour in every game (an index into PLAYER_COLOURS); nobody else still in the room has it. */
  colour?: number;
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
  /** Stories are longer than the player count, so players may work on a story again (never twice in a row). */
  revisit?: boolean;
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
  /** When they were (the next story can't start for REVEAL_MIN_SHOW_MS after). */
  unmaskAt?: number;
}

export interface VoteRecord {
  story: number;
  voter: PlayerId;
  step: StepId;
  reaction: Reaction;
}

/** What a player earned over a game, for the awards. */
export interface Tally {
  up: number;
  down: number;
  /** Their drawings that the next guess matched (as voted). */
  matchedDrawings: number;
  /** Their guesses voted a match. */
  matchedGuesses: number;
  favourites: number;
}

export const emptyTally = (): Tally => ({ up: 0, down: 0, matchedDrawings: 0, matchedGuesses: 0, favourites: 0 });

export type EmojiCounts = Partial<Record<Emoji, number>>;
