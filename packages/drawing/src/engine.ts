import type { Drawing, Point, ShapeKind, StrokeTool } from "@dtg/protocol";
import { ColorStore, type KeyValueStore } from "./colors.js";
import { clamp, distToPolyline } from "./geometry.js";
import { type PointerKind, PointerRouter, type PointerSample } from "./gestures.js";
import { DrawingModel, visibleOps } from "./model.js";
import { PressureModel, tiltAmount } from "./pressure.js";
import { Raster, get2d } from "./raster.js";
import { TOOL_LOOKS, type Ctx2D, strokeBox, traceStroke } from "./render.js";
import { recognizeShape } from "./shapes.js";

/**
 * The drawing engine: plain TypeScript over three stacked canvases (committed raster, live
 * stroke, nothing else), so React never re-renders on a stroke. It owns input, tools, colours,
 * undo, zoom and pan; it knows nothing about the game.
 */

export type Tool = "pen" | "pencil" | "marker" | "highlighter" | "brush" | "fill" | "eraser" | "shapes" | "eyedropper";
export type EraserMode = "pixel" | "stroke";

export const TOOLS_INFO: readonly { tool: Tool; label: string; key: string }[] = [
  { tool: "pen", label: "Pen", key: "P" },
  { tool: "pencil", label: "Pencil", key: "N" },
  { tool: "marker", label: "Marker", key: "M" },
  { tool: "highlighter", label: "Highlighter", key: "H" },
  { tool: "brush", label: "Brush", key: "B" },
  { tool: "fill", label: "Fill", key: "F" },
  { tool: "eraser", label: "Eraser", key: "E" },
  { tool: "shapes", label: "Shape snap", key: "S" },
];

/** Stroke size is given in pixels of a 1000-pixel-wide canvas, so it means the same on every screen. */
export const SIZE_REFERENCE = 1000;
export const MIN_SIZE_PX = 1;
export const MAX_SIZE_PX = 60;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 8;
/** Holding still this long at the end of a stroke snaps it to a shape. */
export const HOLD_TO_SNAP_MS = 550;

export interface EngineState {
  tool: Tool;
  eraserMode: EraserMode;
  color: string;
  sizePx: number;
  opacity: number;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  empty: boolean;
  penMode: boolean;
  pressureSource: "pen" | "simulated";
  lastPointer: PointerKind | null;
}

export interface EngineOptions {
  bg?: string;
  storage?: KeyValueStore | null;
  /** Margin around the paper at fit-to-screen, in CSS pixels. */
  margin?: number;
  /** Room kept free beside the paper at fit-to-screen, per side, as fractions of the paper's size (for something shown around it). */
  inset?: { top?: number; right?: number; bottom?: number; left?: number };
  /** Upper bound on the raster size; lower it on weak devices. */
  maxRaster?: number;
  /** Where the paper sits in the stage at fit-to-screen. */
  align?: "center" | "top";
}

interface LiveStroke {
  pointer: number;
  kind: PointerKind;
  tool: StrokeTool;
  color: string;
  size: number;
  opacity: number;
  pts: Point[];
  predicted: Point[];
  snapped: { shape: ShapeKind; pts: Point[] } | null;
  holdTimer: ReturnType<typeof setTimeout> | null;
  lastMoveAt: { x: number; y: number };
  /** Stroke-eraser hits so far. */
  hits: Set<number>;
}

type Listener = (s: EngineState) => void;

