import { BLANK_DRAWING, LIMITS, checkDrawing, type Drawing, type Point } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { avatarDrawing } from "./avatar.js";

const wiggle = (id: number, n: number): Drawing["ops"][number] => ({
  k: "stroke",
  id,
  tool: "pen",
  color: "#111214",
  size: 0.012345,
  opacity: 1,
  pts: Array.from({ length: n }, (_, j): Point => [0.1 + (0.8 * j) / n, 0.5 + 0.2 * Math.sin(j / 3 + id), 0.537, j * 16]),
});

describe("avatar drawings", () => {
  it("keeps a simple face as is (minus timing), and it stays a valid drawing", () => {
    const face: Drawing = { fv: 1, bg: "#f7e14b", dur: 4000, ops: [wiggle(0, 20), { k: "fill", id: 1, color: "#d93b3b", opacity: 1, x: 0.5, y: 0.5, t: 900 }] };
    const a = avatarDrawing(face)!;
    expect(checkDrawing(a)).toBeNull();
    expect(a.dur).toBe(0);
    expect(a.ops).toHaveLength(2);
    expect(a.ops[0]!.k === "stroke" && a.ops[0]!.pts).toHaveLength(20);
    expect(JSON.stringify(a).length).toBeLessThanOrEqual(LIMITS.maxAvatarChars);
  });

  it("drops what was erased or cleared", () => {
    const d: Drawing = { ...BLANK_DRAWING, ops: [wiggle(0, 5), { k: "clear", id: 1, t: 100 }, wiggle(2, 5), wiggle(3, 5), { k: "erase", id: 4, ids: [2], t: 200 }] };
    const a = avatarDrawing(d)!;
    expect(a.ops).toHaveLength(1);
    expect(a.ops.every((o) => o.k === "stroke" || o.k === "fill")).toBe(true);
  });

  it("simplifies a busy drawing until it fits", () => {
    const busy: Drawing = { ...BLANK_DRAWING, ops: Array.from({ length: 20 }, (_, i) => wiggle(i, 120)) };
    expect(JSON.stringify(busy).length).toBeGreaterThan(LIMITS.maxAvatarChars * 10);
    const a = avatarDrawing(busy)!;
    expect(a).not.toBeNull();
    expect(JSON.stringify(a).length).toBeLessThanOrEqual(LIMITS.maxAvatarChars);
    expect(checkDrawing(a)).toBeNull();
    expect(a.ops).toHaveLength(20);
  });

  it("gives up on something far too detailed for an avatar", () => {
    const huge: Drawing = { ...BLANK_DRAWING, ops: Array.from({ length: 900 }, (_, i) => wiggle(i, 40)) };
    expect(avatarDrawing(huge)).toBeNull();
  });
});
