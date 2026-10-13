import { PATCH, patchNeighbours, patchPoints, type Drawing, type PatchGrid } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { assignSheets, pickSquare } from "../lib/patch/assign.js";
import { createRng } from "../shared/rng.js";
import { Harness } from "../testing/harness.js";

const THREE = ["a", "b", "c"];

const line = (x: number): Drawing => ({ fv: 1, bg: "#ffffff", dur: 500, ops: [{ k: "stroke", id: 0, tool: "pen", color: "#111214", size: 0.01, opacity: 1, pts: [[x, 0.1, 0.5, 0], [x, 0.9, 0.5, 400]] }] });

/** A room that has voted for Patchwork and started it: everyone writing a prompt. */
function game(names: string[] = THREE, settings: { patchGrid?: PatchGrid; patchGames?: number } = {}, seed = 4): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { patchGrid: "2x2", ...settings } });
  for (const n of names) h.send(n, { type: "voteGame", game: "patch" });
  h.send(names[0]!, { type: "startGame" });
  return h;
}

const g = (h: Harness) => h.state.patch!;
const id = (h: Harness, n: string): string => h.ids.get(n)!;
const writeAll = (h: Harness, names: string[] = THREE): void => names.forEach((n) => h.send(n, { type: "patchPrompt", text: `${n}'s prompt` }));
/** Everyone with a square this turn hands one in. */
const drawAll = (h: Harness, names: string[] = THREE): void => {
  const turn = g(h).turn;
  for (const n of names) if (h.state.phase === "patchDraw" && g(h).turn === turn && g(h).jobs[id(h, n)]) h.send(n, { type: "patchDrawing", turn, drawing: line(0.5) });
};
const drawToReveal = (h: Harness, names: string[] = THREE): void => {
  for (let i = 0; i < 40 && h.state.phase === "patchDraw"; i++) drawAll(h, names);
};
const score = (h: Harness, n: string): number => g(h).scores[id(h, n)]!;

describe("the helpers", () => {
  it("find the squares next to a square", () => {
    expect(patchNeighbours(0, 3, 2)).toEqual({ right: 1, bottom: 3 });
    expect(patchNeighbours(4, 3, 2)).toEqual({ top: 1, right: 5, left: 3 });
    expect(patchNeighbours(4, 3, 3)).toEqual({ top: 1, right: 5, bottom: 7, left: 3 });
  });

  it("turn a rating into points", () => {
    expect(patchPoints(5)).toEqual({ each: 5 * PATCH.points.perStar, author: 5 * PATCH.points.authorPerStar });
    expect(patchPoints(0)).toEqual({ each: 0, author: 0 });
  });

  it("pick a square next to what is already drawn", () => {
    const rng = createRng(1);
    const drawn: (string | undefined)[] = [undefined, undefined, undefined, undefined, "x", undefined, undefined, undefined, undefined];
    for (let i = 0; i < 20; i++) expect([1, 3, 5, 7]).toContain(pickSquare(drawn, 3, 3, rng));
    expect(pickSquare(["x", "x", "x", "x"], 2, 2, rng)).toBeNull();
  });

  it("start everyone on their own sheet, then move them on", () => {
    const rng = createRng(2);
    const players = ["p1", "p2", "p3", "p4"];
    const sheets = players.map((author, i) => ({ id: i, author, drawn: Array.from({ length: 9 }, () => undefined as string | undefined) }));
    const last: Record<string, number> = {};
    for (let turn = 0; turn < 9; turn++) {
      const at = assignSheets(players, sheets, last, turn === 0, rng);
      expect(new Set(Object.values(at)).size).toBe(4);
      players.forEach((p, i) => {
        if (turn === 0) expect(at[p]).toBe(i);
        else expect(at[p]).not.toBe(last[p]);
        const sheet = sheets[at[p]!]!;
        sheet.drawn[sheet.drawn.indexOf(undefined)] = p;
        last[p] = at[p]!;
      });
    }
    // Nine squares over four players: nobody draws more than three of any sheet.
    for (const sh of sheets) for (const p of players) expect(sh.drawn.filter((d) => d === p).length).toBeLessThanOrEqual(3);
    expect(assignSheets(players, sheets, last, false, rng)).toEqual({});
  });

  it("sit players out when sheets run short", () => {
    const rng = createRng(3);
    const sheets = [{ id: 0, author: "p1", drawn: ["p1", undefined] }, { id: 1, author: "p2", drawn: ["p2", "p1"] }];
    const at = assignSheets(["p1", "p2", "p3"], sheets, {}, false, rng);
    expect(Object.values(at)).toEqual([0]);
  });
});

