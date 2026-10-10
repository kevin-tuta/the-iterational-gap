import { z } from "zod";
import { LIMITS } from "./limits.js";

/**
 * Drawings are lists of operations on a square canvas.
 * Coordinates are canvas-relative (0..1 on both axes), so a drawing replays identically on
 * every screen. Sizes are fractions of the canvas width. Times are milliseconds since the
 * drawing started, which powers the time-lapse replay.
 *
 * Drawings are the largest and most frequent payloads, so they are validated by a hand-written
 * checker (wrapped as a Zod schema) rather than per-point Zod tuples: a full 24,000-point drawing
 * validates in well under a millisecond, which matters under Workers CPU limits.
 */

export const TOOLS = ["pen", "pencil", "marker", "highlighter", "brush", "eraser"] as const;
export type StrokeTool = (typeof TOOLS)[number];

export const SHAPES = ["line", "rect", "ellipse", "triangle"] as const;
export type ShapeKind = (typeof SHAPES)[number];

/** [x, y, pressure, t] */
export type Point = [number, number, number, number];

export interface StrokeOp {
  k: "stroke";
  id: number;
  tool: StrokeTool;
  /** #rrggbb */
  color: string;
  /** Fraction of the canvas width. */
  size: number;
  opacity: number;
  /** Set when shape snap replaced the freehand points with a clean shape. */
  shape?: ShapeKind;
  pts: Point[];
}

export interface FillOp {
  k: "fill";
  id: number;
  color: string;
  opacity: number;
  x: number;
  y: number;
  t: number;
}

/** Whole-stroke eraser: removes earlier operations by id. */
export interface EraseOp {
  k: "erase";
  id: number;
  ids: number[];
  t: number;
}

export interface ClearOp {
  k: "clear";
  id: number;
  t: number;
}

export type Op = StrokeOp | FillOp | EraseOp | ClearOp;

/** One more frame of an animated drawing: its own operations, timed from its own start. */
export interface Frame {
  ops: Op[];
  dur: number;
}

export interface Drawing {
  /** Drawing format version. */
  fv: 1;
  bg: string;
  /** The picture (the first frame of an animation). */
  ops: Op[];
  /** Total drawing time in ms (end of the time-lapse). */
  dur: number;
  /** Animation ("Animate"): the frames after the first. Absent or empty for a still picture. */
  frames?: Frame[];
}

export const BLANK_DRAWING: Drawing = { fv: 1, bg: "#ffffff", ops: [], dur: 0 };

const COLOR = /^#[0-9a-f]{6}$/i;
const toolSet = new Set<string>(TOOLS);
const shapeSet = new Set<string>(SHAPES);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isInt = (v: unknown, min: number, max: number) => isNum(v) && Number.isInteger(v) && v >= min && v <= max;
const inRange = (v: unknown, min: number, max: number) => isNum(v) && v >= min && v <= max;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k));
const T_MAX = LIMITS.maxDrawingMs;

