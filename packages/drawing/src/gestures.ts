/**
 * Pointer routing: decides whether each pointer draws, pans/zooms, or is ignored.
 * Pure (no DOM), so it is tested with recorded input traces.
 *
 *  - Pen mode: once a stylus is seen, only the stylus draws; fingers pan and pinch-zoom.
 *    (It can be switched off, e.g. if a pen was used by mistake.)
 *  - Finger-only devices: one finger draws; a second finger turns the gesture into pan/zoom and
 *    cancels the stray mark the first finger started.
 *  - Very large contacts (a resting palm) are ignored, and so is any touch while the pen draws. The
 *    palm size is strict only in pen mode: phones (iPhones especially) report ordinary fingertips
 *    up to ~50 px wide, and treating those as palms made finger drawing drop strokes at random.
 *  - Two-finger tap = undo, three-finger tap = redo.
 *  - Mouse: left button draws; middle button or Space+drag pans.
 */

export type PointerKind = "pen" | "touch" | "mouse";

export interface PointerSample {
  id: number;
  kind: PointerKind;
  /** Client (CSS pixel) coordinates. */
  x: number;
  y: number;
  t: number;
  pressure: number;
  /** Contact size in CSS pixels (touch). */
  width: number;
  height: number;
  button: number;
  tilt: number;
}

export interface RouterSink {
  strokeStart(p: PointerSample): void;
  strokeMove(p: PointerSample): void;
  strokeEnd(p: PointerSample): void;
  strokeCancel(): void;
  pan(dx: number, dy: number): void;
  zoom(factor: number, cx: number, cy: number): void;
  undo(): void;
  redo(): void;
  penDetected(): void;
}

/** In pen mode, a touch wider than this is a resting hand. */
export const PALM_SIZE_PX = 44;
/** Without a pen, only a contact this large is a palm (a fingertip can be 50–60 px on a phone; a palm is wider). */
export const FINGER_PALM_SIZE_PX = 80;
export const TAP_MAX_MS = 300;
export const TAP_MAX_MOVE_PX = 12;
/** A second finger within this time of the first is a gesture, not a two-handed drawing. */
export const SECOND_FINGER_WINDOW_MS = 350;

interface Touch {
  x: number;
  y: number;
  sx: number;
  sy: number;
}

export class PointerRouter {
  penMode = false;
  /** Allow fingers to draw even after a pen was seen. */
  fingersDrawInPenMode = false;
  spaceHeld = false;

  private drawing: { id: number; kind: PointerKind; t0: number } | null = null;
  private touches = new Map<number, Touch>();
  private ignored = new Set<number>();
  private gesture: { maxTouches: number; t0: number; tap: boolean } | null = null;
  private panPointer: { id: number; x: number; y: number } | null = null;
  private last: { cx: number; cy: number; spread: number } | null = null;

  constructor(private readonly sink: RouterSink) {}

  get isDrawing(): boolean {
    return this.drawing !== null;
  }

  down(p: PointerSample): void {
    if (p.kind === "pen") {
      if (!this.penMode) {
        this.penMode = true;
        this.sink.penDetected();
      }
      if (this.drawing?.kind === "touch") this.cancelStroke();
      if (!this.drawing) this.startStroke(p);
      return;
    }
    if (p.kind === "mouse") {
      if (p.button === 1 || (p.button === 0 && this.spaceHeld)) this.panPointer = { id: p.id, x: p.x, y: p.y };
      else if (p.button === 0 && !this.drawing) this.startStroke(p);
      return;
    }
    // Touch. While a pen is drawing, any touch is a resting hand.
    const palm = this.penMode ? PALM_SIZE_PX : FINGER_PALM_SIZE_PX;
    if (this.drawing?.kind === "pen" || Math.max(p.width, p.height) > palm) {
      this.ignored.add(p.id);
      return;
    }
    this.touches.set(p.id, { x: p.x, y: p.y, sx: p.x, sy: p.y });
    const fingersDraw = !this.penMode || this.fingersDrawInPenMode;
    if (this.touches.size === 1) {
      if (fingersDraw && !this.drawing) {
        this.startStroke(p);
      } else if (!fingersDraw) {
        this.gesture = { maxTouches: 1, t0: p.t, tap: true };
        this.last = this.centroid();
      }
      return;
    }
    // Second (or third) finger: a gesture.
    if (this.drawing?.kind === "touch") {
      const young = p.t - this.drawing.t0 <= SECOND_FINGER_WINDOW_MS;
      this.cancelStroke();
      this.gesture = { maxTouches: this.touches.size, t0: p.t, tap: young };
    } else if (this.gesture) {
      this.gesture.maxTouches = Math.max(this.gesture.maxTouches, this.touches.size);
    } else {
      this.gesture = { maxTouches: this.touches.size, t0: p.t, tap: false };
    }
    this.last = this.centroid();
  }

