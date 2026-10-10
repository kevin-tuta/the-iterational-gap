import { z } from "zod";
import { DrawingSchema } from "./drawing.js";
import { LIMITS } from "./limits.js";
import { SettingsSchema } from "./settings.js";

export const PlayerIdSchema = z.string().min(1).max(32);
export type PlayerId = z.infer<typeof PlayerIdSchema>;

/** Step ids are opaque to clients; they carry no authorship. */
export const StepIdSchema = z.string().min(1).max(32);
export type StepId = z.infer<typeof StepIdSchema>;

/** Ready-made avatars that ship with the game (pictures live in the client; only the id travels). */
export const PRESET_AVATARS = [
  "cat", "dog", "bear", "frog", "owl", "fox", "panda", "bunny",
  "robot", "alien", "ghost", "monster", "pumpkin", "octopus", "penguin", "sun",
] as const;
export type PresetAvatar = (typeof PRESET_AVATARS)[number];

/** Players draw their own avatar or pick a ready-made one. No photos: nothing personal leaves the device. */
export const AvatarSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({ kind: z.literal("preset"), id: z.enum(PRESET_AVATARS) }),
  /** Reserved for a shared gallery of drawn avatars (not built yet). */
  z.object({ kind: z.literal("gallery"), id: z.string().min(1).max(64) }),
  z.object({
    kind: z.literal("drawn"),
    drawing: DrawingSchema.refine((d) => JSON.stringify(d).length <= LIMITS.maxAvatarChars, { message: "avatar drawing too large" }),
  }),
]);
export type Avatar = z.infer<typeof AvatarSchema>;

export const PHASES = ["lobby", "prompts", "draw", "guess", "reveal", "unmask", "favourite", "results"] as const;
export const PhaseSchema = z.enum(PHASES);
export type Phase = z.infer<typeof PhaseSchema>;

export const PublicPlayerSchema = z.object({
  id: PlayerIdSchema,
  name: z.string(),
  avatar: AvatarSchema,
  connected: z.boolean(),
  /** "waiting" = joined mid-game and enters at the next guessing round (or next game); "left" = gone for good but still credited in the reveal. */
  status: z.enum(["playing", "waiting", "left"]),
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

export const REACTIONS = ["nailed", "funny"] as const;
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

export const AWARDS = ["bestDerailment", "mostFaithfulArtist", "sharpestGuesser", "crowdFavourite"] as const;
export const AwardSchema = z.enum(AWARDS);
export type Award = z.infer<typeof AwardSchema>;

export const ScoreLineSchema = z.object({ player: PlayerIdSchema, points: z.number().int() });
export type ScoreLine = z.infer<typeof ScoreLineSchema>;

export const RoomSnapshotSchema = z.object({
  phase: PhaseSchema,
  players: z.array(PublicPlayerSchema),
  hostId: PlayerIdSchema.nullable(),
  settings: SettingsSchema,
  /** 0-based round index while a game runs. */
  round: z.number().int().min(0),
  totalRounds: z.number().int().min(0),
  /** Client-facing deadline (server epoch ms), or null when untimed. */
  deadline: z.number().nullable(),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;
