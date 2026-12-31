import { z } from "zod";
import { DrawingSchema } from "./drawing.js";
import { BLUFF } from "./bluff.js";
import { CODES, CodesClueSchema, CodesEventSchema, CodesKindSchema, CodesTeamSchema, CodesTurnSchema } from "./codes.js";
import { GameIdSchema } from "./games.js";
import { IMPOSTER } from "./imposter.js";
import { PROBE, ProbeAskSchema, ProbeEventSchema } from "./probe.js";
import { LIMITS } from "./limits.js";
import { GeoBoxSchema, LatLonSchema, MapPromptSchema } from "./map.js";
import { MindEventSchema } from "./mind.js";
import { PATCH, PatchSideSchema } from "./patch.js";
import { ModeKeySchema, ModeValueSchema, ModeVoteSchema } from "./modes.js";
import { SettingsSchema } from "./settings.js";
import {
  AvatarSchema,
  AwardSchema,
  EmojiSchema,
  PhaseSchema,
  PlayerIdSchema,
  PublicPlayerSchema,
  ReactionSchema,
  RoomSnapshotSchema,
  ScoreLineSchema,
  StepIdSchema,
  StoryStepSchema,
  TaskSchema,
} from "./state.js";
import { THINGS, ThingsEventSchema } from "./things.js";
import { TileSchema, TilesGridSchema, TilesRefusalSchema } from "./tiles.js";
import { TimelineCardSchema, TimelineGuessSchema, TimelineYearSchema } from "./timeline.js";
import { DIAL, DialValueSchema } from "./dial.js";
import { SHADE, ShadeSquareSchema } from "./shade.js";
import { HarvestCardsSchema, HarvestDevSchema, HarvestEventSchema, HarvestHarbourSchema, HarvestHexSchema, HarvestMovesSchema, HarvestOfferSchema, HarvestPieceSchema, HarvestPlayerSchema, HarvestResourceSchema, HarvestStageSchema } from "./harvest.js";
import { TownsClaimSchema, TownsEffectsSchema, TownsEventSchema, TownsHeldSchema, TownsPowerUseSchema, TownsKindSchema, TownsMoveSchema, TownsOptionSchema, TownsPieceSchema, TownsPlacedSchema, TownsRotSchema, TownsScoreSchema, TownsSeatSchema, TownsTallySchema } from "./towns.js";

/** Bump on any incompatible change. A client on an older version is asked to refresh. */
export const PROTOCOL_VERSION = 28;

const v = z.literal(PROTOCOL_VERSION);
const msg = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.object({ v, type: z.literal(type), ...shape }).strict();

/* ------------------------------------------------------------------ client → server */

