import type { ClearOp, Drawing, EraseOp, FillOp, Op, Point, ShapeKind, StrokeOp, StrokeTool } from "@dtg/protocol";
import { fitToLimits } from "./geometry.js";

/**
 * The stroke model: an append-only list of operations with linear undo and redo.
 * Undo removes the most recent operation (a stroke, fill, erase or clear) and redo puts it back;
 * any new operation clears the redo stack. The submitted drawing is exactly the live operations,
 * in order, with their timestamps, so the time-lapse shows what the player kept.
 */
export class DrawingModel {
  private ops: Op[] = [];
  private redoStack: Op[] = [];
  private nextId = 0;
  private startedAt: number | null = null;
  private listeners = new Set<() => void>();

  constructor(
    private readonly now: () => number = () => performance.now(),
    public bg = "#ffffff",
  ) {}

  /** Milliseconds since the first mark (0 before any). */
  time(): number {
    if (this.startedAt === null) this.startedAt = this.now();
    return Math.max(0, Math.round(this.now() - this.startedAt));
  }

  /** Model time for an event timestamp on the performance.now() clock (e.g. PointerEvent.timeStamp). */
  timeAt(timestamp: number): number {
    if (this.startedAt === null) this.startedAt = Math.min(this.now(), timestamp);
    return Math.max(0, Math.round(timestamp - this.startedAt));
  }

  get operations(): readonly Op[] {
    return this.ops;
  }

  canUndo(): boolean {
    return this.ops.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private push(op: Op): void {
    this.ops.push(op);
    this.redoStack = [];
    this.emit();
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  addStroke(s: { tool: StrokeTool; color: string; size: number; opacity: number; pts: Point[]; shape?: ShapeKind }): StrokeOp {
    const op: StrokeOp = { k: "stroke", id: this.nextId++, tool: s.tool, color: s.color, size: s.size, opacity: s.opacity, pts: s.pts };
    if (s.shape) op.shape = s.shape;
    this.push(op);
    return op;
  }

  addFill(color: string, opacity: number, x: number, y: number): FillOp {
    const op: FillOp = { k: "fill", id: this.nextId++, color, opacity, x, y, t: this.time() };
    this.push(op);
    return op;
  }

  /** Whole-stroke erase. Ignores ids that are not currently visible. */
  erase(ids: readonly number[]): EraseOp | null {
    const visible = new Set(visibleOps(this.ops).map((o) => o.id));
    const hit = ids.filter((id) => visible.has(id));
    if (hit.length === 0) return null;
    const op: EraseOp = { k: "erase", id: this.nextId++, ids: [...new Set(hit)], t: this.time() };
    this.push(op);
    return op;
  }

  clear(): ClearOp | null {
    if (visibleOps(this.ops).length === 0) return null;
    const op: ClearOp = { k: "clear", id: this.nextId++, t: this.time() };
    this.push(op);
    return op;
  }

  undo(): Op | null {
    const op = this.ops.pop() ?? null;
    if (op) {
      this.redoStack.push(op);
      this.emit();
    }
    return op;
  }

  redo(): Op | null {
    const op = this.redoStack.pop() ?? null;
    if (op) {
      this.ops.push(op);
      this.emit();
    }
    return op;
  }

  isEmpty(): boolean {
    return visibleOps(this.ops).length === 0;
  }

  /** The drawing to submit: fits the protocol caps (quantized, simplified if huge). */
  toDrawing(): Drawing {
    return fitToLimits({ fv: 1, bg: this.bg, ops: this.ops.map(cloneOp), dur: this.startedAt === null ? 0 : this.time() });
  }

  /** Loads an existing drawing (e.g. to keep editing an avatar). History starts fresh. */
  load(d: Drawing): void {
    this.ops = d.ops.map(cloneOp);
    this.redoStack = [];
    this.bg = d.bg;
    this.nextId = this.ops.reduce((m, o) => Math.max(m, o.id + 1), 0);
    this.startedAt = this.now() - d.dur;
    this.emit();
  }

  reset(): void {
    this.ops = [];
    this.redoStack = [];
    this.nextId = 0;
    this.startedAt = null;
    this.emit();
  }
}

function cloneOp(op: Op): Op {
  switch (op.k) {
    case "stroke":
      return { ...op, pts: op.pts.map((p) => [p[0], p[1], p[2], p[3]] as Point) };
    case "erase":
      return { ...op, ids: op.ids.slice() };
    default:
      return { ...op };
  }
}

/**
 * Strokes and fills that are visible after applying clears and erases, in paint order.
 * Pass `untilTime` to get the visible set at a moment of the time-lapse.
 */
export function visibleOps(ops: readonly Op[], untilTime = Infinity): (StrokeOp | FillOp)[] {
  let out: (StrokeOp | FillOp)[] = [];
  for (const op of ops) {
    const t = opStart(op);
    if (t > untilTime) break;
    if (op.k === "clear") out = [];
    else if (op.k === "erase") {
      const gone = new Set(op.ids);
      out = out.filter((o) => !gone.has(o.id));
    } else out.push(op);
  }
  return out;
}

export function opStart(op: Op): number {
  return op.k === "stroke" ? (op.pts[0]?.[3] ?? 0) : op.t;
}

export function opEnd(op: Op): number {
  return op.k === "stroke" ? (op.pts[op.pts.length - 1]?.[3] ?? 0) : op.t;
}
