import { useEffect, useRef } from "react";
import { ReplayPlayer, ReplayRenderer } from "@dtg/drawing";
import type { Drawing } from "@dtg/protocol";

/** Time-lapse length cap in the reveal; the same everywhere so every device shows the same frame. */
export const REVEAL_REPLAY_MS = 8000;

/**
 * A drawing on a square canvas. Without `playFrom` it shows the finished picture; with it, it plays the
 * time-lapse starting at that performance.now() time (in the future = holds the first frame until then),
 * which is how every device in the room plays a story step in lockstep.
 */
export function DrawingCanvas(props: { drawing: Drawing; playFrom?: number | null; maxDurationMs?: number; className?: string; label: string }) {
  const { drawing, playFrom, maxDurationMs = REVEAL_REPLAY_MS } = props;
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const box = canvas.getBoundingClientRect().width || 320;
    const size = Math.round(Math.min(1200, Math.max(320, box * Math.min(window.devicePixelRatio || 1, 2))) / 8) * 8;
    if (playFrom === undefined || playFrom === null) {
      new ReplayRenderer(drawing, canvas, size, { maxDurationMs }).renderAtDrawingTime(Number.POSITIVE_INFINITY);
      return;
    }
    const player = new ReplayPlayer(drawing, canvas, size, { maxDurationMs });
    player.play(playFrom);
    return () => player.destroy();
  }, [drawing, playFrom, maxDurationMs]);

  return <canvas ref={ref} className={`drawing ${props.className ?? ""}`} role="img" aria-label={props.label} />;
}