export const ClientMessageSchema = z.discriminatedUnion("type", [
  msg("join", {
    role: z.enum(["player", "display"]),
    name: z.string().trim().min(1).max(LIMITS.nameMax).optional(),
    avatar: AvatarSchema.optional(),
    /** Secret reconnect token from a previous `welcome`, when rejoining. */
    token: z.string().min(16).max(64).optional(),
  }),
  /** Clock sync: a few round-trips on join and reconnect. */
  msg("timeSync", { clientSent: z.number() }),
  msg("updateSettings", { settings: SettingsSchema.partial() }),
  /** In the lobby: the host picks the next game. */
  msg("pickGame", { game: GameIdSchema }),
  /** The host goes on with the picked game: the room moves to its setup. */
  msg("startGame", {}),
  /** In setup: the host starts the chosen game, or goes back to picking a game. */
  msg("beginGame", {}),
  msg("backToGames", {}),
  /** In setup: this player's vote on one of the game's modes (null takes it back). The host decides. */
  msg("voteMode", { key: ModeKeySchema, value: ModeValueSchema.nullable() }),
  /** In setup: the host sets every mode to what most players voted for. */
  msg("applyModeVotes", {}),
  /** Before a game starts: this player changes their name. */
  msg("rename", { name: z.string().trim().min(1).max(LIMITS.nameMax) }),
  /** Pick your colour (an index into PLAYER_COLOURS); one somebody else has is refused. */
  msg("setColour", { colour: z.number().int().min(0).max(29) }),
  msg("submitPrompt", {
    round: z.number().int().min(0),
    text: z.string().max(LIMITS.promptMax),
    /** Mix mode: ask for a curated prompt instead. */
    surprise: z.boolean().optional(),
  }),
  msg("submitDrawing", { round: z.number().int().min(0), drawing: DrawingSchema }),
  msg("submitGuess", { round: z.number().int().min(0), text: z.string().max(LIMITS.guessMax) }),
  msg("storyVotes", {
    story: z.number().int().min(0),
    votes: z.array(z.object({ step: StepIdSchema, reaction: ReactionSchema })).max(200),
  }),
  msg("reactions", { counts: z.record(EmojiSchema, z.number().int().min(1).max(50)) }),
  msg("favouriteVote", { step: StepIdSchema }),
  msg("comment", { text: z.string().trim().min(1).max(LIMITS.commentMax) }),
  msg("advanceReveal", {}),
  msg("kick", { player: PlayerIdSchema }),
  msg("leave", {}),
  msg("playAgain", {}),
  /** The host hands the host crown to another player (the big screen, if one hosts, keeps hosting too). */
  msg("makeHost", { player: PlayerIdSchema }),
  /** Mid-game: the host stops the game and takes everyone back to the lobby. */
  msg("endGame", {}),
  /** Word tiles: saves where this player's tiles sit (sent as they move them, so a refresh or the results show it). */
  msg("tilesGrid", { grid: TilesGridSchema }),
  /** Word tiles: "Peel!" — every tile is in one grid of real words, so everyone draws a tile. With the bunch run out, it wins. */
  msg("tilesPeel", { grid: TilesGridSchema }),
  /** Word tiles: "Dump!" — puts one tile back in the bunch and draws three. */
  msg("tilesDump", { tile: z.number().int().min(0) }),
  /** Imposter, before the first round: one word for the pool, with its category (one of those offered, or the player's own). */
  msg("imposterWord", { category: z.string().max(IMPOSTER.categoryMax), text: z.string().max(IMPOSTER.wordMax) }),
  /** Imposter: the host starts the first round before everyone has finished writing. */
  msg("imposterBegin", {}),
  /** Imposter: who this player thinks the imposter is (null takes the vote back). It can change until the round ends. */
  msg("imposterVote", { target: PlayerIdSchema.nullable() }),
  /** Imposter: this player wants the round to end (or no longer does). */
  msg("imposterEnd", { end: z.boolean() }),
  /** Imposter, after a round the imposter got away with: every phone has this button, and only the imposter's does anything. */
  msg("imposterReveal", {}),
  /** Imposter, with a word grid: the found imposter names the word they think was the secret one. */
  msg("imposterGuess", { word: z.string().max(IMPOSTER.wordMax) }),
  /** Imposter: the host moves on from a round's result to the next round, or to the final results. */
  msg("imposterNext", {}),
  /** Letter Probe, before play: this player's secret word and the dots to put before and after it. It can be sent again to change it. */
  msg("probeWord", { word: z.string().max(PROBE.maxWord), before: z.number().int().min(0).max(PROBE.maxDots), after: z.number().int().min(0).max(PROBE.maxDots) }),
  /** Letter Probe, on your turn: ask one opponent for a letter (or a dot). */
  msg("probeAsk", { target: PlayerIdSchema, letter: ProbeAskSchema }),
  /** Letter Probe, when asked for a letter you hold more than once: the slot of the card to turn over. */
  msg("probeExpose", { slot: z.number().int().min(0).max(PROBE.slots - 1) }),
  /** Letter Probe, at any time: guess an opponent's whole word. */
  msg("probeGuess", { target: PlayerIdSchema, word: z.string().max(PROBE.maxWord) }),
  /** Fake Definitions: this player's made-up definition of the round's word. It can be sent again until time is up. */
  msg("bluffDefinition", { text: z.string().max(BLUFF.definitionMax) }),
  /** Fake Definitions: the definition this player thinks is the real one. It can change until the picking closes. */
  msg("bluffVote", { option: z.number().int().min(0) }),
  /** Fake Definitions: the host moves on from a reveal to the next word, or to the final results. */
  msg("bluffNext", {}),
  /** Who Wrote That?: this player's answer to the round's prompt. It can be sent again until time is up. */
  msg("thingsAnswer", { text: z.string().max(THINGS.answerMax) }),
  /** Who Wrote That?, on your turn: this answer was written by this player. */
  msg("thingsGuess", { answer: z.number().int().min(0), player: PlayerIdSchema }),
  /** Who Wrote That?: the host moves on from a reveal to the next prompt, or to the final results. */
  msg("thingsNext", {}),
  /** Patchwork: this player's prompt for their sheet. It can be sent again until time is up; empty asks the room for one. */
  msg("patchPrompt", { text: z.string().max(PATCH.promptMax) }),
  /** Patchwork: the square this player was given this turn. */
  msg("patchDrawing", { turn: z.number().int().min(0), drawing: DrawingSchema }),
  /** Patchwork: this player's rating of the sheet on show. It can change until the rating closes. */
  msg("patchVote", { sheet: z.number().int().min(0), stars: z.number().int().min(0).max(PATCH.maxStars) }),
  /** Patchwork: the host moves on from a sheet's score to the next sheet, the next game, or the final results. */
  msg("patchNext", {}),
  /** Pinpoint: where this player's pin is now, not sent for good yet. It can move until then, and counts if time runs out. */
  msg("mapPlace", { round: z.number().int().min(0), lat: LatLonSchema.shape.lat, lon: LatLonSchema.shape.lon }),
  /** Pinpoint: this player's pin for the round. It is final. */
  msg("mapGuess", { round: z.number().int().min(0), lat: LatLonSchema.shape.lat, lon: LatLonSchema.shape.lon }),
  /** Pinpoint: the host moves on from an answer to the next place, or to the final results. */
  msg("mapNext", {}),
  /** Pinpoint, teams voting on a pin: the teammate whose pin this player wants to count. */
  msg("mapPick", { round: z.number().int().min(0), player: PlayerIdSchema }),
  /** Pinpoint, bets: the player whose pin this player backs as the closest. */
  msg("mapBet", { round: z.number().int().min(0), player: PlayerIdSchema }),
  /** In Sync: play this player's lowest card. `at` is the server time it was tapped, by the device's synced clock. */
  msg("mindPlay", { level: z.number().int().min(1), at: z.number().optional() }),
  /** In Sync: this player wants to use a throwing star (or no longer does). It is used when everyone holding cards agrees. */
  msg("mindStar", { on: z.boolean() }),
  /** In Sync: the host deals the next level. */
  msg("mindNext", {}),
  /** Cover Names, while teams are picked: join a team. */
  msg("codesTeam", { team: CodesTeamSchema }),
  /** Cover Names, while teams are picked: be your team's spymaster (or stop being it). */
  msg("codesSpymaster", { on: z.boolean() }),
  /** Cover Names, while teams are picked: the host deals the teams and spymasters again at random. */
  msg("codesShuffle", {}),
  /** Cover Names: the host starts play with the teams as they stand. */
  msg("codesBegin", {}),
  /** Cover Names, a spymaster on their turn: a one-word clue and how many words it points at. */
  msg("codesClue", { word: z.string().max(CODES.clueMax), count: z.number().int().min(1).max(CODES.maxCount) }),
  /** Cover Names, a guesser on their team's turn: pick this word. */
  msg("codesGuess", { card: z.number().int().min(0).max(CODES.size - 1) }),
  /** Cover Names, a guesser on their team's turn, after at least one pick: stop there. */
  msg("codesPass", {}),
  /** Then & Now, placing: the spot on the timeline this player puts the card (0 is before the first card). */
  msg("timelinePlace", { round: z.number().int().min(0), slot: z.number().int().min(0).max(100) }),
  /** Then & Now, guessing years: the year this player thinks it happened (negative is BC). */
  msg("timelineYear", { round: z.number().int().min(0), year: TimelineYearSchema }),
  /** Then & Now, bets: the guessed year this player backs as the closest. */
  msg("timelineBet", { round: z.number().int().min(0), year: TimelineYearSchema }),
  /** Then & Now: the host moves on from an answer to the next card, or to the final results. */
  msg("timelineNext", {}),
  /** On the Dial, the reader: the clue for this round's target. */
  msg("dialClue", { round: z.number().int().min(0), text: z.string().max(DIAL.clueMax) }),
  /** On the Dial, everyone but the reader: where this player sets the dial. */
  msg("dialGuess", { round: z.number().int().min(0), dial: DialValueSchema }),
  /** On the Dial: the host moves on from an answer to the next round, or to the final results. */
  msg("dialNext", {}),
  /** Shade Hunt, the cue giver: the clue (one word for the first, up to two for the second). */
  msg("shadeClue", { round: z.number().int().min(0), text: z.string().max(SHADE.clueMax) }),
  /** Shade Hunt, everyone but the cue giver: the square this player picks for this clue. */
  msg("shadePick", { round: z.number().int().min(0), stage: z.number().int().min(1).max(2), square: ShadeSquareSchema }),
  /** Shade Hunt: the host moves on from an answer to the next round, or to the final results. */
  msg("shadeNext", {}),
  /** Hex Harvest: put a road, settlement or city on this edge or corner (free while setting up). */
  msg("harvestBuild", { piece: HarvestPieceSchema, at: z.number().int().min(0).max(200) }),
  /** Hex Harvest, the active player: roll the dice. */
  msg("harvestRoll", {}),
  /** Hex Harvest, the active player: buy a development card. */
  msg("harvestBuyDev", {}),
  /** Hex Harvest, the active player: play a development card (two resources for year of plenty, one for monopoly). */
  msg("harvestPlay", { card: z.enum(["knight", "roads", "plenty", "monopoly"]), resources: z.array(HarvestResourceSchema).max(2) }),
  /** Hex Harvest, the active player: move the robber here, and take a card from this player (null when nobody is next to it). */
  msg("harvestRobber", { hex: z.number().int().min(0).max(40), victim: PlayerIdSchema.nullable() }),
  /** Hex Harvest, after a 7: the cards this player puts back. */
  msg("harvestDiscard", { cards: HarvestCardsSchema }),
  /** Hex Harvest, the active player: an open offer, from their side. A new one replaces the last. */
  msg("harvestOffer", { give: HarvestCardsSchema, want: HarvestCardsSchema }),
  msg("harvestCancelOffer", {}),
  /** Hex Harvest, anyone else: accept the open offer, turn it down, or counter it (terms from the active player's side). */
  msg("harvestAnswer", { offer: z.number().int().min(0), answer: z.enum(["accept", "decline", "counter"]), give: HarvestCardsSchema.optional(), want: HarvestCardsSchema.optional() }),
  /** Hex Harvest, the active player: trade with one of the players who accepted or countered. */
  msg("harvestTrade", { offer: z.number().int().min(0), with: PlayerIdSchema }),
  /** Hex Harvest, the active player: trade with the bank (4:1, or a harbour's rate). */
  msg("harvestBank", { give: HarvestResourceSchema, want: HarvestResourceSchema }),
  /** Hex Harvest: end the turn (or, in the build phase between turns, pass). */
  msg("harvestEnd", {}),
  /** Tile Towns, the player whose turn it is: where the drawn tile goes, turned how, and what they do with a piece. */
  msg("townsPlace", {
    turn: z.number().int().min(0),
    x: z.number().int(),
    y: z.number().int(),
    rot: TownsRotSchema,
    move: TownsMoveSchema,
    /** Playing with hands: which of the tiles in hand. */
    kind: TownsKindSchema.optional(),
    /** A power piece used with the tile. */
    power: TownsPowerUseSchema.optional(),
  }),
  /** Tile Towns, the player whose turn it is: every place a tile could go with a mason or a saboteur (sent back to them alone). */
  msg("townsPowerAsk", { turn: z.number().int().min(0), kind: TownsKindSchema, power: z.enum(["mason", "saboteur"]) }),
  /** Testing: the host adds a computer player to the lobby (it prompts, draws, guesses and votes by itself). */
  msg("addBot", {}),
  /** Testing: the host removes every computer player from the lobby. */
  msg("removeBots", {}),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type ClientMessageType = ClientMessage["type"];
export type ClientMessageOf<T extends ClientMessageType> = Extract<ClientMessage, { type: T }>;

/* ------------------------------------------------------------------ server → client */

export const ERROR_CODES = [
  "badMessage",
  "version",
  "notHost",
  "notAllowed",
  "wrongPhase",
  "tooFewPlayers",
  "roomFull",
  "kicked",
  "rateLimited",
  "badToken",
  "dailyLimit",
] as const;
export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/** Pinpoint's teams: the players on each, by the team's number (0-based), and each team's points, best first. */
const MapTeamsSchema = z.array(z.array(PlayerIdSchema));
const MapTeamScoresSchema = z.array(z.object({ team: z.number().int().min(0), points: z.number().int().min(0) }));

export const ServerMessageSchema = z.discriminatedUnion("type", [
  msg("welcome", {
    /** null for a big-screen display. */
    you: PlayerIdSchema.nullable(),
    /** A big screen's own id (null for a player): it hosts when this equals `room.hostScreen`. */
    screen: z.string().nullable(),
    /** Secret reconnect token, for a player's seat or a big screen's host role. */
    token: z.string().nullable(),
    room: RoomSnapshotSchema,
    serverNow: z.number(),
  }),
  msg("timeSync", { clientSent: z.number(), serverNow: z.number() }),
  msg("roomUpdate", {
    players: z.array(PublicPlayerSchema),
    hostId: PlayerIdSchema.nullable(),
    hostScreen: z.string().nullable(),
    pick: GameIdSchema,
    settings: SettingsSchema,
    modeVotes: z.array(ModeVoteSchema),
  }),
  msg("phase", {
    phase: PhaseSchema,
    /** The game being played; null in the lobby. */
    game: GameIdSchema.nullable(),
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(0),
    deadline: z.number().nullable(),
    /** This recipient's task (only their own; never anyone else's content). */
    task: TaskSchema.nullable(),
  }),
  msg("progress", { done: z.number().int().min(0), total: z.number().int().min(0) }),
  msg("story", {
    index: z.number().int().min(0),
    total: z.number().int().min(1),
    steps: z.array(StoryStepSchema).min(1),
    /** Server time at which step 0 starts playing. */
    startAt: z.number(),
    /** Whether this recipient may pace the reveal (the host, a hosting big screen, or the chain's originator). */
    canAdvance: z.boolean(),
  }),
  msg("revealStep", { story: z.number().int().min(0), step: z.number().int().min(0), at: z.number() }),
  msg("unmask", {
    story: z.number().int().min(0),
    /** Server time the authors were shown (the reveal can't move on for REVEAL_MIN_SHOW_MS after it). */
    at: z.number(),
    authors: z.array(z.object({ step: StepIdSchema, player: PlayerIdSchema.nullable() })),
    points: z.array(ScoreLineSchema),
    /** Per step: thumbs up and down, and for a guess, how many said it matched and whether that carried. */
    reactions: z.array(z.object({ step: StepIdSchema, up: z.number().int(), down: z.number().int(), match: z.number().int(), matched: z.boolean() })),
  }),
  msg("results", {
    scores: z.array(ScoreLineSchema),
    awards: z.array(z.object({ award: AwardSchema, players: z.array(PlayerIdSchema), count: z.number().int() })),
    favourites: z.array(z.object({ step: StepIdSchema, votes: z.number().int() })),
  }),
  /** Word tiles, to one player: their tiles (all of them), the grid the room has saved for them, and the tiles just drawn. */
  msg("tilesHand", { tiles: z.array(TileSchema), grid: TilesGridSchema, drew: z.array(z.number().int().min(0)) }),
  /** Word tiles, to everyone: how each player is doing (never their letters) and who peeled last. */
  msg("tilesProgress", {
    bunch: z.number().int().min(0),
    /** `score` is the board's worth so far in Scrabble mode, and null otherwise. */
    players: z.array(z.object({ player: PlayerIdSchema, tiles: z.number().int().min(0), placed: z.number().int().min(0), peels: z.number().int().min(0), score: z.number().int().nullable() })),
    peel: z.object({ player: PlayerIdSchema, at: z.number() }).nullable(),
  }),
  /** Word tiles, to a player after each save of their layout: the runs on their board that aren't in the word list. */
  msg("tilesWords", { bad: z.array(z.string()), score: z.number().int().nullable() }),
  /** Word Tiles, to big screens when the host has turned it on: every player's board as it stands. */
  msg("tilesBoards", { boards: z.array(z.object({ player: PlayerIdSchema, tiles: z.array(TileSchema), grid: TilesGridSchema })) }),
  /** Word tiles, to the player whose peel was refused. `words` lists the runs that aren't words. */
  msg("tilesRefused", { reason: TilesRefusalSchema, words: z.array(z.string()) }),
  /** Word tiles: the game is over. Boards are in finishing order; `left` counts tiles not in a grid of real words. */
  msg("tilesResults", {
    /** Who won: whoever went out, or in Scrabble mode whoever scored most (null when nobody did either). */
    winner: PlayerIdSchema.nullable(),
    /** Who went out, if anyone. */
    out: PlayerIdSchema.nullable(),
    reason: z.enum(["bananas", "time"]),
    boards: z.array(z.object({ player: PlayerIdSchema, tiles: z.array(TileSchema), grid: TilesGridSchema, left: z.number().int().min(0), bad: z.array(z.string()), score: z.number().int().nullable() })),
  }),
  /** Imposter, while words are written: to each player, their own progress and the categories on offer for their next word. */
  msg("imposterWriting", {
    /** Words this recipient is asked for, and how many they have sent (both 0 for a big screen or someone watching). */
    need: z.number().int().min(0),
    written: z.number().int().min(0),
    /** Categories to pick the next word's from; empty when players write their own, or when this recipient is done. */
    offers: z.array(z.string()),
    own: z.boolean(),
    players: z.array(PlayerIdSchema),
    /** Players who have written all their words. */
    done: z.array(PlayerIdSchema),
    /** There are enough words for every round, so the host may start. */
    canBegin: z.boolean(),
  }),
  /** Imposter, to one player as a round starts: their card. `word` is null on the imposter's. */
  msg("imposterCard", { round: z.number().int().min(0), word: z.string().nullable() }),
  /** Imposter, to everyone during a round. Who voted is public; for whom is not (bar the tally below). */
  msg("imposterRound", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    category: z.string(),
    /** Players dealt into this round. */
    players: z.array(PlayerIdSchema),
    /** Who gives the first clue. */
    starter: PlayerIdSchema,
    voted: z.array(PlayerIdSchema),
    /** Players who want the round to end. */
    ending: z.array(PlayerIdSchema),
    /** Server time the round ends, while the countdown runs, and the seconds it started at. */
    deadline: z.number().nullable(),
    countdownSeconds: z.number().nullable(),
    /** This recipient's own vote. */
    vote: PlayerIdSchema.nullable(),
    /** Votes per player so far: only to big screens, and only when the host has turned it on. */
    tally: z.array(z.object({ player: PlayerIdSchema, votes: z.number().int().min(0) })).nullable(),
    /** With a word grid: the topic card's words, one of which is the secret word. */
    grid: z.array(z.string()).nullable(),
  }),
  /**
   * Imposter: a round's result. `imposter` and `points` stay null while the imposter is unknown (not found
   * and not revealed); `scores` counts only rounds whose imposter is known. Sent again if the imposter reveals.
   */
  msg("imposterResult", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    category: z.string(),
    players: z.array(PlayerIdSchema),
    votes: z.array(z.object({ voter: PlayerIdSchema, target: PlayerIdSchema })),
    found: z.boolean(),
    /** The imposter left the room, which ended the round with no points. */
    left: z.boolean(),
    imposter: PlayerIdSchema.nullable(),
    points: z.array(ScoreLineSchema).nullable(),
    scores: z.array(ScoreLineSchema),
    /** This was the last round: the host moves on to the final results. */
    last: z.boolean(),
    grid: z.array(z.string()).nullable(),
    /**
     * With a word grid, when the imposter was found: their guess at the secret word. While it is pending
     * the round's points are held back; `deadline` is when the guess runs out, `said` what they named.
     */
    guess: z.object({ state: z.enum(["pending", "right", "wrong"]), said: z.string().nullable(), deadline: z.number().nullable() }).nullable(),
    /** The secret word, once a guess at it has been made (or has run out). */
    word: z.string().nullable(),
  }),
  /** Imposter: the game is over. Every round is laid open, with the full scores. */
  msg("imposterResults", {
    scores: z.array(ScoreLineSchema),
    rounds: z.array(z.object({
      category: z.string(),
      word: z.string(),
      imposter: PlayerIdSchema,
      found: z.boolean(),
      revealed: z.boolean(),
      left: z.boolean(),
      /** With a word grid: whether the found imposter named the word. */
      guess: z.enum(["right", "wrong"]).nullable(),
      votes: z.array(z.object({ voter: PlayerIdSchema, target: PlayerIdSchema })),
      points: z.array(ScoreLineSchema),
    })),
  }),
  /** Letter Probe, while words are chosen: who is ready, and (to its owner only) the word this recipient has set. */
  msg("probeSetup", {
    players: z.array(PlayerIdSchema),
    ready: z.array(PlayerIdSchema),
    mine: z.object({ word: z.string(), before: z.number().int(), after: z.number().int() }).nullable(),
  }),
  /** Letter Probe, to one player: their own rack's cards, face down or not (a dot is "."). */
  msg("probeRack", { cards: z.array(z.string()) }),
  /** Letter Probe, to everyone: the game as it stands. A card still face down is null. */
  msg("probeState", {
    /** Players in turn order. */
    players: z.array(PlayerIdSchema),
    racks: z.array(z.object({ player: PlayerIdSchema, cards: z.array(z.string().nullable()) })),
    scores: z.array(ScoreLineSchema),
    /** Whose turn it is. */
    turn: PlayerIdSchema.nullable(),
    /** A letter asked for that its holder has more than once: they are choosing which card to turn over. */
    pending: z.object({ asker: PlayerIdSchema, target: PlayerIdSchema, letter: z.string() }).nullable(),
    /** Server time the turn (or the choice) runs out. */
    deadline: z.number().nullable(),
    /** Once only one word has cards face down: whose it is, and the turns everyone else has left. */
    final: z.object({ survivor: PlayerIdSchema, left: z.array(z.object({ player: PlayerIdSchema, turns: z.number().int().min(0) })) }).nullable(),
    last: ProbeEventSchema.nullable(),
    /** Per player, the letters (and "." for a dot) they have been asked for and didn't have. Null unless the host has turned it on. */
    ruledOut: z.array(z.object({ player: PlayerIdSchema, letters: z.array(z.string()) })).nullable(),
  }),
  /** Letter Probe: the game is over. Every rack is laid open. */
  msg("probeResults", {
    scores: z.array(ScoreLineSchema),
    racks: z.array(z.object({ player: PlayerIdSchema, cards: z.array(z.string()), word: z.string() })),
    /** The player whose word outlasted the rest, and what it earned them (null when every word was turned over). */
    survivor: z.object({ player: PlayerIdSchema, points: z.number().int() }).nullable(),
    last: ProbeEventSchema.nullable(),
  }),
  /** Fake Definitions, while definitions are written: the word, who has sent one, and (to its author only) what this recipient sent. */
  msg("bluffRound", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    word: z.string(),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: z.string().nullable(),
  }),
  /** Fake Definitions, while players pick: the definitions, shuffled, the real one among them. */
  msg("bluffOptions", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    word: z.string(),
    options: z.array(z.object({ id: z.number().int().min(0), text: z.string() })),
    players: z.array(PlayerIdSchema),
    voted: z.array(PlayerIdSchema),
    /** This recipient's own definition among the options (they can't pick it), and the one they have picked. */
    own: z.number().int().nullable(),
    vote: z.number().int().nullable(),
    /** This recipient wrote the real definition, near enough: they score for that and don't pick. */
    knew: z.boolean(),
  }),
  /** Fake Definitions: a round laid open. Which was real, who wrote each fake, and who picked what. */
  msg("bluffReveal", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    word: z.string(),
    options: z.array(z.object({ id: z.number().int().min(0), text: z.string(), real: z.boolean(), authors: z.array(PlayerIdSchema), voters: z.array(PlayerIdSchema) })),
    /** Players who wrote the real definition themselves. */
    knew: z.array(PlayerIdSchema),
    points: z.array(ScoreLineSchema),
    scores: z.array(ScoreLineSchema),
    last: z.boolean(),
  }),
  /** Fake Definitions: the game is over. */
  msg("bluffResults", { scores: z.array(ScoreLineSchema) }),
  /** Who Wrote That?, while answers are written: the prompt, who has sent one, and (to its author only) what this recipient sent. */
  msg("thingsRound", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    prompt: z.string(),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: z.string().nullable(),
  }),
  /** Who Wrote That?, during the guessing: the answers, shuffled. An answer's writer shows once it has been matched. */
  msg("thingsBoard", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    prompt: z.string(),
    answers: z.array(z.object({ id: z.number().int().min(0), text: z.string(), author: PlayerIdSchema.nullable() })),
    /** Everyone who wrote an answer this round, in turn order, and those of them already matched. */
    players: z.array(PlayerIdSchema),
    out: z.array(PlayerIdSchema),
    turn: PlayerIdSchema.nullable(),
    deadline: z.number().nullable(),
    /** This recipient's own answer (they can't guess it). */
    own: z.number().int().nullable(),
    last: ThingsEventSchema.nullable(),
    scores: z.array(ScoreLineSchema),
  }),
  /** Who Wrote That?: a round laid open. Who wrote each answer, and who matched it (null when nobody did). */
  msg("thingsReveal", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    prompt: z.string(),
    answers: z.array(z.object({ id: z.number().int().min(0), text: z.string(), author: PlayerIdSchema, by: PlayerIdSchema.nullable() })),
    /** The last writer left unmatched, who scores for it (null when the round had too few answers to guess at). */
    survivor: PlayerIdSchema.nullable(),
    points: z.array(ScoreLineSchema),
    scores: z.array(ScoreLineSchema),
    last: z.boolean(),
  }),
  /** Who Wrote That?: the game is over. */
  msg("thingsResults", { scores: z.array(ScoreLineSchema) }),
  /** Patchwork, while prompts are written: who has sent one, and (to its writer only) what this recipient sent. */
  msg("patchPrompts", {
    game: z.number().int().min(0),
    totalGames: z.number().int().min(1),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: z.string().nullable(),
  }),
  /**
   * Patchwork, to each connection as a drawing turn starts: the square this recipient draws, if any. The
   * neighbouring squares named in `edges` follow, one `patchEdge` each.
   */
  msg("patchTurn", {
    game: z.number().int().min(0),
    totalGames: z.number().int().min(1),
    turn: z.number().int().min(0),
    totalTurns: z.number().int().min(1),
    cols: z.number().int().min(1),
    rows: z.number().int().min(1),
    /** Null for a big screen, someone watching, or a player with no square this turn. */
    job: z
      .object({
        prompt: z.string(),
        square: z.number().int().min(0),
        /** Squares of this sheet already drawn. */
        filled: z.array(z.number().int().min(0)),
        edges: z.array(PatchSideSchema),
        /** This recipient has handed the square in. */
        done: z.boolean(),
      })
      .nullable(),
    deadline: z.number().nullable(),
  }),
  /** Patchwork: the square next to the recipient's on one side (only its edge is shown). */
  msg("patchEdge", { game: z.number().int().min(0), turn: z.number().int().min(0), side: PatchSideSchema, drawing: DrawingSchema }),
  /**
   * Patchwork: a finished sheet goes on show. Its squares follow, one `patchSquare` each; square `order[k]`
   * plays its time-lapse at `startAt + k × stepMs`, so every device shows the same thing.
   */
  msg("patchSheet", {
    game: z.number().int().min(0),
    totalGames: z.number().int().min(1),
    index: z.number().int().min(0),
    total: z.number().int().min(1),
    prompt: z.string(),
    cols: z.number().int().min(1),
    rows: z.number().int().min(1),
    order: z.array(z.number().int().min(0)),
    startAt: z.number(),
    stepMs: z.number().int().min(1),
  }),
  msg("patchSquare", { game: z.number().int().min(0), index: z.number().int().min(0), square: z.number().int().min(0), drawing: DrawingSchema }),
  /** Patchwork, while the sheet on show is rated: who rates it, who has, and this recipient's own rating. */
  msg("patchVoting", {
    index: z.number().int().min(0),
    voters: z.array(PlayerIdSchema),
    voted: z.array(PlayerIdSchema),
    mine: z.number().int().nullable(),
    deadline: z.number().nullable(),
  }),
  /** Patchwork: the sheet's rating, who wrote its prompt, who drew each square, and what everyone earned. */
  msg("patchScore", {
    game: z.number().int().min(0),
    totalGames: z.number().int().min(1),
    index: z.number().int().min(0),
    total: z.number().int().min(1),
    author: PlayerIdSchema,
    /** Who drew each square, in square order (null for one left blank). */
    artists: z.array(PlayerIdSchema.nullable()),
    /** Average rating (0 when nobody rated it), and how many gave each number of stars, from 0 up. */
    average: z.number().min(0).max(PATCH.maxStars),
    stars: z.array(z.number().int().min(0)),
    points: z.array(ScoreLineSchema),
    scores: z.array(ScoreLineSchema),
    /** What the host's button does next. */
    next: z.enum(["sheet", "game", "results"]),
  }),
  /** Patchwork: every game has been played. */
  msg("patchResults", { scores: z.array(ScoreLineSchema) }),
  /** Pinpoint, while pins are dropped: the place to find, when the map opens, who has pinned, and this recipient's own pin. */
  msg("mapRound", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    prompt: MapPromptSchema,
    /** The part of the map every device opens on. */
    view: GeoBoxSchema,
    /** Server time the map opens (the prompt shows alone until then), and when pins close. */
    openAt: z.number(),
    deadline: z.number(),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: LatLonSchema.nullable(),
    /** This recipient's pin while it is on the map but not sent for good (null before that, and once it is). */
    placed: LatLonSchema.nullable(),
    /** With hints over time: server time the next clue shows (null on the last clue, and without hints). */
    clueAt: z.number().nullable(),
    /** In elimination: the players still in (null otherwise). Those who are out still pin, for nothing. */
    alive: z.array(PlayerIdSchema).nullable(),
    /** With teams: who is on each (null otherwise). */
    teams: MapTeamsSchema.nullable(),
  }),
  /** Pinpoint, teams voting on a pin: to each player, their own team's pins (the big screen gets none) and who has voted. */
  msg("mapTeamVote", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    prompt: MapPromptSchema,
    view: GeoBoxSchema,
    deadline: z.number(),
    teams: MapTeamsSchema,
    pins: z.array(z.object({ player: PlayerIdSchema, lat: z.number(), lon: z.number() })),
    /** Everyone with a vote to cast (a team with one pin, or none, has nothing to vote on), and those who have. */
    voters: z.array(PlayerIdSchema),
    voted: z.array(PlayerIdSchema),
    /** Whose pin this player voted for. */
    mine: PlayerIdSchema.nullable(),
  }),
  /** Pinpoint, bets: every pin (no answer yet), who has bet, and whose pin this recipient backed. */
  msg("mapBets", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    prompt: MapPromptSchema,
    view: GeoBoxSchema,
    deadline: z.number(),
    pins: z.array(z.object({ player: PlayerIdSchema, lat: z.number(), lon: z.number() })),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: PlayerIdSchema.nullable(),
  }),
  /** Pinpoint: the answer, and every pin with how far off it was and what it scored. */
  msg("mapReveal", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    prompt: MapPromptSchema,
    view: GeoBoxSchema,
    answer: z.object({
      /** The place in full, e.g. "Nairobi, Kenya". */
      name: z.string(),
      lat: z.number(),
      lon: z.number(),
      /** When the answer is a country, or any of several: their names in the outline data, to light them up. Empty for a spot. */
      countries: z.array(z.string()),
    }),
    guesses: z.array(
      z.object({
        player: PlayerIdSchema,
        lat: z.number(),
        lon: z.number(),
        /** How far off, in whole kilometres (0 inside the country, or within the free distance); on a city's streets, to ten metres. */
        km: z.number().min(0),
        /** The spot the distance is measured to: the place itself, or the nearest point of the country's border. */
        to: LatLonSchema,
        points: z.number().int().min(0),
        /** How much of `points` was for speed. */
        speed: z.number().int().min(0),
        /** With hints over time: the clue (1-based) the pin was dropped on. */
        clue: z.number().int().min(1).nullable(),
      }),
    ),
    scores: z.array(ScoreLineSchema),
    last: z.boolean(),
    /** How the round was scored: for distance, to the closest pin only, or by who stayed in. */
    scoring: z.enum(["distance", "closest", "elimination"]),
    /** Closest wins: whose pin won the round (null if nobody pinned). */
    winner: PlayerIdSchema.nullable(),
    /** Elimination: who went out this round, and who is still in (null otherwise). */
    out: z.array(PlayerIdSchema),
    alive: z.array(PlayerIdSchema).nullable(),
    /** With teams: who is on each, what each scored this round (and whose pin counted, when one pin does), and the totals. Null otherwise. */
    teams: MapTeamsSchema.nullable(),
    teamRound: z.array(z.object({ team: z.number().int().min(0), points: z.number().int().min(0), pin: PlayerIdSchema.nullable() })).nullable(),
    teamScores: MapTeamScoresSchema.nullable(),
    /** With bets: whose pin each player backed, and what that earned (null without bets). */
    bets: z.array(z.object({ player: PlayerIdSchema, on: PlayerIdSchema, points: z.number().int().min(0) })).nullable(),
  }),
  /** Pinpoint: the game is over. */
  msg("mapResults", { scores: z.array(ScoreLineSchema), teams: MapTeamsSchema.nullable(), teamScores: MapTeamScoresSchema.nullable() }),
  /** In Sync, to one player: the cards in their hand, lowest first. */
  /** Cover Names, while teams are picked. */
  msg("codesSetup", {
    teams: z.array(z.object({ player: PlayerIdSchema, team: CodesTeamSchema })),
    spymasters: z.object({ red: PlayerIdSchema.nullable(), blue: PlayerIdSchema.nullable() }),
    /** Both teams have a spymaster and someone to guess, so the host may start. */
    canBegin: z.boolean(),
  }),
  /**
   * Cover Names: the table. `shown[i]` is what word i turned out to be, or null while it is face down.
   * `key` is what every word is: only spymasters get it, until the game is over.
   */
  msg("codesBoard", {
    words: z.array(z.string()),
    shown: z.array(CodesKindSchema.nullable()),
    key: z.array(CodesKindSchema).nullable(),
    teams: z.array(z.object({ player: PlayerIdSchema, team: CodesTeamSchema })),
    spymasters: z.object({ red: PlayerIdSchema.nullable(), blue: PlayerIdSchema.nullable() }),
    /** Whose turn it is, and whether they are waiting on a clue or guessing. */
    turn: CodesTeamSchema,
    stage: z.enum(["clue", "guess"]),
    clue: CodesClueSchema.nullable(),
    /** Picks the team has left this turn, and how many they have made. */
    picksLeft: z.number().int().min(0),
    picksMade: z.number().int().min(0),
    /** Words each team still has to find. */
    left: z.object({ red: z.number().int().min(0), blue: z.number().int().min(0) }),
    deadline: z.number().nullable(),
    last: CodesEventSchema.nullable(),
    turns: z.array(CodesTurnSchema),
    /** Set when the game is over: who won, and how. */
    over: z.object({ winner: CodesTeamSchema, reason: z.enum(["found", "assassin", "left"]) }).nullable(),
  }),
  /** Then & Now, while everyone guesses: the card (no date yet), the timeline so far, who has guessed, and (to its author only) this recipient's guess. */
  msg("timelineRound", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    title: z.string(),
    line: z.array(TimelineCardSchema),
    guess: TimelineGuessSchema,
    bets: z.boolean(),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: z.object({ slot: z.number().int().nullable(), year: z.number().int().nullable() }).nullable(),
  }),
  /** Then & Now, bets: every year guessed, lowest first, with who guessed it; who has bet, and this recipient's bet. */
  msg("timelineBets", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    title: z.string(),
    line: z.array(TimelineCardSchema),
    options: z.array(z.object({ year: z.number().int(), players: z.array(PlayerIdSchema) })),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: z.number().int().nullable(),
  }),
  /** Then & Now: the card with its date, the timeline with it in place (at `at`), everyone's guess and what it scored. */
  msg("timelineReveal", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    card: TimelineCardSchema,
    guess: TimelineGuessSchema,
    /** Placing: the spots that were right, in the timeline as it was before this card. */
    right: z.array(z.number().int()),
    line: z.array(TimelineCardSchema),
    at: z.number().int().min(0),
    guesses: z.array(
      z.object({
        player: PlayerIdSchema,
        slot: z.number().int().nullable(),
        year: z.number().int().nullable(),
        /** Spots or years from the answer. */
        off: z.number().int().min(0),
        points: z.number().int(),
        bet: z.number().int().nullable(),
        betPoints: z.number().int(),
      }),
    ),
    scores: z.array(ScoreLineSchema),
    last: z.boolean(),
  }),
  /** On the Dial, while the clue is given and the dial is turned: the scale, the reader, the clue once given, who has set the dial, and this recipient's own dial. Only the reader is sent the target. */
  msg("dialRound", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    left: z.string(),
    right: z.string(),
    reader: PlayerIdSchema,
    clue: z.string().nullable(),
    target: DialValueSchema.nullable(),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: DialValueSchema.nullable(),
  }),
  /** On the Dial: the target, everyone's dial with what it scored, and what the reader scored. */
  msg("dialReveal", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    left: z.string(),
    right: z.string(),
    reader: PlayerIdSchema,
    clue: z.string().nullable(),
    target: DialValueSchema,
    guesses: z.array(z.object({ player: PlayerIdSchema, dial: DialValueSchema, off: z.number().int().min(0), points: z.number().int().min(0) })),
    readerPoints: z.number().int().min(0),
    scores: z.array(ScoreLineSchema),
    last: z.boolean(),
  }),
  /** Shade Hunt, while clues are given and squares picked: the cue giver, the clues so far, which clue this is, who has picked for it, and this recipient's own picks. Only the cue giver is sent the target. */
  msg("shadeRound", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    cue: PlayerIdSchema,
    stage: z.number().int().min(1).max(2),
    stages: z.number().int().min(1).max(2),
    clues: z.array(z.string()),
    target: ShadeSquareSchema.nullable(),
    players: z.array(PlayerIdSchema),
    done: z.array(PlayerIdSchema),
    mine: z.array(ShadeSquareSchema),
    /** On the second clue: everyone's picks for the first, out in the open (as the board game leaves its markers), so the cue giver can steer them. */
    earlier: z.array(z.object({ player: PlayerIdSchema, square: ShadeSquareSchema })),
  }),
  /** Shade Hunt: the target, every pick with what it scored, and what the cue giver scored. */
  msg("shadeReveal", {
    round: z.number().int().min(0),
    totalRounds: z.number().int().min(1),
    cue: PlayerIdSchema,
    clues: z.array(z.string()),
    target: ShadeSquareSchema,
    picks: z.array(z.object({ player: PlayerIdSchema, stage: z.number().int().min(1).max(2), square: ShadeSquareSchema, distance: z.number().int().min(0), points: z.number().int().min(0) })),
    cuePoints: z.number().int().min(0),
    scores: z.array(ScoreLineSchema),
    last: z.boolean(),
  }),
  /**
   * Hex Harvest: the whole table. Everyone gets the same board; `hand`, `dev`, `myPoints` and `moves` are the
   * recipient's own (null for anyone else and the big screen), so nobody sees another player's cards.
   */
  msg("harvestBoard", {
    size: z.enum(["small", "large"]),
    hexes: z.array(HarvestHexSchema),
    harbours: z.array(HarvestHarbourSchema),
    robber: z.number().int().min(0),
    buildings: z.array(z.object({ vertex: z.number().int().min(0), owner: PlayerIdSchema, city: z.boolean() })),
    roads: z.array(z.object({ edge: z.number().int().min(0), owner: PlayerIdSchema })),
    players: z.array(HarvestPlayerSchema),
    /** Whose turn it is, and in the build phase between turns, who is building. */
    turn: PlayerIdSchema,
    special: PlayerIdSchema.nullable(),
    turnNo: z.number().int().min(0),
    stage: HarvestStageSchema,
    dice: z.tuple([z.number().int(), z.number().int()]).nullable(),
    /** Roads still to place for free (road building). */
    freeRoads: z.number().int().min(0),
    devPlayed: z.boolean(),
    offer: HarvestOfferSchema.nullable(),
    longestRoad: PlayerIdSchema.nullable(),
    largestArmy: PlayerIdSchema.nullable(),
    bank: HarvestCardsSchema,
    deck: z.number().int().min(0),
    last: HarvestEventSchema.nullable(),
    log: z.array(HarvestEventSchema),
    winner: PlayerIdSchema.nullable(),
    hand: HarvestCardsSchema.nullable(),
    dev: z.array(z.object({ card: HarvestDevSchema, fresh: z.boolean() })).nullable(),
    myPoints: z.number().int().min(0).nullable(),
    moves: HarvestMovesSchema.nullable(),
  }),
  /** Shade Hunt: the game is over. */
  msg("shadeResults", { scores: z.array(ScoreLineSchema) }),
  /**
   * Tile Towns, to everyone after every turn: the map (tiles in the order laid, so the last is the newest), the pieces on it,
   * whose turn it is and the tile they drew, every place it fits, the scores and pieces in hand, and the last turn's scoring.
   * Playing with hands, there is no drawn tile once the river is laid: each player gets their own hand instead.
   */
  msg("townsState", {
    turn: z.number().int().min(0),
    order: z.array(PlayerIdSchema),
    current: PlayerIdSchema,
    tile: TownsKindSchema.nullable(),
    options: z.array(TownsOptionSchema),
    /** Your own hand of tiles (with where each fits, on your turn), or null when there is none. */
    hand: z.array(TownsHeldSchema).nullable(),
    /** The player whose turn it is has their abbot on the map, so can take it back. */
    recall: z.boolean(),
    /** Tiles still to draw, not counting the one drawn. */
    left: z.number().int().min(0),
    board: z.array(TownsPlacedSchema),
    pieces: z.array(TownsPieceSchema),
    seats: z.array(TownsSeatSchema),
    last: TownsEventSchema.nullable(),
    /** Who holds what on the map, and who built what was finished. */
    claims: z.array(TownsClaimSchema).optional(),
    /** The last tile each player laid, which glows in their colour until they lay another. */
    latest: z.record(PlayerIdSchema, z.number().int().min(0)).optional(),
    /** Playing with power pieces: what they have left on the map, and for the player whose turn it is, where a bridge or watchtower could go. */
    effects: TownsEffectsSchema.optional(),
    bridgeSpots: z.array(z.object({ tile: z.number().int().min(0), axis: z.number().int().min(0).max(1) })).optional(),
    towerSpots: z.array(z.object({ tile: z.number().int().min(0), seg: z.number().int().min(0) })).optional(),
  }),
  /** Tile Towns: the game is over. The final map, what scored at the end, and everyone's points by where they came from. */
  msg("townsResults", {
    order: z.array(PlayerIdSchema),
    board: z.array(TownsPlacedSchema),
    pieces: z.array(TownsPieceSchema),
    end: z.array(TownsScoreSchema),
    tally: z.array(TownsTallySchema),
    scores: z.array(ScoreLineSchema),
    last: TownsEventSchema.nullable(),
    claims: z.array(TownsClaimSchema).optional(),
    effects: TownsEffectsSchema.optional(),
  }),
  /** Tile Towns: the answer to `townsPowerAsk`, every place the tile could go with that power. */
  msg("townsPowerOptions", { turn: z.number().int().min(0), kind: TownsKindSchema, power: z.enum(["mason", "saboteur"]), options: z.array(TownsOptionSchema) }),
  /** On the Dial: the game is over. */
  msg("dialResults", { scores: z.array(ScoreLineSchema) }),
  /** Then & Now: the game is over, with the whole timeline it built. */
  msg("timelineResults", { scores: z.array(ScoreLineSchema), line: z.array(TimelineCardSchema) }),
  msg("mindHand", { level: z.number().int().min(1), cards: z.array(z.number().int()) }),
  /** In Sync, to everyone: the table. Nobody is told what anyone else holds, only how many. */
  msg("mindState", {
    level: z.number().int().min(1),
    levels: z.number().int().min(1),
    lives: z.number().int().min(0),
    stars: z.number().int().min(0),
    players: z.array(z.object({ player: PlayerIdSchema, cards: z.number().int().min(0) })),
    /** The last few cards played this level, newest last, and how many have been played in all. */
    pile: z.array(z.object({ card: z.number().int(), player: PlayerIdSchema })),
    played: z.number().int().min(0),
    /** Players who want to use a throwing star. */
    starVotes: z.array(PlayerIdSchema),
    /** Server time until which nobody can play (after a deal or a mistake). */
    pausedUntil: z.number(),
    last: MindEventSchema.nullable(),
  }),
  /** In Sync: a level is done. `reward` is what it earned; the host deals the next one. */
  msg("mindLevel", {
    level: z.number().int().min(1),
    levels: z.number().int().min(1),
    lives: z.number().int().min(0),
    stars: z.number().int().min(0),
    reward: z.enum(["star", "life"]).nullable(),
  }),
  /** In Sync: the game is over, won (every level done) or lost (no lives left, or too few players). */
  msg("mindResults", {
    won: z.boolean(),
    /** The level reached, and how many there were. */
    level: z.number().int().min(1),
    levels: z.number().int().min(1),
    lives: z.number().int().min(0),
    stars: z.number().int().min(0),
    mistakes: z.number().int().min(0),
    last: MindEventSchema.nullable(),
  }),
  msg("commentPosted", { from: PlayerIdSchema, name: z.string(), text: z.string(), at: z.number() }),
  msg("reactionsPosted", { counts: z.record(EmojiSchema, z.number().int()) }),
  msg("error", { code: ErrorCodeSchema, message: z.string() }),
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
export type ServerMessageType = ServerMessage["type"];
export type ServerMessageOf<T extends ServerMessageType> = Extract<ServerMessage, { type: T }>;

