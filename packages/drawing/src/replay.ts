import type { Drawing, Op, Point, StrokeOp } from "@dtg/protocol";
import { opEnd, opStart } from "./model.js";
import { Raster, get2d } from "./raster.js";
import { type AnyCanvas, type Ctx2D, makeCanvas } from "./render.js";
import { Timeline, type TimelineOptions } from "./timeline.js";

/**
 * Renders a drawing as it looked at any moment of its making. Moving forward paints only what is
 * new; moving backwards, or passing an erase or clear, re-renders. `renderAtPlayback(ms)` is a
 * pure function of the drawing and the elapsed time, so devices started from the same server
 * timestamp stay in lockstep.
 */
export class ReplayRenderer {
  readonly timeline: Timeline;
  private readonly raster: Raster;
  private readonly out: Ctx2D;
  private next = 0;
  private shownTime = -Infinity;

  constructor(
    readonly drawing: Drawing,
    readonly output: AnyCanvas,
    size: number,
    opts: TimelineOptions = {},
  ) {
    this.timeline = new Timeline(drawing, opts);
    output.width = size;
    output.height = size;
    this.out = get2d(output, false);
    this.raster = new Raster(size, drawing.bg, makeCanvas(size));
  }

  get duration(): number {
    return this.timeline.duration;
  }

  renderAtPlayback(ms: number): void {
    this.renderAtDrawingTime(this.timeline.drawingTimeAt(ms));
  }

  renderAtDrawingTime(t: number): void {
    const ops = this.drawing.ops;
    if (t < this.shownTime) {
      this.raster.clear();
      this.next = 0;
    }
    this.shownTime = t;
    let inProgress: StrokeOp | null = null;
    while (this.next < ops.length) {
      const op = ops[this.next]!;
      if (opStart(op) > t) break;
      if (opEnd(op) > t && op.k === "stroke") {
        inProgress = op;
        break;
      }
      this.commit(op, ops);
      this.next++;
    }
    this.raster.drawTo(this.out);
    if (inProgress) {
      const pts: Point[] = [];
      for (const p of inProgress.pts) {
        if (p[3] > t) break;
        pts.push(p);
      }
      if (pts.length) {
        // Paint the partial stroke over a copy so the committed raster stays clean.
        const r = new PartialPainter(this.out, this.raster.size, this.drawing.bg);
        r.paint(inProgress, pts);
      }
    }
  }

  private commit(op: Op, ops: readonly Op[]): void {
    if (op.k === "erase" || op.k === "clear") this.raster.renderAll(ops.slice(0, this.next + 1));
    else this.raster.append(op);
  }
}

class PartialPainter {
  private static scratch: { size: number; raster: Raster } | null = null;
  constructor(
    private readonly out: Ctx2D,
    private readonly size: number,
    private readonly bg: string,
  ) {}
  paint(op: StrokeOp, pts: readonly Point[]): void {
    let s = PartialPainter.scratch;
    if (!s || s.size !== this.size) {
      s = { size: this.size, raster: new Raster(this.size, this.bg, makeCanvas(this.size)) };
      PartialPainter.scratch = s;
    }
    // Draw the committed image, add the partial stroke, then copy back.
    s.raster.bg = this.bg;
    s.raster.ctx.drawImage(this.out.canvas as CanvasImageSource, 0, 0);
    s.raster.paintPartial(op, pts);
    this.out.drawImage(s.raster.canvas as CanvasImageSource, 0, 0);
  }
}

/** Plays a drawing on a canvas with requestAnimationFrame. */
export class ReplayPlayer {
  private renderer: ReplayRenderer;
  private raf = 0;
  private startedAt = 0;
  private pausedAt: number | null = 0;
  speed = 1;
  onProgress: ((ms: number, duration: number) => void) | null = null;
  onEnd: (() => void) | null = null;

  constructor(drawing: Drawing, canvas: HTMLCanvasElement, size: number, opts: TimelineOptions = {}) {
    this.renderer = new ReplayRenderer(drawing, canvas, size, opts);
    this.renderer.renderAtPlayback(0);
  }

  get duration(): number {
    return this.renderer.duration;
  }

  get playing(): boolean {
    return this.pausedAt === null;
  }

  /** Starts playing; pass a performance.now() time to start in sync with other devices. */
  play(startAt: number = performance.now() - (this.pausedAt ?? 0) / this.speed): void {
    this.startedAt = startAt;
    this.pausedAt = null;
    cancelAnimationFrame(this.raf);
    const frame = () => {
      const ms = Math.max(0, (performance.now() - this.startedAt) * this.speed);
      this.renderer.renderAtPlayback(ms);
      this.onProgress?.(Math.min(ms, this.duration), this.duration);
      if (ms >= this.duration) {
        this.pausedAt = this.duration;
        this.onEnd?.();
        return;
      }
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  pause(): void {
    if (this.pausedAt !== null) return;
    cancelAnimationFrame(this.raf);
    this.pausedAt = Math.min(this.duration, (performance.now() - this.startedAt) * this.speed);
  }

  seek(ms: number): void {
    const was = this.playing;
    cancelAnimationFrame(this.raf);
    this.pausedAt = Math.max(0, Math.min(ms, this.duration));
    this.renderer.renderAtPlayback(this.pausedAt);
    this.onProgress?.(this.pausedAt, this.duration);
    if (was) this.play();
  }

  restart(): void {
    this.pausedAt = 0;
    this.play();
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.pausedAt = 0;
  }
}
