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

export interface Drawing {
  /** Drawing format version. */
  fv: 1;
  bg: string;
  ops: Op[];
  /** Total drawing time in ms (end of the time-lapse). */
  dur: number;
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

/** Returns null when `v` is a valid Drawing, or a short reason. */
export function checkDrawing(v: unknown): string | null {
  if (!isObj(v) || !onlyKeys(v, ["fv", "bg", "ops", "dur"])) return "drawing must be {fv, bg, ops, dur}";
  if (v.fv !== 1) return "unknown drawing format";
  if (typeof v.bg !== "string" || !COLOR.test(v.bg)) return "bg must be #rrggbb";
  if (!isInt(v.dur, 0, T_MAX)) return "bad duration";
  if (!Array.isArray(v.ops) || v.ops.length > LIMITS.maxOps) return "too many operations";
  let points = 0;
  for (let i = 0; i < v.ops.length; i++) {
    const op: unknown = v.ops[i];
    if (!isObj(op) || !isInt(op.id, 0, 1e9)) return `op ${i}: bad op`;
    switch (op.k) {
      case "stroke": {
        if (!onlyKeys(op, ["k", "id", "tool", "color", "size", "opacity", "shape", "pts"])) return `op ${i}: unknown field`;
        if (typeof op.tool !== "string" || !toolSet.has(op.tool)) return `op ${i}: unknown tool`;
        if (typeof op.color !== "string" || !COLOR.test(op.color)) return `op ${i}: bad colour`;
        if (!inRange(op.size, 0.0005, 0.25) || !inRange(op.opacity, 0, 1)) return `op ${i}: bad size or opacity`;
        if (op.shape !== undefined && (typeof op.shape !== "string" || !shapeSet.has(op.shape))) return `op ${i}: bad shape`;
        const pts = op.pts;
        if (!Array.isArray(pts) || pts.length < 1 || pts.length > LIMITS.maxPointsPerStroke) return `op ${i}: bad points`;
        for (const p of pts) {
          if (!Array.isArray(p) || p.length !== 4) return `op ${i}: point must be [x, y, pressure, t]`;
          if (!inRange(p[0], -0.25, 1.25) || !inRange(p[1], -0.25, 1.25) || !inRange(p[2], 0, 1) || !isInt(p[3], 0, T_MAX)) return `op ${i}: point out of range`;
        }
        points += pts.length;
        if (points > LIMITS.maxPointsPerDrawing) return `drawing has more than ${LIMITS.maxPointsPerDrawing} points`;
        break;
      }
      case "fill":
        if (!onlyKeys(op, ["k", "id", "color", "opacity", "x", "y", "t"])) return `op ${i}: unknown field`;
        if (typeof op.color !== "string" || !COLOR.test(op.color)) return `op ${i}: bad colour`;
        if (!inRange(op.opacity, 0, 1) || !inRange(op.x, 0, 1) || !inRange(op.y, 0, 1) || !isInt(op.t, 0, T_MAX)) return `op ${i}: bad fill`;
        break;
      case "erase":
        if (!onlyKeys(op, ["k", "id", "ids", "t"])) return `op ${i}: unknown field`;
        if (!Array.isArray(op.ids) || op.ids.length < 1 || op.ids.length > LIMITS.maxOps || !op.ids.every((x) => isInt(x, 0, 1e9))) return `op ${i}: bad ids`;
        if (!isInt(op.t, 0, T_MAX)) return `op ${i}: bad time`;
        break;
      case "clear":
        if (!onlyKeys(op, ["k", "id", "t"]) || !isInt(op.t, 0, T_MAX)) return `op ${i}: bad clear`;
        break;
      default:
        return `op ${i}: unknown kind`;
    }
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

export function countPoints(d: Drawing): number {
  let n = 0;
  for (const op of d.ops) if (op.k === "stroke") n += op.pts.length;
  return n;
}
