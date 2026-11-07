import type { PublicPlayer } from "@dtg/protocol";

/** Colour-blind-safe palette (Okabe-Ito). Text colour is chosen per swatch for contrast; the initial, not the colour, identifies a player. */
export const PALETTE = [
  { bg: "#E69F00", fg: "#111214" },
  { bg: "#56B4E9", fg: "#111214" },
  { bg: "#009E73", fg: "#111214" },
  { bg: "#F0E442", fg: "#111214" },
  { bg: "#0072B2", fg: "#FFFFFF" },
  { bg: "#D55E00", fg: "#111214" },
  { bg: "#CC79A7", fg: "#111214" },
] as const;

/** Stable swatch for a player id. Ids look like "p1", "p2"…, so consecutive joiners get different colours. */
export function swatchFor(id: string): (typeof PALETTE)[number] {
  const n = parseInt(id.replace(/^p/, ""), 36);
  const index = Number.isFinite(n) ? n : [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return PALETTE[Math.abs(index) % PALETTE.length]!;
}

export const initialOf = (name: string): string => Array.from(name.trim())[0]?.toUpperCase() ?? "?";

/** A player's picture: their selfie if they sent one, otherwise a coloured initial. (Drawn and gallery avatars arrive with milestone 6.) */
export function Avatar({ player, size }: { player: PublicPlayer; size: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.46) };
  if (player.avatar.kind === "selfie") {
    return <img className="avatar" style={style} src={player.avatar.dataUrl} alt="" />;
  }
  const { bg, fg } = swatchFor(player.id);
  return (
    <span className="avatar" style={{ ...style, background: bg, color: fg }} aria-hidden="true">
      {initialOf(player.name)}
    </span>
  );
}
