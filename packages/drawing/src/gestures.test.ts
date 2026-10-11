import { describe, expect, it } from "vitest";
import { PointerRouter, type PointerSample, type RouterSink } from "./gestures.js";

/** Recorded-style input traces run through the router; we check what it decided. */

function rig() {
  const log: string[] = [];
  const sink: RouterSink = {
    strokeStart: (p) => log.push(`start:${p.id}`),
    strokeMove: (p) => log.push(`move:${p.id}`),
    strokeEnd: (p) => log.push(`end:${p.id}`),
    strokeCancel: () => log.push("cancel"),
    pan: () => log.push("pan"),
    zoom: () => log.push("zoom"),
    undo: () => log.push("undo"),
    redo: () => log.push("redo"),
    penDetected: () => log.push("pen"),
  };
  return { log, router: new PointerRouter(sink) };
}

const s = (id: number, kind: PointerSample["kind"], x: number, y: number, t: number, extra: Partial<PointerSample> = {}): PointerSample => ({
  id, kind, x, y, t, pressure: 0.5, width: 10, height: 10, button: 0, tilt: 0, ...extra,
});

const compact = (log: string[]) => log.filter((l, i) => !(l === log[i - 1] && (l === "pan" || l === "zoom" || l.startsWith("move"))));

describe("pointer routing", () => {
  it("one finger draws", () => {
    const { log, router } = rig();
    router.down(s(1, "touch", 10, 10, 0));
    router.move(s(1, "touch", 20, 20, 16));
    router.up(s(1, "touch", 20, 20, 32));
    expect(log).toEqual(["start:1", "move:1", "end:1"]);
  });

  it("a second finger cancels the stray mark and becomes pinch-zoom", () => {
    const { log, router } = rig();
    router.down(s(1, "touch", 100, 100, 0));
    router.move(s(1, "touch", 102, 101, 16));
    router.down(s(2, "touch", 200, 100, 60));
    router.move(s(1, "touch", 80, 100, 100));
    router.move(s(2, "touch", 230, 100, 100));
    router.up(s(1, "touch", 80, 100, 400));
    router.up(s(2, "touch", 230, 100, 400));
    expect(compact(log).slice(0, 3)).toEqual(["start:1", "move:1", "cancel"]);
    expect(log).toContain("zoom");
    expect(log.filter((l) => l.startsWith("end"))).toEqual([]);
    expect(log).not.toContain("undo");
  });

  it("two-finger tap undoes, three-finger tap redoes", () => {
    const a = rig();
    a.router.down(s(1, "touch", 100, 100, 0));
    a.router.down(s(2, "touch", 160, 100, 20));
    a.router.up(s(1, "touch", 100, 100, 120));
    a.router.up(s(2, "touch", 160, 100, 130));
    expect(a.log).toEqual(["start:1", "cancel", "undo"]);

    const b = rig();
    b.router.down(s(1, "touch", 100, 100, 0));
    b.router.down(s(2, "touch", 160, 100, 15));
    b.router.down(s(3, "touch", 220, 100, 30));
    for (const id of [1, 2, 3]) b.router.up(s(id, "touch", 100 + 60 * (id - 1), 100, 150));
    expect(b.log).toEqual(["start:1", "cancel", "redo"]);
  });

  it("pen mode: the pen draws, fingers only pan and zoom, a palm is ignored", () => {
    const { log, router } = rig();
    router.down(s(9, "pen", 50, 50, 0));
    router.move(s(9, "pen", 60, 60, 16));
    // Palm lands while drawing: ignored.
    router.down(s(4, "touch", 300, 300, 20, { width: 80, height: 70 }));
    router.move(s(4, "touch", 310, 310, 40, { width: 80, height: 70 }));
    // A finger lands while the pen draws: also ignored.
    router.down(s(5, "touch", 200, 200, 30));
    router.move(s(5, "touch", 240, 200, 50));
    router.up(s(9, "pen", 60, 60, 60));
    router.up(s(4, "touch", 310, 310, 70));
    router.up(s(5, "touch", 240, 200, 70));
    expect(log).toEqual(["pen", "start:9", "move:9", "end:9"]);
    // Afterwards, one finger pans instead of drawing.
    router.down(s(6, "touch", 100, 100, 100));
    router.move(s(6, "touch", 140, 100, 130));
    router.up(s(6, "touch", 140, 100, 160));
    expect(log.slice(4)).toEqual(["pan"]);
  });

  it("very large contacts never draw", () => {
    const { log, router } = rig();
    router.down(s(1, "touch", 10, 10, 0, { width: 90, height: 90 }));
    router.move(s(1, "touch", 30, 30, 16, { width: 90, height: 90 }));
    router.up(s(1, "touch", 30, 30, 32, { width: 90, height: 90 }));
    expect(log).toEqual([]);
  });

  it("mouse: left draws, middle pans, space+drag pans", () => {
    const { log, router } = rig();
    router.down(s(1, "mouse", 0, 0, 0));
    router.up(s(1, "mouse", 0, 0, 10));
    router.down(s(1, "mouse", 0, 0, 20, { button: 1 }));
    router.move(s(1, "mouse", 5, 5, 30));
    router.up(s(1, "mouse", 5, 5, 40, { button: 1 }));
    router.spaceHeld = true;
    router.down(s(1, "mouse", 0, 0, 50));
    router.move(s(1, "mouse", 9, 0, 60));
    router.up(s(1, "mouse", 9, 0, 70));
    expect(log).toEqual(["start:1", "end:1", "pan", "pan"]);
  });

  it("a slow two-finger hold-and-move is not an undo", () => {
    const { log, router } = rig();
    router.down(s(1, "touch", 100, 100, 0));
    router.down(s(2, "touch", 160, 100, 10));
    router.move(s(2, "touch", 200, 140, 50));
    router.up(s(1, "touch", 100, 100, 100));
    router.up(s(2, "touch", 200, 140, 110));
    expect(log).not.toContain("undo");
  });
});

describe("finger sizes on phones", () => {
  it("draws with a wide fingertip (iPhone reports ~50 px) when no pen is in use", () => {
    const log: string[] = [];
    const r = new PointerRouter({
      strokeStart: () => log.push("start"),
      strokeMove: () => log.push("move"),
      strokeEnd: () => log.push("end"),
      strokeCancel: () => log.push("cancel"),
      pan: () => undefined,
      zoom: () => undefined,
      undo: () => undefined,
      redo: () => undefined,
      penDetected: () => undefined,
    });
    const finger = (x: number, t: number) => ({ id: 1, kind: "touch" as const, x, y: 50, t, pressure: 0.5, width: 52, height: 48, button: 0, tilt: 0 });
    r.down(finger(10, 0));
    r.move(finger(20, 16));
    r.up(finger(30, 32));
    expect(log).toEqual(["start", "move", "end"]);
    // With a pen in use, the same contact is a resting hand.
    r.penMode = true;
    log.length = 0;
    r.down(finger(10, 100));
    r.up(finger(10, 120));
    expect(log).toEqual([]);
  });
});

