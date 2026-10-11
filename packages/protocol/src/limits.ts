/** Hard limits shared by client and server. The server rejects anything over them. */
export const LIMITS = {
  minPlayers: 3,
  maxPlayers: 30,
  /** Generations = draw-and-guess pairs after the opening prompt, so a story has 1 + 2 × generations steps. */
  maxGenerations: 6,
  minGenerations: 1,
  nameMax: 24,
  promptMax: 80,
  guessMax: 80,
  commentMax: 140,
  /** Minimum gap between comments from one player. */
  commentGapMs: 2500,
  /** Minimum gap between emoji-reaction bundles from one player. */
  reactionGapMs: 2000,
  maxOps: 4000,
  /** Frames in an animated drawing (the picture itself plus up to 7 more). */
  maxFrames: 8,
  maxPointsPerStroke: 4000,
  /** Across all frames of a drawing. */
  maxPointsPerDrawing: 24000,
  maxDrawingMs: 30 * 60 * 1000,
  /** Largest encoded message the server accepts (bytes). Cloudflare allows 1 MiB. */
  maxMessageBytes: 900_000,
  /** A selfie data URL (small JPEG) used only for the current game. */
  maxSelfieChars: 200_000,
} as const;

/** Each step of a story, and each "who did what", shows at least this long before the reveal can move on. */
export const REVEAL_MIN_SHOW_MS = 5000;

/** Extra time the server waits past a deadline so auto-submits can arrive. */
export const DEADLINE_GRACE_MS = 2500;
