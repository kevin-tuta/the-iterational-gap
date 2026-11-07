/**
 * Player colours. Each player in a room has one of these, which nobody else in the room has, and it is their
 * colour in every game played there: their initial in the lobby, their pins and needles, their followers and
 * their pieces. A room holds up to 30 players, so there are 30. The first seven are the colour-blind-safe
 * Okabe–Ito set, so a small group gets the clearest ones; past that, the initial still tells players apart.
 */
export const PLAYER_COLOURS = [
  { hex: "#E69F00", name: "Orange" },
  { hex: "#56B4E9", name: "Sky" },
  { hex: "#009E73", name: "Green" },
  { hex: "#F0E442", name: "Yellow" },
  { hex: "#0072B2", name: "Blue" },
  { hex: "#D55E00", name: "Vermilion" },
  { hex: "#CC79A7", name: "Pink" },
  { hex: "#E53935", name: "Red" },
  { hex: "#7E57C2", name: "Purple" },
  { hex: "#26A69A", name: "Teal" },
  { hex: "#9CCC65", name: "Lime" },
  { hex: "#8D6E63", name: "Brown" },
  { hex: "#F48FB1", name: "Rose" },
  { hex: "#3949AB", name: "Indigo" },
  { hex: "#00ACC1", name: "Cyan" },
  { hex: "#9E9E9E", name: "Grey" },
  { hex: "#263238", name: "Charcoal" },
  { hex: "#F5F5F5", name: "White" },
  { hex: "#8E1B2B", name: "Maroon" },
  { hex: "#C9A227", name: "Gold" },
  { hex: "#5D4037", name: "Chocolate" },
  { hex: "#2E7D32", name: "Forest" },
  { hex: "#6A1B9A", name: "Plum" },
  { hex: "#827717", name: "Olive" },
  { hex: "#FF7F6E", name: "Coral" },
  { hex: "#1A237E", name: "Navy" },
  { hex: "#A5D6A7", name: "Mint" },
  { hex: "#B39DDB", name: "Lavender" },
  { hex: "#FFCC80", name: "Peach" },
  { hex: "#D81B60", name: "Magenta" },
] as const;

/** The first colour nobody has, or the first colour if every one is taken. */
export function freeColour(taken: Iterable<number>): number {
  const used = new Set(taken);
  for (let i = 0; i < PLAYER_COLOURS.length; i++) if (!used.has(i)) return i;
  return 0;
}