describe("writing prompts", () => {
  it("needs two players", () => {
    const h = new Harness();
    h.join("a");
    h.send("a", { type: "voteGame", game: "patch" });
    h.send("a", { type: "startGame" });
    expect(h.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });
  });

  it("keeps a prompt to its writer and deals one to anyone who asks or runs out of time", () => {
    const h = game();
    expect(h.state.phase).toBe("patchPrompts");
    h.send("a", { type: "patchPrompt", text: "  A cat   surfing " });
    expect(h.last("a", "patchPrompts")).toMatchObject({ game: 0, totalGames: 1, done: [id(h, "a")], mine: "A cat surfing" });
    expect(h.last("b", "patchPrompts")).toMatchObject({ done: [id(h, "a")], mine: null });
    h.send("b", { type: "patchPrompt", text: "" });
    expect(g(h).written[id(h, "b")]).not.toBe("");
    h.runToAlarm();
    expect(h.state.phase).toBe("patchDraw");
    expect(g(h).sheets.map((s) => s.author)).toEqual(THREE.map((n) => id(h, n)));
    expect(g(h).sheets[0]!.prompt).toBe("A cat surfing");
    expect(new Set(g(h).sheets.map((s) => s.prompt)).size).toBe(3);
  });
});

describe("drawing turns", () => {
  it("starts everyone on their own sheet with nothing around the square", () => {
    const h = game();
    writeAll(h);
    expect(h.state.phase).toBe("patchDraw");
    for (const n of THREE) {
      const t = h.last(n, "patchTurn")!;
      expect(t).toMatchObject({ turn: 0, totalTurns: 4, cols: 2, rows: 2, deadline: h.now + 60_000 });
      expect(t.job).toMatchObject({ prompt: `${n}'s prompt`, filled: [], edges: [], done: false });
      expect(g(h).sheets[g(h).jobs[id(h, n)]!.sheet]!.author).toBe(id(h, n));
    }
    expect(h.messages("a", "patchEdge")).toHaveLength(0);
    expect(h.last("a", "progress")).toEqual(expect.objectContaining({ done: 0, total: 3 }));
  });

  it("moves players to another sheet and sends the edges of the squares next to theirs", () => {
    const h = game();
    writeAll(h);
    const first = Object.fromEntries(THREE.map((n) => [n, g(h).jobs[id(h, n)]!]));
    h.send("a", { type: "patchDrawing", turn: 0, drawing: line(0.2) });
    expect(h.last("a", "patchTurn")!.job).toMatchObject({ done: true });
    expect(h.last("b", "progress")).toEqual(expect.objectContaining({ done: 1, total: 3 }));
    h.send("a", { type: "patchDrawing", turn: 0, drawing: line(0.2) });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    h.clear();
    drawAll(h, ["b", "c"]);
    expect(g(h).turn).toBe(1);
    for (const n of THREE) {
      const job = g(h).jobs[id(h, n)]!;
      expect(job.sheet).not.toBe(first[n]!.sheet);
      const t = h.last(n, "patchTurn")!;
      // The second square of a sheet always touches the first on a 2 × 2 sheet, or sits across from it.
      const next = patchNeighbours(job.square, 2, 2);
      const touching = Object.entries(next).filter(([, sq]) => g(h).sheets[job.sheet]!.squares[sq] !== null).map(([side]) => side);
      expect(touching.length).toBe(1);
      expect(t.job!.edges).toEqual(touching);
      expect(h.messages(n, "patchEdge").map((e) => e.side)).toEqual(touching);
      expect(t.job!.filled).toHaveLength(1);
    }
  });

  it("fills every square in a turn per square, each sheet in drawing order", () => {
    const h = game(THREE, { patchGrid: "2x3" });
    writeAll(h);
    drawToReveal(h);
    expect(h.state.phase).toBe("patchReveal");
    expect(g(h).turn).toBe(5);
    for (const sh of g(h).sheets) {
      expect(sh.squares.every((q) => q !== null && q.by !== null)).toBe(true);
      expect(sh.squares.map((q) => q!.turn).sort()).toEqual([0, 1, 2, 3, 4, 5]);
      // Six squares, three players: two each.
      for (const n of THREE) expect(sh.squares.filter((q) => q!.by === id(h, n))).toHaveLength(2);
    }
  });

  it("leaves a square blank when time runs out, and drops animation frames", () => {
    const h = game();
    writeAll(h);
    h.send("a", { type: "patchDrawing", turn: 0, drawing: { ...line(0.3), frames: [{ ops: [], dur: 0 }] } });
    h.runToAlarm();
    expect(g(h).turn).toBe(1);
    const squares = g(h).sheets.flatMap((s) => s.squares).filter((q) => q !== null);
    expect(squares).toHaveLength(3);
    expect(squares.filter((q) => q!.by === null)).toHaveLength(2);
    expect(squares.find((q) => q!.by !== null)!.drawing.frames).toBeUndefined();
    // A blank square next door has no edge to show.
    for (const n of THREE) expect(h.last(n, "patchTurn")!.job!.edges.length).toBe(h.messages(n, "patchEdge").filter((e) => e.turn === 1).length);
  });

  it("carries on when someone leaves: their sheet still gets finished", () => {
    const h = game(["a", "b", "c", "d"]);
    writeAll(h, ["a", "b", "c", "d"]);
    h.send("d", { type: "leave" });
    expect(g(h).players).toHaveLength(3);
    expect(h.last("a", "progress")).toEqual(expect.objectContaining({ total: 3 }));
    drawToReveal(h);
    expect(h.state.phase).toBe("patchReveal");
    expect(g(h).sheets).toHaveLength(4);
    expect(g(h).sheets.every((s) => s.squares.every((q) => q !== null))).toBe(true);
    // 16 squares over 3 players takes more than 4 turns.
    expect(g(h).turn).toBeGreaterThan(3);
    expect(h.last("a", "patchTurn")!.totalTurns).toBe(g(h).turn + 1);
  });

  it("ends the game when only one player is left", () => {
    const h = game(["a", "b"]);
    writeAll(h, ["a", "b"]);
    h.send("b", { type: "leave" });
    expect(h.state.phase).toBe("results");
    expect(h.last("a", "patchResults")).toBeDefined();
  });

  it("gives a refreshed phone its square and edges again", () => {
    const h = game();
    writeAll(h);
    drawAll(h);
    const token = h.tokens.get("a")!;
    h.close("a");
    h.send("a2", { type: "join", role: "player", token });
    expect(h.last("a2", "patchTurn")!.job).toEqual(h.last("a", "patchTurn")!.job);
    expect(h.messages("a2", "patchEdge")).toHaveLength(h.last("a2", "patchTurn")!.job!.edges.length);
  });
});