/** Checks one list of operations; `budget.points` counts points across every frame. */
function checkOps(ops: unknown, budget: { points: number }, where: string): string | null {
  if (!Array.isArray(ops) || ops.length > LIMITS.maxOps) return `${where}too many operations`;
  for (let i = 0; i < ops.length; i++) {
    const op: unknown = ops[i];
    if (!isObj(op) || !isInt(op.id, 0, 1e9)) return `${where}op ${i}: bad op`;
    switch (op.k) {
      case "stroke": {
        if (!onlyKeys(op, ["k", "id", "tool", "color", "size", "opacity", "shape", "pts"])) return `${where}op ${i}: unknown field`;
        if (typeof op.tool !== "string" || !toolSet.has(op.tool)) return `${where}op ${i}: unknown tool`;
        if (typeof op.color !== "string" || !COLOR.test(op.color)) return `${where}op ${i}: bad colour`;
        if (!inRange(op.size, 0.0005, 0.25) || !inRange(op.opacity, 0, 1)) return `${where}op ${i}: bad size or opacity`;
        if (op.shape !== undefined && (typeof op.shape !== "string" || !shapeSet.has(op.shape))) return `${where}op ${i}: bad shape`;
        const pts = op.pts;
        if (!Array.isArray(pts) || pts.length < 1 || pts.length > LIMITS.maxPointsPerStroke) return `${where}op ${i}: bad points`;
        for (const p of pts) {
          if (!Array.isArray(p) || p.length !== 4) return `${where}op ${i}: point must be [x, y, pressure, t]`;
          if (!inRange(p[0], -0.25, 1.25) || !inRange(p[1], -0.25, 1.25) || !inRange(p[2], 0, 1) || !isInt(p[3], 0, T_MAX)) return `${where}op ${i}: point out of range`;
        }
        budget.points += pts.length;
        if (budget.points > LIMITS.maxPointsPerDrawing) return `drawing has more than ${LIMITS.maxPointsPerDrawing} points`;
        break;
      }
      case "fill":
        if (!onlyKeys(op, ["k", "id", "color", "opacity", "x", "y", "t"])) return `${where}op ${i}: unknown field`;
        if (typeof op.color !== "string" || !COLOR.test(op.color)) return `${where}op ${i}: bad colour`;
        if (!inRange(op.opacity, 0, 1) || !inRange(op.x, 0, 1) || !inRange(op.y, 0, 1) || !isInt(op.t, 0, T_MAX)) return `${where}op ${i}: bad fill`;
        break;
      case "erase":
        if (!onlyKeys(op, ["k", "id", "ids", "t"])) return `${where}op ${i}: unknown field`;
        if (!Array.isArray(op.ids) || op.ids.length < 1 || op.ids.length > LIMITS.maxOps || !op.ids.every((x) => isInt(x, 0, 1e9))) return `${where}op ${i}: bad ids`;
        if (!isInt(op.t, 0, T_MAX)) return `${where}op ${i}: bad time`;
        break;
      case "clear":
        if (!onlyKeys(op, ["k", "id", "t"]) || !isInt(op.t, 0, T_MAX)) return `${where}op ${i}: bad clear`;
        break;
      default:
        return `${where}op ${i}: unknown kind`;
    }
  }
  return null;
}

/** Returns null when `v` is a valid Drawing, or a short reason. */
export function checkDrawing(v: unknown): string | null {
  if (!isObj(v) || !onlyKeys(v, ["fv", "bg", "ops", "dur", "frames"])) return "drawing must be {fv, bg, ops, dur, frames?}";
  if (v.fv !== 1) return "unknown drawing format";
  if (typeof v.bg !== "string" || !COLOR.test(v.bg)) return "bg must be #rrggbb";
  if (!isInt(v.dur, 0, T_MAX)) return "bad duration";
  const budget = { points: 0 };
  const base = checkOps(v.ops, budget, "");
  if (base) return base;
  if (v.frames === undefined) return null;
  if (!Array.isArray(v.frames) || v.frames.length > LIMITS.maxFrames - 1) return `at most ${LIMITS.maxFrames} frames`;
  for (let f = 0; f < v.frames.length; f++) {
    const fr: unknown = v.frames[f];
    if (!isObj(fr) || !onlyKeys(fr, ["ops", "dur"]) || !isInt(fr.dur, 0, T_MAX)) return `frame ${f + 2}: must be {ops, dur}`;
    const bad = checkOps(fr.ops, budget, `frame ${f + 2}: `);
    if (bad) return bad;
  }
  return null;
}

export const DrawingSchema: z.ZodType<Drawing> = z.custom<Drawing>((v) => checkDrawing(v) === null, {
  message: "invalid drawing",
});

/** Validates and returns a reason, for clients that want to check before sending. */
export function isDrawing(v: unknown): v is Drawing {
  return checkDrawing(v) === null;
}

/** Points in a drawing, across all its frames. */
export function countPoints(d: Drawing): number {
  let n = 0;
  for (const ops of [d.ops, ...(d.frames ?? []).map((f) => f.ops)]) for (const op of ops) if (op.k === "stroke") n += op.pts.length;
  return n;
}

/** True when the drawing is an animation (more than one frame). */
export const isAnimated = (d: Drawing): boolean => (d.frames?.length ?? 0) > 0;

/** Every frame as a still drawing (a still picture is one frame). */
export function drawingFrames(d: Drawing): Drawing[] {
  return [{ fv: 1, bg: d.bg, ops: d.ops, dur: d.dur }, ...(d.frames ?? []).map((f) => ({ fv: 1 as const, bg: d.bg, ops: f.ops, dur: f.dur }))];
}

/** True when nothing was drawn on any frame. */
export const isBlankDrawing = (d: Drawing): boolean => d.ops.length === 0 && (d.frames ?? []).every((f) => f.ops.length === 0);

/** How long an animation shows each frame, and how many times the reveal plays it through. */
export const FRAME_MS = 500;
export const REVEAL_LOOPS = 3;
