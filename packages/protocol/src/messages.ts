import { z } from "zod";
import { DrawingSchema } from "./drawing.js";
import { LIMITS } from "./limits.js";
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

/** Bump on any incompatible change. A client on an older version is asked to refresh. */
export const PROTOCOL_VERSION = 3;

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
  msg("startGame", {}),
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
    settings: SettingsSchema,
  }),
  msg("phase", {
    phase: PhaseSchema,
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
