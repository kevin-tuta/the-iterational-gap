import { useEffect, useRef } from "react";
import { ReplayPlayer, ReplayRenderer } from "@dtg/drawing";
import { drawingFrames, FRAME_MS, isAnimated, REVEAL_LOOPS, type Drawing } from "@dtg/protocol";

/** A still drawing replays as a time-lapse of about this long (the same everywhere, so every device shows the same frame). */
export const REVEAL_REPLAY_MS = 1500;

/** Pixel size for a canvas shown at `box` CSS pixels. */
const sizeFor = (box: number): number => Math.round(Math.min(1200, Math.max(320, box * Math.min(window.devicePixelRatio || 1, 2))) / 8) * 8;

/**
 * A drawing on a square canvas.
 *
 * A still picture: without `playFrom` it shows the finished picture; with it, it plays the time-lapse
 * starting at that performance.now() time (in the future = holds the first frame until then), which is
 * how every device in the room plays a story step in lockstep.
 *
 * An animation ("Animate"): its frames flip every 0.5 s. With `playFrom` it plays through three times from
 * that moment and then rests on the last frame (the same on every device); without it, it loops.
 */
export function DrawingCanvas(props: { drawing: Drawing; playFrom?: number | null; maxDurationMs?: number; className?: string; label: string }) {
  const { drawing, playFrom, maxDurationMs = REVEAL_REPLAY_MS } = props;
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const size = sizeFor(canvas.getBoundingClientRect().width || 320);

    if (isAnimated(drawing)) {
      const images = drawingFrames(drawing).map((frame) => {
        const c = document.createElement("canvas");
        new ReplayRenderer(frame, c, size).renderAtDrawingTime(Number.POSITIVE_INFINITY);
        return c;
      });
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      let shown = -1;
      const show = (i: number): void => {
        if (i === shown) return;
        shown = i;
        ctx.drawImage(images[i]!, 0, 0);
      };
      const n = images.length;
      if (playFrom === undefined || playFrom === null) {
        let i = 0;
        show(0);
        const t = setInterval(() => show(++i % n), FRAME_MS);
        return () => clearInterval(t);
      }
      let raf = 0;
      const frame = (): void => {
        const elapsed = performance.now() - playFrom;
        const step = Math.floor(Math.max(0, elapsed) / FRAME_MS);
        if (step >= n * REVEAL_LOOPS) {
          show(n - 1);
          return;
        }
        show(step % n);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      show(0);
      return () => cancelAnimationFrame(raf);
    }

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
