/** Hard limits shared by client and server. The server rejects anything over them. */
export const LIMITS = {
  minPlayers: 3,
  maxPlayers: 30,
  maxGenerations: 10,
  minGenerations: 3,
  nameMax: 24,
  promptMax: 80,
  guessMax: 80,
  commentMax: 140,
  /** Minimum gap between comments from one player. */
  commentGapMs: 2500,
  /** Minimum gap between emoji-reaction bundles from one player. */
  reactionGapMs: 2000,
  maxOps: 4000,
  maxPointsPerStroke: 4000,
  maxPointsPerDrawing: 24000,
  maxDrawingMs: 30 * 60 * 1000,
  /** Largest encoded message the server accepts (bytes). Cloudflare allows 1 MiB. */
  maxMessageBytes: 900_000,
  /**
   * Largest drawn avatar, as JSON characters. Avatars travel in every roster update to every player,
   * so they are kept small: clients simplify their drawing to fit (see avatarDrawing in @dtg/drawing).
   */
  maxAvatarChars: 10_000,
  /** Minimum gap between avatar changes from one player. */
  avatarGapMs: 1000,
} as const;

/** Extra time the server waits past a deadline so auto-submits can arrive. */
export const DEADLINE_GRACE_MS = 2500;
