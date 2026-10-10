/**
 * Grid shape for the big-screen roster. Columns grow with the player count and rows share the
 * panel's height, so every player always fits on screen (nobody is clipped or scrolled away).
 */
export function tileGrid(count: number): { cols: number; rows: number } {
  const cols = count <= 4 ? 2 : count <= 9 ? 3 : count <= 16 ? 4 : count <= 25 ? 5 : 6;
  return { cols, rows: Math.max(1, Math.ceil(count / cols)) };
}
