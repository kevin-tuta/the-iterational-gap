import { useEffect, useMemo, useRef } from "react";
import type { Avatar as AvatarData, Drawing, PublicPlayer } from "@dtg/protocol";
import { renderDrawing } from "@dtg/drawing";
import { presetSvg } from "../preset-avatars.js";

/** Colour-blind-safe palette (Okabe-Ito). Text colour is chosen per swatch for contrast; the initial, not the colour, identifies a player. */
const PALETTE = [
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

/** A player's picture: their ready-made or drawn avatar, otherwise a coloured initial. */
export function Avatar({ player, size }: { player: PublicPlayer; size: number }) {
  return <AvatarImage avatar={player.avatar} name={player.name} colorKey={player.id} size={size} />;
}

/**
 * Any avatar at `size` CSS pixels. The outer element is always `.avatar`, so layouts that resize it
 * (big-screen tiles) resize every kind; the picture inside fills it.
 */
export function AvatarImage({ avatar, name, colorKey, size }: { avatar: AvatarData | null; name: string; colorKey: string; size: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.46) };
  if (avatar?.kind === "preset") {
    return <span className="avatar pic" style={style} aria-hidden="true" dangerouslySetInnerHTML={{ __html: presetSvg(avatar.id) }} />;
  }
  if (avatar?.kind === "drawn") {
    return (
      <span className="avatar pic" style={style} aria-hidden="true">
        <DrawnPicture drawing={avatar.drawing} />
      </span>
    );
  }
  const { bg, fg } = swatchFor(colorKey);
  return (
    <span className="avatar" style={{ ...style, background: bg, color: fg }} aria-hidden="true">
      {initialOf(name)}
    </span>
  );
}

/** Pixels the drawn avatar is rendered at: sharp up to about 90 CSS px on a 2× screen. */
const RENDER_PX = 192;

function DrawnPicture({ drawing }: { drawing: Drawing }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Roster updates bring a new object each time; repaint only when the picture really changed.
  const key = useMemo(() => JSON.stringify(drawing), [drawing]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    try {
      renderDrawing(JSON.parse(key) as Drawing, canvas, RENDER_PX);
    } catch {
      // A canvas that can't paint (very old browser) just shows the background.
    }
  }, [key]);
  return <canvas ref={ref} width={RENDER_PX} height={RENDER_PX} style={{ background: drawing.bg }} />;
}
