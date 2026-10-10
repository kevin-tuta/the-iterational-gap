import type { Op, Point, StrokeOp } from "@dtg/protocol";
import { visibleOps } from "./model.js";
import { type AnyCanvas, type Ctx2D, makeCanvas, paintFill, paintStroke } from "./render.js";

/**
 * A square raster of S×S pixels holding the committed drawing. Strokes are composited
 * with their opacity and blend mode. Appending a stroke or fill paints incrementally; undo, erase
 * and clear re-render from the visible operations.
 */
export class Raster {
  readonly canvas: AnyCanvas;
  readonly ctx: Ctx2D;

  constructor(
    readonly size: number,
    public bg: string,
    canvas?: AnyCanvas,
  ) {
    this.canvas = canvas ?? makeCanvas(size);
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = get2d(this.canvas, true);
    this.clear();
  }

  clear(): void {
    this.ctx.save();
    this.ctx.globalCompositeOperation = "source-over";
    this.ctx.globalAlpha = 1;
    this.ctx.fillStyle = this.bg;
    this.ctx.fillRect(0, 0, this.size, this.size);
    this.ctx.restore();
  }

  /** Paints one appended stroke or fill. */
  append(op: Op): void {
    if (op.k === "stroke") paintStroke(this.ctx, op, this.size, this.bg);
    else if (op.k === "fill") paintFill(this.ctx, op, this.size);
    else this.renderAll([op]);
  }

  /** Full re-render of the visible operations (after undo, erase or clear). */
  renderAll(ops: readonly Op[], options: { untilTime?: number; skipIds?: ReadonlySet<number> } = {}): void {
    this.clear();
    for (const op of visibleOps(ops, options.untilTime)) {
      if (options.skipIds?.has(op.id)) continue;
      if (op.k === "stroke") paintStroke(this.ctx, op, this.size, this.bg);
      else paintFill(this.ctx, op, this.size);
    }
  }

  /** Paints part of a stroke (for the time-lapse). */
  paintPartial(op: StrokeOp, pts: readonly Point[]): void {
    paintStroke(this.ctx, op, this.size, this.bg, pts, false);
  }

  /** Reads the colour at a canvas-relative point (eyedropper). */
  pick(x: number, y: number): string {
    const px = Math.min(this.size - 1, Math.max(0, Math.floor(x * this.size)));
    const py = Math.min(this.size - 1, Math.max(0, Math.floor(y * this.size)));
    const d = this.ctx.getImageData(px, py, 1, 1).data;
    return `#${[d[0]!, d[1]!, d[2]!].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }

  drawTo(target: Ctx2D): void {
    target.drawImage(this.canvas as CanvasImageSource, 0, 0);
  }
}

export function get2d(c: AnyCanvas, readback: boolean): Ctx2D {
  const ctx = c.getContext("2d", { willReadFrequently: readback }) as Ctx2D | null;
  if (!ctx) throw new Error("2D canvas is not available");
  return ctx;
}