  move(p: PointerSample): void {
    if (this.drawing?.id === p.id) {
      this.sink.strokeMove(p);
      return;
    }
    if (this.panPointer?.id === p.id) {
      this.sink.pan(p.x - this.panPointer.x, p.y - this.panPointer.y);
      this.panPointer.x = p.x;
      this.panPointer.y = p.y;
      return;
    }
    const t = this.touches.get(p.id);
    if (!t) return;
    t.x = p.x;
    t.y = p.y;
    if (!this.gesture) return;
    if (Math.hypot(t.x - t.sx, t.y - t.sy) > TAP_MAX_MOVE_PX) this.gesture.tap = false;
    const now = this.centroid();
    if (this.last) {
      this.sink.pan(now.cx - this.last.cx, now.cy - this.last.cy);
      if (this.touches.size >= 2 && this.last.spread > 0 && now.spread > 0) {
        const f = now.spread / this.last.spread;
        if (Math.abs(f - 1) > 0.001) this.sink.zoom(f, now.cx, now.cy);
      }
    }
    this.last = now;
  }

  up(p: PointerSample): void {
    this.end(p, false);
  }

  cancel(p: PointerSample): void {
    this.end(p, true);
  }

  /** Forget everything (e.g. when the window loses focus). */
  reset(): void {
    if (this.drawing) this.cancelStroke();
    this.touches.clear();
    this.ignored.clear();
    this.gesture = null;
    this.panPointer = null;
    this.last = null;
  }

  private end(p: PointerSample, cancelled: boolean): void {
    if (this.ignored.delete(p.id)) return;
    if (this.drawing?.id === p.id) {
      if (cancelled) this.cancelStroke();
      else {
        this.drawing = null;
        this.sink.strokeEnd(p);
      }
    }
    if (this.panPointer?.id === p.id) this.panPointer = null;
    if (!this.touches.delete(p.id)) return;
    if (this.touches.size > 0) {
      this.last = this.centroid();
      return;
    }
    const g = this.gesture;
    this.gesture = null;
    this.last = null;
    if (g && g.tap && !cancelled && p.t - g.t0 <= TAP_MAX_MS + SECOND_FINGER_WINDOW_MS) {
      if (g.maxTouches === 2) this.sink.undo();
      else if (g.maxTouches === 3) this.sink.redo();
    }
  }

  private startStroke(p: PointerSample): void {
    this.drawing = { id: p.id, kind: p.kind, t0: p.t };
    this.sink.strokeStart(p);
  }

  private cancelStroke(): void {
    this.drawing = null;
    this.sink.strokeCancel();
  }

  private centroid(): { cx: number; cy: number; spread: number } {
    let cx = 0;
    let cy = 0;
    for (const t of this.touches.values()) {
      cx += t.x;
      cy += t.y;
    }
    const n = Math.max(1, this.touches.size);
    cx /= n;
    cy /= n;
    let spread = 0;
    for (const t of this.touches.values()) spread += Math.hypot(t.x - cx, t.y - cy);
    return { cx, cy, spread: spread / n };
  }
}