describe("the reveal", () => {
  function toReveal(names: string[] = THREE, settings: { patchGames?: number } = {}): Harness {
    const h = game(names, settings);
    writeAll(h, names);
    drawToReveal(h, names);
    return h;
  }
  const author = (h: Harness): string => [...h.ids].find(([, v]) => v === g(h).sheets[g(h).reveal!.order[g(h).reveal!.index]!]!.author)![0];

  it("shows a sheet square by square, then opens the rating to everyone but its writer", () => {
    const h = toReveal();
    const sheet = h.last("a", "patchSheet")!;
    expect(sheet).toMatchObject({ index: 0, total: 3, cols: 2, rows: 2, startAt: h.now + PATCH.revealLeadMs, stepMs: PATCH.squareMs });
    expect([...sheet.order].sort()).toEqual([0, 1, 2, 3]);
    expect(h.messages("a", "patchSquare").filter((m) => m.index === 0).map((m) => m.square)).toEqual([0, 1, 2, 3]);
    h.runToAlarm();
    expect(h.now).toBe(sheet.startAt + 3 * PATCH.squareMs + PATCH.lapseMs + PATCH.revealHoldMs);
    expect(h.state.phase).toBe("patchVote");
    const writer = author(h);
    const v = h.last("a", "patchVoting")!;
    expect(v.voters).toHaveLength(2);
    expect(v.voters).not.toContain(id(h, writer));
    h.send(writer, { type: "patchVote", sheet: 0, stars: 5 });
    expect(h.last(writer, "error")).toMatchObject({ code: "notAllowed" });
  });

  it("scores the average for everyone who drew, and a bonus for the prompt's writer", () => {
    const h = toReveal();
    h.runToAlarm();
    const writer = author(h);
    const [x, y] = THREE.filter((n) => n !== writer) as [string, string];
    h.send(x, { type: "patchVote", sheet: 0, stars: 5 });
    expect(h.last(x, "patchVoting")).toMatchObject({ voted: [id(h, x)], mine: 5 });
    expect(h.last(y, "patchVoting")).toMatchObject({ mine: null });
    h.send(y, { type: "patchVote", sheet: 0, stars: 2 });
    expect(h.state.phase).toBe("patchScore");
    const s = h.last("a", "patchScore")!;
    expect(s).toMatchObject({ index: 0, total: 3, author: id(h, writer), average: 3.5, stars: [0, 0, 1, 0, 0, 1], next: "sheet" });
    expect(s.artists.every((p) => p !== null)).toBe(true);
    expect(score(h, x)).toBe(35);
    expect(score(h, y)).toBe(35);
    expect(score(h, writer)).toBe(35 + 7);
  });

  it("closes the rating at the deadline with whatever is in, and scores nothing with no ratings", () => {
    const h = toReveal();
    h.runToAlarm();
    h.runToAlarm();
    expect(h.state.phase).toBe("patchScore");
    expect(h.last("a", "patchScore")).toMatchObject({ average: 0, stars: [0, 0, 0, 0, 0, 0] });
    expect(THREE.map((n) => score(h, n))).toEqual([0, 0, 0]);
  });

  it("goes through every sheet, then to the results", () => {
    const h = toReveal();
    for (let i = 0; i < 3; i++) {
      expect(h.last("b", "patchSheet")).toMatchObject({ index: i });
      h.runToAlarm();
      for (const n of THREE) if (g(h).reveal!.voters.includes(id(h, n))) h.send(n, { type: "patchVote", sheet: i, stars: 4 });
      expect(h.last("a", "patchScore")).toMatchObject({ index: i, next: i < 2 ? "sheet" : "results" });
      h.send("b", { type: "patchNext" });
      expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
      h.send("a", { type: "patchNext" });
    }
    expect(h.state.phase).toBe("results");
    // Four squares over three players: someone draws twice on each sheet, and everyone draws on every sheet.
    expect(h.last("a", "patchResults")!.scores.map((s) => s.points)).toEqual([128, 128, 128]);
    h.send("a", { type: "playAgain" });
    expect(h.state.phase).toBe("lobby");
    expect(h.state.patch).toBeNull();
  });

  it("plays the games asked for, keeping the scores and letting a late joiner in", () => {
    const h = toReveal(THREE, { patchGames: 2 });
    h.join("d");
    expect(h.last("d", "patchSheet")).toMatchObject({ index: 0 });
    expect(h.messages("d", "patchSquare")).toHaveLength(4);
    for (let i = 0; i < 3; i++) {
      h.runToAlarm();
      for (const n of THREE) if (g(h).reveal!.voters.includes(id(h, n))) h.send(n, { type: "patchVote", sheet: i, stars: 3 });
      h.send("a", { type: "patchNext" });
    }
    expect(h.state.phase).toBe("patchPrompts");
    expect(g(h)).toMatchObject({ game: 1, sheets: [], reveal: null });
    expect(g(h).players).toContain(id(h, "d"));
    expect(score(h, "a")).toBeGreaterThan(0);
    expect(score(h, "d")).toBe(0);
    expect(h.last("d", "phase")).toMatchObject({ phase: "patchPrompts", round: 1, totalRounds: 2 });
  });

  it("catches a big screen up mid-rating", () => {
    const h = toReveal();
    h.runToAlarm();
    h.send("tv", { type: "join", role: "display" });
    expect(h.last("tv", "patchSheet")).toMatchObject({ index: 0 });
    expect(h.messages("tv", "patchSquare")).toHaveLength(4);
    expect(h.last("tv", "patchVoting")).toMatchObject({ mine: null });
  });
});

describe("bots", () => {
  it("play a whole game on their own", () => {
    const h = new Harness(11);
    h.join("a");
    for (let i = 0; i < 3; i++) h.send("a", { type: "addBot" });
    h.send("a", { type: "updateSettings", settings: { patchGrid: "2x2" } });
    h.send("a", { type: "voteGame", game: "patch" });
    h.send("a", { type: "startGame" });
    for (let i = 0; i < 400 && h.state.phase !== "results"; i++) {
      if (h.state.phase === "patchScore") h.send("a", { type: "patchNext" });
      else h.runToAlarm();
    }
    expect(h.state.phase).toBe("results");
    const scores = h.last("a", "patchResults")!.scores;
    expect(scores).toHaveLength(4);
    expect(scores.some((s) => s.points > 0)).toBe(true);
  });
});
