/**
 * Fake Definitions: the room shows an obscure word, everyone writes a made-up definition, and the real one
 * is shuffled in among them. Pick the real one; fool the others into picking yours.
 */
export const BLUFF = {
  minPlayers: 3,
  maxPlayers: 12,
  minRounds: 1,
  maxRounds: 15,
  definitionMax: 140,
  /** Time to write a definition, and to pick one. */
  writeSeconds: 90,
  voteSeconds: 60,
  points: {
    /** For picking the real definition. */
    real: 2,
    /** To the author of a fake, for each player who picks it. */
    fooled: 1,
    /** For writing the real definition, near enough: the player knew the word. */
    knew: 3,
  },
} as const;
