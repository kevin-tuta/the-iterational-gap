import { PLAYER_COLOURS, type PlayerId, type PublicPlayer } from "@dtg/protocol";

export interface Swatch {
  bg: string;
  fg: string;
  name: string;
}

/** Dark text on a light colour, white on a dark one. */
function inkFor(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55 ? "#111214" : "#FFFFFF";
}

/** The players' colours (see PLAYER_COLOURS), each with the text colour that reads on it. Nobody in a room shares one. */
export const PALETTE: readonly Swatch[] = PLAYER_COLOURS.map((c) => ({ bg: c.hex, fg: inkFor(c.hex), name: c.name }));

/** A colour darkened (`f` below 1) or lightened (above 1), for an outline or a highlight. */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number): string => Math.max(0, Math.min(255, Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1)))).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/** A colour for a player id alone, for rooms saved before players picked colours: ids look like "p1", "p2"… */
export function swatchFor(id: string): Swatch {
  const n = parseInt(id.replace(/^p/, ""), 36);
  const index = Number.isFinite(n) ? n : [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return PALETTE[Math.abs(index) % 7]!;
}

/** A player's own colour. */
export const playerSwatch = (p: Pick<PublicPlayer, "id" | "colour">): Swatch => (p.colour !== undefined ? (PALETTE[p.colour] ?? swatchFor(p.id)) : swatchFor(p.id));

/** The colour of a player in the room, by id. */
export function swatchOf(room: { players: readonly PublicPlayer[] }, id: PlayerId): Swatch {
  const p = room.players.find((x) => x.id === id);
  return p ? playerSwatch(p) : swatchFor(id);
}

export const initialOf = (name: string): string => Array.from(name.trim())[0]?.toUpperCase() ?? "?";

/** A player's picture: their selfie if they sent one, otherwise a coloured initial. (Drawn and gallery avatars arrive with milestone 6.) */
export function Avatar({ player, size }: { player: PublicPlayer; size: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.46) };
  if (player.avatar.kind === "selfie") {
    return <img className="avatar" style={style} src={player.avatar.dataUrl} alt="" />;
  }
  const { bg, fg } = playerSwatch(player);
  return (
    <span className="avatar" style={{ ...style, background: bg, color: fg }} aria-hidden="true">
      {initialOf(player.name)}
    </span>
  );
}