/* ------------------------------------------------------------------ helpers */

export type ParseResult<T> = { ok: true; value: T } | { ok: false; code: "badMessage" | "version"; message: string };

function parseWith<T>(schema: z.ZodType<T>, raw: string | unknown): ParseResult<T> {
  let data: unknown = raw;
  if (typeof raw === "string") {
    if (raw.length > LIMITS.maxMessageBytes) return { ok: false, code: "badMessage", message: "message too large" };
    try {
      data = JSON.parse(raw);
    } catch {
      return { ok: false, code: "badMessage", message: "not JSON" };
    }
  }
  if (typeof data === "object" && data !== null && "v" in data && (data as { v: unknown }).v !== PROTOCOL_VERSION) {
    return { ok: false, code: "version", message: `protocol ${String((data as { v: unknown }).v)} is not ${PROTOCOL_VERSION}; please refresh` };
  }
  const r = schema.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0];
    return { ok: false, code: "badMessage", message: first ? `${first.path.join(".")}: ${first.message}` : "invalid" };
  }
  return { ok: true, value: r.data };
}

export const parseClientMessage = (raw: string | unknown): ParseResult<ClientMessage> => parseWith(ClientMessageSchema, raw);
export const parseServerMessage = (raw: string | unknown): ParseResult<ServerMessage> => parseWith(ServerMessageSchema, raw);

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type ClientMessageBody = DistributiveOmit<ClientMessage, "v">;
export type ServerMessageBody = DistributiveOmit<ServerMessage, "v">;

/** Adds the protocol version to a message body. */
export function clientMsg<T extends ClientMessageBody>(body: T): T & { v: typeof PROTOCOL_VERSION } {
  return { v: PROTOCOL_VERSION, ...body };
}
export function serverMsg<T extends ServerMessageBody>(body: T): T & { v: typeof PROTOCOL_VERSION } {
  return { v: PROTOCOL_VERSION, ...body };
}

/* ------------------------------------------------------------------ WebSocket close codes */

/** Application close codes start at 4000. The offset is the error code's position in ERROR_CODES. */
export const CLOSE_CODE_BASE = 4000;

/** The WebSocket close code the server uses when it closes a connection for this reason. */
export const closeCodeFor = (code: ErrorCode): number => CLOSE_CODE_BASE + ERROR_CODES.indexOf(code);

/** The reason behind a close code from `closeCodeFor`, or null for ordinary closes (1000, 1006, ...). */
export const errorCodeFromClose = (closeCode: number): ErrorCode | null => ERROR_CODES[closeCode - CLOSE_CODE_BASE] ?? null;
