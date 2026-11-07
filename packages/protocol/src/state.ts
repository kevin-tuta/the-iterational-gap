import { z } from "zod";
import { DrawingSchema } from "./drawing.js";
import { GameIdSchema } from "./games.js";
import { LIMITS } from "./limits.js";
import { ModeVoteSchema } from "./modes.js";
import { SettingsSchema } from "./settings.js";

export const PlayerIdSchema = z.string().min(1).max(32);
export type PlayerId = z.infer<typeof PlayerIdSchema>;

/** Step ids are opaque to clients; they carry no authorship. */
export const StepIdSchema = z.string().min(1).max(32);
export type StepId = z.infer<typeof StepIdSchema>;

export const AvatarSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  /** A drawn avatar picked from the gallery (stored anonymously in R2). */
  z.object({ kind: z.literal("gallery"), id: z.string().min(1).max(64) }),
  /** A freshly drawn avatar; saved to the gallery without a name. */
  z.object({ kind: z.literal("drawn"), drawing: DrawingSchema }),
  /** A selfie for this game only; never stored after the game. */
  z.object({
    kind: z.literal("selfie"),
    dataUrl: z.string().max(LIMITS.maxSelfieChars).regex(/^data:image\/(jpeg|webp|png);base64,/),
  }),
]);
export type Avatar = z.infer<typeof AvatarSchema>;

/**
 * `lobby`, `setup` (the game is chosen and the host sets its options) and `results` are shared by every game; the rest belong to one game ("tiles" is the word tile
 * game's playing phase; Imposter has writing the words, a round, and that round's result; Letter Probe has
 * choosing the words, then play; Fake Definitions has writing, picking, and the reveal;
 * Who Wrote That? has writing, guessing, and the reveal; Patchwork has writing prompts, drawing turns, then
 * each sheet's reveal, rating and score; Pinpoint has dropping pins, a team's vote on its pin when teams play that way, bets when they are on, then the answer;
 * In Sync has playing a level, then the pause between levels;
 * Cover Names has picking teams, then play; Then & Now has guessing, bets when they are on, then the answer; On the Dial has the clue, turning the dial, then the answer; Shade Hunt has a clue and picks, a second clue and picks when that is on, then the answer; Hex Harvest is one phase, its turns kept in its own state; Tile Towns has its turns).
 */
export const PHASES = ["lobby", "setup", "prompts", "draw", "guess", "reveal", "unmask", "favourite", "tiles", "imposterWords", "imposterRound", "imposterResult", "probeWords", "probe", "bluffWrite", "bluffVote", "bluffReveal", "thingsWrite", "thingsGuess", "thingsReveal", "patchPrompts", "patchDraw", "patchReveal", "patchVote", "patchScore", "mapGuess", "mapTeamVote", "mapBet", "mapReveal", "mind", "mindLevel", "codesTeams", "codes", "timelineGuess", "timelineBet", "timelineReveal", "dialClue", "dialGuess", "dialReveal", "shadeClue", "shadePick", "shadeReveal", "harvest", "townsTurn", "results"] as const;
export const PhaseSchema = z.enum(PHASES);
export type Phase = z.infer<typeof PhaseSchema>;

export const PublicPlayerSchema = z.object({
  id: PlayerIdSchema,
  name: z.string(),
  avatar: AvatarSchema,
  connected: z.boolean(),
  /** "waiting" = joined mid-game and enters at the next guessing round (or next game); "left" = gone for good but still credited in the reveal. */
  status: z.enum(["playing", "waiting", "left"]),
  /** A computer player added for testing. */
  bot: z.boolean().optional(),
  /** The game this player voted for in the lobby, if any. */
  vote: GameIdSchema.optional(),
  /** Their colour, in every game: an index into PLAYER_COLOURS, and nobody else in the room has it. */
  colour: z.number().int().min(0).max(29).optional(),
});
export type PublicPlayer = z.infer<typeof PublicPlayerSchema>;

export const TaskSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("prompt"), allowSurprise: z.boolean() }),
  z.object({ kind: z.literal("draw"), text: z.string() }),
  z.object({ kind: z.literal("guess"), drawing: DrawingSchema }),
  /** Nothing to do this round (waiting to join, or covered by the schedule). */
  z.object({ kind: z.literal("wait"), reason: z.enum(["lateJoin", "sittingOut", "spectator"]) }),
]);
export type Task = z.infer<typeof TaskSchema>;

export const StoryStepSchema = z.discriminatedUnion("kind", [
  z.object({ id: StepIdSchema, kind: z.literal("prompt"), text: z.string() }),
  z.object({ id: StepIdSchema, kind: z.literal("guess"), text: z.string() }),
  z.object({ id: StepIdSchema, kind: z.literal("drawing"), drawing: DrawingSchema }),
]);
export type StoryStep = z.infer<typeof StoryStepSchema>;

/** Votes during a story: thumbs up (+1) or down (−1) on any step, and "match" on a guess that got the drawing right. */
export const REACTIONS = ["up", "down", "match"] as const;
export const ReactionSchema = z.enum(REACTIONS);
export type Reaction = z.infer<typeof ReactionSchema>;

export const EMOJI = ["laugh", "wow", "love", "clap", "fire", "dead"] as const;
export const EmojiSchema = z.enum(EMOJI);
export type Emoji = z.infer<typeof EmojiSchema>;
/** Display glyphs live in the client; the wire uses names so filtering is trivial. */
export const EMOJI_GLYPHS: Record<Emoji, string> = {
  laugh: "\u{1F602}",
  wow: "\u{1F62E}",
  love: "❤️",
  clap: "\u{1F44F}",
  fire: "\u{1F525}",
  dead: "\u{1F480}",
};

export const AWARDS = ["mostLiked", "bestArtist", "bestGuesser", "crowdFavourite", "mostBooed"] as const;
export const AwardSchema = z.enum(AWARDS);
export type Award = z.infer<typeof AwardSchema>;

export const ScoreLineSchema = z.object({ player: PlayerIdSchema, points: z.number().int() });
export type ScoreLine = z.infer<typeof ScoreLineSchema>;

export const RoomSnapshotSchema = z.object({
  phase: PhaseSchema,
  /** The game being played (or set up); null in the lobby. */
  game: GameIdSchema.nullable(),
  players: z.array(PublicPlayerSchema),
  hostId: PlayerIdSchema.nullable(),
  /** The big screen that hosts (it does whenever one is connected); then `hostId` is null. */
  hostScreen: z.string().nullable(),
  settings: SettingsSchema,
  /** In setup: the players' votes on the chosen game's modes (empty otherwise). */
  modeVotes: z.array(ModeVoteSchema),
  /** 0-based round index while a game runs. */
  round: z.number().int().min(0),
  totalRounds: z.number().int().min(0),
  /** Client-facing deadline (server epoch ms), or null when untimed. */
  deadline: z.number().nullable(),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;