export class DrawingEngine {
  readonly model: DrawingModel;
  readonly colors: ColorStore;
  readonly stage: HTMLDivElement;
  readonly paper: HTMLDivElement;
  private readonly baseCanvas: HTMLCanvasElement;
  private readonly liveCanvas: HTMLCanvasElement;
  private raster: Raster;
  private liveCtx: Ctx2D;
  private readonly router: PointerRouter;
  private readonly pressure = new PressureModel();
  private live: LiveStroke | null = null;
  private liveBox: { x: number; y: number; w: number; h: number } | null = null;
  private frame = 0;
  private listeners = new Set<Listener>();
  private cleanup: (() => void)[] = [];
  private fitSize = 300;
  private pan = { x: 0, y: 0 };
  private prevTool: Tool = "pen";
  private resizeObserver: ResizeObserver | null = null;
  /** Raster snapshots taken before recent operations, so undo is instant. */
  private snaps: { len: number; canvas: HTMLCanvasElement }[] = [];
  private snapPool: HTMLCanvasElement[] = [];
  private hitRenderPending = false;

  state: EngineState;

  constructor(
    readonly container: HTMLElement,
    private readonly opts: EngineOptions = {},
  ) {
    this.model = new DrawingModel(() => performance.now(), opts.bg ?? "#ffffff");
    this.colors = new ColorStore(opts.storage ?? null);
    this.state = {
      tool: "pen",
      eraserMode: "pixel",
      color: this.colors.pinned[0] ?? "#111214",
      sizePx: 6,
      opacity: 1,
      zoom: 1,
      canUndo: false,
      canRedo: false,
      empty: true,
      penMode: false,
      pressureSource: "simulated",
      lastPointer: null,
    };

    this.stage = document.createElement("div");
    this.stage.className = "dtg-stage";
    Object.assign(this.stage.style, { position: "relative", width: "100%", height: "100%", overflow: "hidden", touchAction: "none", userSelect: "none", webkitUserSelect: "none" } as Partial<CSSStyleDeclaration>);
    this.stage.style.setProperty("-webkit-touch-callout", "none");
    this.paper = document.createElement("div");
    this.paper.className = "dtg-paper";
    Object.assign(this.paper.style, { position: "absolute", left: "0", top: "0", transformOrigin: "0 0", borderRadius: "16px", overflow: "hidden", background: this.model.bg, boxShadow: "0 1px 0 rgba(0,0,0,.2)" } as Partial<CSSStyleDeclaration>);
    this.baseCanvas = document.createElement("canvas");
    this.liveCanvas = document.createElement("canvas");
    for (const c of [this.baseCanvas, this.liveCanvas]) {
      Object.assign(c.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block" } as Partial<CSSStyleDeclaration>);
      this.paper.appendChild(c);
    }
    this.liveCanvas.style.pointerEvents = "none";
    this.stage.appendChild(this.paper);
    container.appendChild(this.stage);

    this.raster = new Raster(this.rasterSizeFor(300), this.model.bg, this.baseCanvas);
    this.liveCtx = get2d(this.liveCanvas, false);
    this.liveCanvas.width = this.raster.size;
    this.liveCanvas.height = this.raster.size;

    this.router = new PointerRouter({
      strokeStart: (p) => this.strokeStart(p),
      strokeMove: (p) => this.strokeMove(p),
      strokeEnd: (p) => this.strokeEnd(p),
      strokeCancel: () => this.strokeCancel(),
      pan: (dx, dy) => this.panBy(dx, dy),
      zoom: (f, cx, cy) => this.zoomAt(f, cx, cy),
      undo: () => this.undo(),
      redo: () => this.redo(),
      penDetected: () => this.update({ penMode: true }),
    });

    this.model.onChange(() => this.update({ canUndo: this.model.canUndo(), canRedo: this.model.canRedo(), empty: this.model.isEmpty() }));
    this.bindPointer();
    this.layout();
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.layout());
      this.resizeObserver.observe(this.stage);
    }
  }

  /* ------------------------------------------------------------ public API */

  on(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  setTool(tool: Tool): void {
    if (tool === "eyedropper" && this.state.tool !== "eyedropper") this.prevTool = this.state.tool;
    this.update({ tool });
  }

  setEraserMode(eraserMode: EraserMode): void {
    this.update({ eraserMode, tool: "eraser" });
  }

  setColor(hex: string): void {
    this.update({ color: hex.toLowerCase() });
  }

  setSize(px: number): void {
    this.update({ sizePx: clamp(Math.round(px), MIN_SIZE_PX, MAX_SIZE_PX) });
  }

  setOpacity(o: number): void {
    this.update({ opacity: clamp(o, 0.05, 1) });
  }

  setPenMode(on: boolean): void {
    this.router.penMode = on;
    this.update({ penMode: on });
  }

  undo(): void {
    if (this.live) this.strokeCancel();
    if (!this.model.canUndo()) return;
    this.model.undo();
    const len = this.model.operations.length;
    const top = this.snaps[this.snaps.length - 1];
    if (top && top.len === len) {
      this.snaps.pop();
      this.raster.ctx.save();
      this.raster.ctx.globalCompositeOperation = "copy";
      this.raster.ctx.drawImage(top.canvas, 0, 0);
      this.raster.ctx.restore();
      this.snapPool.push(top.canvas);
    } else {
      // Snapshots taken before operations that still exist stay valid.
      while (this.snaps.length && this.snaps[this.snaps.length - 1]!.len > len) this.snapPool.push(this.snaps.pop()!.canvas);
      this.redrawAll();
    }
  }

  redo(): void {
    if (!this.model.canRedo()) return;
    this.checkpoint();
    const op = this.model.redo()!;
    if (op.k === "stroke" || op.k === "fill") this.raster.append(op);
    else if (op.k === "clear") this.raster.clear();
    else this.redrawAll();
  }

  clear(): void {
    if (this.model.isEmpty()) return;
    this.checkpoint();
    if (this.model.clear()) this.raster.clear();
  }

  zoomBy(factor: number): void {
    const r = this.stage.getBoundingClientRect();
    this.zoomAt(factor, r.left + r.width / 2, r.top + r.height / 2);
  }

  setZoom(z: number): void {
    this.zoomBy(z / this.state.zoom);
  }

  fit(): void {
    this.pan = { x: 0, y: 0 };
    this.update({ zoom: 1 });
    this.applyTransform();
  }

  getDrawing(): Drawing {
    return this.model.toDrawing();
  }

  load(d: Drawing): void {
    this.dropSnaps();
    this.model.load(d);
    this.raster.bg = d.bg;
    this.paper.style.background = d.bg;
    this.redrawAll();
  }

  reset(): void {
    this.dropSnaps();
    this.model.reset();
    this.redrawAll();
  }

  /** Copy of the current picture at the given size (thumbnails, avatars). */
  snapshot(size = 256): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = get2d(c, false);
    ctx.drawImage(this.baseCanvas, 0, 0, size, size);
    return c;
  }

  /** Keyboard shortcuts (PC). Returns an unbind function. */
  bindKeyboard(target: Window | HTMLElement = window): () => void {
    const down = (ev: Event) => {
      const e = ev as KeyboardEvent;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
        return;
      }
      if (mod && k === "y") {
        e.preventDefault();
        this.redo();
        return;
      }
      if (mod || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        this.router.spaceHeld = true;
        this.stage.style.cursor = "grab";
        return;
      }
      const tool = TOOLS_INFO.find((t) => t.key.toLowerCase() === k)?.tool;
      if (tool) return this.setTool(tool);
      if (k === "i") return this.setTool("eyedropper");
      if (k === "[") return this.setSize(this.state.sizePx - (this.state.sizePx > 10 ? 2 : 1));
      if (k === "]") return this.setSize(this.state.sizePx + (this.state.sizePx >= 10 ? 2 : 1));
      if (k === "+" || k === "=") return this.zoomBy(1.25);
      if (k === "-" || k === "_") return this.zoomBy(0.8);
      if (k === "0") return this.fit();
      if (/^[1-9]$/.test(k)) return this.setOpacity(Number(k) / 10);
    };
    const up = (ev: Event) => {
      if ((ev as KeyboardEvent).code === "Space") {
        this.router.spaceHeld = false;
        this.stage.style.cursor = "";
      }
    };
    target.addEventListener("keydown", down);
    target.addEventListener("keyup", up);
    const off = () => {
      target.removeEventListener("keydown", down);
      target.removeEventListener("keyup", up);
    };
    this.cleanup.push(off);
    return off;
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    for (const f of this.cleanup) f();
    this.stage.remove();
    this.listeners.clear();
  }

  /* ------------------------------------------------------------ layout and view */

  private rasterSizeFor(fit: number): number {
    const dpr = Math.min(typeof devicePixelRatio === "number" ? devicePixelRatio : 1, 2);
    return Math.round(clamp(fit * dpr * 1.25, 640, this.opts.maxRaster ?? 1600) / 8) * 8;
  }

  /** Recomputes the fit size; rebuilds the raster when the resolution should change noticeably. */
  layout(): void {
    const r = this.stage.getBoundingClientRect();
    const margin = this.opts.margin ?? 0;
    const i = this.inset();
    const fit = Math.max(120, Math.floor(Math.min((r.width - margin * 2) / (1 + i.left + i.right), (r.height - margin * 2) / (1 + i.top + i.bottom))));
    this.fitSize = fit;
    this.paper.style.width = `${fit}px`;
    this.paper.style.height = `${fit}px`;
    const want = this.rasterSizeFor(fit);
    if (Math.abs(want - this.raster.size) / this.raster.size > 0.2) {
      this.raster = new Raster(want, this.model.bg, this.baseCanvas);
      this.liveCanvas.width = want;
      this.liveCanvas.height = want;
      this.liveCtx = get2d(this.liveCanvas, false);
      this.dropSnaps();
      this.snapPool = [];
      this.redrawAll();
    }
    this.applyTransform();
  }

  setAlign(align: "center" | "top"): void {
    this.opts.align = align;
    this.applyTransform();
  }

  private inset(): { top: number; right: number; bottom: number; left: number } {
    const i = this.opts.inset ?? {};
    return { top: i.top ?? 0, right: i.right ?? 0, bottom: i.bottom ?? 0, left: i.left ?? 0 };
  }

  /** Where the paper sits at fit-to-screen: the paper and the room kept beside it are centred together. */
  private origin(): { x: number; y: number } {
    const r = this.stage.getBoundingClientRect();
    const i = this.inset();
    const f = this.fitSize;
    return { x: (r.width - f * (1 + i.left + i.right)) / 2 + f * i.left, y: this.opts.align === "top" ? f * i.top : (r.height - f * (1 + i.top + i.bottom)) / 2 + f * i.top };
  }

  private applyTransform(): void {
    const o = this.origin();
    const z = this.state.zoom;
    // Keep at least a quarter of the paper on screen.
    const r = this.stage.getBoundingClientRect();
    const size = this.fitSize * z;
    const minX = -o.x - size * 0.75;
    const maxX = r.width - o.x - size * 0.25;
    const minY = -o.y - size * 0.75;
    const maxY = r.height - o.y - size * 0.25;
    this.pan.x = clamp(this.pan.x, minX, maxX);
    this.pan.y = clamp(this.pan.y, minY, maxY);
    this.paper.style.transform = `translate(${o.x + this.pan.x}px, ${o.y + this.pan.y}px) scale(${z})`;
  }

  private panBy(dx: number, dy: number): void {
    this.pan.x += dx;
    this.pan.y += dy;
    this.applyTransform();
  }

  private zoomAt(factor: number, clientX: number, clientY: number): void {
    const z0 = this.state.zoom;
    const z1 = clamp(z0 * factor, MIN_ZOOM, MAX_ZOOM);
    if (z1 === z0) return;
    const s = this.stage.getBoundingClientRect();
    const o = this.origin();
    const cx = clientX - s.left - o.x;
    const cy = clientY - s.top - o.y;
    const lx = (cx - this.pan.x) / z0;
    const ly = (cy - this.pan.y) / z0;
    this.pan.x = cx - lx * z1;
    this.pan.y = cy - ly * z1;
    this.update({ zoom: z1 });
    this.applyTransform();
  }

  /* ------------------------------------------------------------ input */

  private bindPointer(): void {
    const el = this.stage;
    const sample = (e: PointerEvent): PointerSample => ({
      id: e.pointerId,
      kind: e.pointerType === "pen" ? "pen" : e.pointerType === "touch" ? "touch" : "mouse",
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
      pressure: e.pressure,
      width: e.width || 0,
      height: e.height || 0,
      button: e.button,
      tilt: tiltAmount(e as PointerEvent & { altitudeAngle?: number }),
    });
    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic events */
      }
      this.router.down(sample(e));
    };
    const onMove = (e: PointerEvent) => {
      const isLive = this.live?.pointer === e.pointerId;
      if (isLive) {
        const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
        for (const ce of events.length ? events : [e]) this.router.move(sample(ce));
        if (this.live && typeof e.getPredictedEvents === "function") {
          this.live.predicted = e.getPredictedEvents().slice(0, 3).map((pe) => this.toPoint(sample(pe)));
        }
        this.scheduleLive();
      } else {
        this.router.move(sample(e));
      }
    };
    const onUp = (e: PointerEvent) => this.router.up(sample(e));
    const onCancel = (e: PointerEvent) => this.router.cancel(sample(e));
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Trackpad pinch arrives as ctrl+wheel with small deltas.
      const k = e.ctrlKey ? 0.01 : 0.0015;
      this.zoomAt(Math.exp(-e.deltaY * k), e.clientX, e.clientY);
    };
    const onBlur = () => this.router.reset();
    const noMenu = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("contextmenu", noMenu);
    // Safari: stop page pinch-zoom gestures over the canvas.
    el.addEventListener("gesturestart", noMenu);
    el.addEventListener("gesturechange", noMenu);
    // iOS: touch-action alone doesn't always stop the browser's own handling (scrolling the page behind,
    // the long-press magnifier, text selection), which cancels the pointer mid-stroke. Claim the touches.
    el.addEventListener("touchstart", noMenu, { passive: false });
    el.addEventListener("touchmove", noMenu, { passive: false });
    window.addEventListener("blur", onBlur);
    this.cleanup.push(() => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("contextmenu", noMenu);
      el.removeEventListener("gesturestart", noMenu);
      el.removeEventListener("gesturechange", noMenu);
      el.removeEventListener("touchstart", noMenu);
      el.removeEventListener("touchmove", noMenu);
      window.removeEventListener("blur", onBlur);
    });
  }

  /** Client coordinates → canvas-relative point with pressure and model time. */
  private toPoint(p: PointerSample): Point {
    const r = this.paper.getBoundingClientRect();
    const x = (p.x - r.left) / r.width;
    const y = (p.y - r.top) / r.height;
    const pr = this.pressure.sample(p.kind, x, y, p.t, p.pressure, p.tilt);
    return [x, y, pr, this.model.timeAt(p.t)];
  }

  private strokeStart(p: PointerSample): void {
    const tool = this.state.tool;
    this.update({ lastPointer: p.kind, pressureSource: this.pressure.source(p.kind) });
    const r = this.paper.getBoundingClientRect();
    const rx = (p.x - r.left) / r.width;
    const ry = (p.y - r.top) / r.height;
    if (tool === "eyedropper") {
      if (rx >= 0 && rx <= 1 && ry >= 0 && ry <= 1) {
        const hex = this.raster.pick(rx, ry);
        this.setColor(hex);
        this.colors.use(hex);
      }
      this.setTool(this.prevTool === "eyedropper" ? "pen" : this.prevTool);
      this.live = null;
      return;
    }
    this.pressure.begin(rx, ry, p.t);
    const strokeTool: StrokeTool = tool === "shapes" || tool === "fill" ? "pen" : tool;
    this.live = {
      pointer: p.id,
      kind: p.kind,
      tool: strokeTool,
      color: this.state.color,
      size: this.state.sizePx / SIZE_REFERENCE,
      opacity: this.state.opacity,
      pts: [this.toPoint(p)],
      predicted: [],
      snapped: null,
      holdTimer: null,
      lastMoveAt: { x: rx, y: ry },
      hits: new Set(),
    };
    if (tool !== "fill") {
      this.styleLiveLayer();
      this.armHold();
      this.scheduleLive();
    }
  }

  private strokeMove(p: PointerSample): void {
    const s = this.live;
    if (!s || s.snapped) return;
    const pt = this.toPoint(p);
    const last = s.pts[s.pts.length - 1]!;
    if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 0.0006 && pt[3] - last[3] < 12) return;
    s.pts.push(pt);
    if (Math.hypot(pt[0] - s.lastMoveAt.x, pt[1] - s.lastMoveAt.y) > 0.006) {
      s.lastMoveAt = { x: pt[0], y: pt[1] };
      this.armHold();
    }
    if (this.state.tool === "eraser" && this.state.eraserMode === "stroke") this.hitTest(pt);
  }

  private strokeEnd(p: PointerSample): void {
    const s = this.live;
    if (!s) return;
    this.live = null;
    if (s.holdTimer) clearTimeout(s.holdTimer);
    const tool = this.state.tool;
    if (tool === "fill") {
      const pt = this.toPoint(p);
      if (pt[0] >= 0 && pt[0] <= 1 && pt[1] >= 0 && pt[1] <= 1) {
        this.checkpoint();
        const op = this.model.addFill(s.color, s.opacity, pt[0], pt[1]);
        this.raster.append(op);
        this.colors.use(s.color);
      }
      return;
    }
    this.clearLive();
    if (tool === "eraser" && this.state.eraserMode === "stroke") {
      // The raster already previews the erase; commit it and render the final state once.
      // (No snapshot: undoing an erase re-renders.)
      if (s.hits.size) {
        this.model.erase([...s.hits]);
        this.redrawAll();
      }
      return;
    }
    let pts = s.pts;
    let shape: ShapeKind | undefined;
    if (s.snapped) {
      pts = s.snapped.pts;
      shape = s.snapped.shape;
    } else if (tool === "shapes") {
      const r = recognizeShape(pts, { forceLine: true });
      if (r) {
        pts = r.pts;
        shape = r.shape;
      }
    }
    this.checkpoint();
    const op = this.model.addStroke({ tool: s.tool, color: s.color, size: s.size, opacity: s.opacity, pts, ...(shape ? { shape } : {}) });
    this.raster.append(op);
    if (s.tool !== "eraser") this.colors.use(s.color);
  }

  private strokeCancel(): void {
    const s = this.live;
    this.live = null;
    if (s?.holdTimer) clearTimeout(s.holdTimer);
    this.clearLive();
    if (s?.hits.size) this.redrawAll();
  }

  private armHold(): void {
    const s = this.live;
    if (!s) return;
    if (s.holdTimer) clearTimeout(s.holdTimer);
    const tool = this.state.tool;
    if (tool === "eraser" || tool === "fill") return;
    s.holdTimer = setTimeout(() => {
      if (this.live !== s || s.pts.length < 4) return;
      const r = recognizeShape(s.pts, { forceLine: tool === "shapes" });
      if (r) {
        s.snapped = r;
        this.scheduleLive();
      }
    }, HOLD_TO_SNAP_MS);
  }

  private hitTest(pt: Point): void {
    const s = this.live!;
    const radius = Math.max(0.008, (this.state.sizePx / SIZE_REFERENCE) * 1.2);
    let changed = false;
    for (const op of visibleOps(this.model.operations)) {
      if (op.k !== "stroke" || op.tool === "eraser" || s.hits.has(op.id)) continue;
      if (distToPolyline(pt[0], pt[1], op.pts) <= radius + op.size * 0.6) {
        s.hits.add(op.id);
        changed = true;
      }
    }
    if (changed && !this.hitRenderPending) {
      // Preview the erase at most once per frame: re-rendering is the expensive part.
      this.hitRenderPending = true;
      requestAnimationFrame(() => {
        this.hitRenderPending = false;
        if (this.live === s) this.raster.renderAll(this.model.operations, { skipIds: s.hits });
      });
    }
  }

  private checkpoint(): void {
    const S = this.raster.size;
    const max = clamp(Math.floor(48e6 / (S * S * 4)), 3, 24);
    let c = this.snapPool.pop();
    if (!c || c.width !== S) {
      c = document.createElement("canvas");
      c.width = S;
      c.height = S;
    }
    const ctx = get2d(c, false);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(this.baseCanvas, 0, 0);
    this.snaps.push({ len: this.model.operations.length, canvas: c });
    while (this.snaps.length > max) this.snapPool.push(this.snaps.shift()!.canvas);
  }

  private dropSnaps(): void {
    for (const s of this.snaps) this.snapPool.push(s.canvas);
    this.snaps = [];
  }

  /* ------------------------------------------------------------ live layer */

  private styleLiveLayer(): void {
    const s = this.live!;
    const look = TOOL_LOOKS[s.tool];
    const st = this.liveCanvas.style;
    st.opacity = String(s.tool === "eraser" ? 1 : s.opacity * look.alpha);
    st.mixBlendMode = look.composite === "multiply" ? "multiply" : "normal";
  }

  private scheduleLive(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.drawLive();
    });
  }

  private drawLive(): void {
    const s = this.live;
    this.clearLive();
    if (!s || this.state.tool === "fill" || (this.state.tool === "eraser" && this.state.eraserMode === "stroke")) {
      if (s && this.state.tool === "eraser") this.drawEraserCursor(s);
      return;
    }
    const pts = s.snapped ? s.snapped.pts : s.predicted.length ? [...s.pts, ...s.predicted] : s.pts;
    const S = this.raster.size;
    traceStroke(this.liveCtx, { tool: s.tool, color: s.color, size: s.size, id: this.model.operations.length }, pts, S, { bg: this.model.bg, complete: !!s.snapped });
    this.liveBox = strokeBox(pts, s.size * S * 3 + 4, S);
  }

  private drawEraserCursor(s: LiveStroke): void {
    const last = s.pts[s.pts.length - 1]!;
    const S = this.raster.size;
    const r = Math.max(0.008, (this.state.sizePx / SIZE_REFERENCE) * 1.2) * S;
    this.liveCanvas.style.opacity = "1";
    this.liveCtx.save();
    this.liveCtx.strokeStyle = "rgba(255,122,69,.9)";
    this.liveCtx.lineWidth = Math.max(1, S / 600);
    this.liveCtx.beginPath();
    this.liveCtx.arc(last[0] * S, last[1] * S, r, 0, Math.PI * 2);
    this.liveCtx.stroke();
    this.liveCtx.restore();
    this.liveBox = { x: Math.floor(last[0] * S - r - 4), y: Math.floor(last[1] * S - r - 4), w: Math.ceil(2 * r + 8), h: Math.ceil(2 * r + 8) };
  }

  private clearLive(): void {
    if (this.liveBox) {
      this.liveCtx.clearRect(this.liveBox.x, this.liveBox.y, this.liveBox.w, this.liveBox.h);
      this.liveBox = null;
    }
  }

  private redrawAll(): void {
    this.raster.bg = this.model.bg;
    this.raster.renderAll(this.model.operations);
  }

  /* ------------------------------------------------------------ state */

  private update(patch: Partial<EngineState>): void {
    let changed = false;
    for (const [k, v] of Object.entries(patch) as [keyof EngineState, EngineState[keyof EngineState]][]) {
      if (this.state[k] !== v) changed = true;
    }
    if (!changed) return;
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn(this.state);
  }
}
