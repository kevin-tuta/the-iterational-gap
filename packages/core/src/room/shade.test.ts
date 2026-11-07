import { DEFAULT_SETTINGS, SHADE, shadeColor, shadeDistance, shadeName, shadePoints, type ShadeSquare } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { Harness } from "../testing/harness.js";

const FOUR = ["a", "b", "c", "d"];

/** A room that has voted for Shade Hunt and started it: round one, the cue giver's first clue. */
function game(settings: Record<string, unknown> = {}, names: string[] = FOUR, seed = 7): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { shadeRounds: 4, ...settings } });
  for (const n of names) h.send(n, { type: "voteGame", game: "shade" });
  h.start(names[0]!);
  return h;
}

const g = (h: Harness) => h.state.shade!;
const nameOf = (h: Harness, id: string): string => [...h.ids.entries()].find(([, v]) => v === id)![0];
const cue = (h: Harness): string => nameOf(h, g(h).cue);
const others = (h: Harness, names: string[] = FOUR): string[] => names.filter((n) => n !== cue(h));
const clue = (h: Harness, text: string, n = cue(h)): void => h.send(n, { type: "shadeClue", round: g(h).round, text });
const pick = (h: Harness, n: string, square: ShadeSquare): void => h.send(n, { type: "shadePick", round: g(h).round, stage: g(h).stage, square });
/** The square `d` squares from the target, kept on the grid. */
const away = (h: Harness, d: number): ShadeSquare => {
  const t = g(h).target;
  return { col: t.col + d < SHADE.cols ? t.col + d : t.col - d, row: t.row };
};
const scoreOf = (h: Harness, n: string): number => g(h).scores[h.ids.get(n)!] ?? 0;

describe("the grid", () => {
  it("has a colour for every square, all different, and names squares as the board game does", () => {
    const all = new Set<string>();
    for (let col = 0; col < SHADE.cols; col++) for (let row = 0; row < SHADE.rows; row++) all.add(shadeColor(col, row));
    expect(all.size).toBe(SHADE.cols * SHADE.rows);
    expect(shadeName({ col: 0, row: 0 })).toBe("A1");
    expect(shadeName({ col: 23, row: 11 })).toBe("L24");
  });

  it("scores a pick 3 on the target, 2 next to it, 1 a square further, counting diagonals", () => {
    expect(shadeDistance({ col: 5, row: 5 }, { col: 6, row: 6 })).toBe(1);
    expect(shadeDistance({ col: 5, row: 5 }, { col: 7, row: 4 })).toBe(2);
    expect([0, 1, 2, 3].map(shadePoints)).toEqual([3, 2, 1, 0]);
  });
});

describe("a round", () => {
  it("shows only the cue giver the target, and takes a one-word first clue that isn't a colour's name", () => {
    const h = game();
    expect(h.state.phase).toBe("shadeClue");
    const c = cue(h);
    expect(h.last(c, "shadeRound")).toMatchObject({ cue: g(h).cue, stage: 1, stages: 2, clues: [], target: g(h).target });
    for (const n of others(h)) expect(h.last(n, "shadeRound")!.target).toBeNull();
    expect(h.last(c, "phase")).toMatchObject({ deadline: h.now + SHADE.clueSeconds * 1000 });
    clue(h, "Avocado", others(h)[0]!);
    expect(h.last(others(h)[0]!, "error")).toMatchObject({ code: "notAllowed" });
    clue(h, "Ripe avocado");
    expect(h.last(c, "error")).toMatchObject({ code: "badMessage", message: "The first clue is one word" });
    clue(h, "Green!");
    expect(h.last(c, "error")).toMatchObject({ code: "badMessage" });
    expect(h.last(c, "error")!.message).toContain("green");
    clue(h, "  ");
    expect(h.last(c, "error")).toMatchObject({ code: "badMessage" });
    clue(h, "Avocado");
    expect(h.state.phase).toBe("shadePick");
    expect(h.last(others(h)[1]!, "shadeRound")).toMatchObject({ clues: ["Avocado"], target: null, done: [], mine: [] });
    expect(h.last(others(h)[1]!, "phase")).toMatchObject({ deadline: h.now + DEFAULT_SETTINGS.shadeSeconds * 1000 });
  });

  it("takes a pick each for each clue, a second clue of up to two words, and scores every pick", () => {
    const h = game();
    clue(h, "Avocado");
    const [x, y, z] = others(h);
    pick(h, x!, away(h, 0));
    expect(h.last(x!, "shadeRound")).toMatchObject({ mine: [away(h, 0)], done: [h.ids.get(x!)] });
    expect(h.last(x!, "shadeRound")!.earlier).toEqual([]); // picks for the clue being picked stay hidden
    pick(h, x!, away(h, 1));
    expect(h.last(x!, "error")).toMatchObject({ code: "notAllowed" });
    pick(h, cue(h), away(h, 0));
    expect(h.last(cue(h), "error")).toMatchObject({ code: "notAllowed" });
    pick(h, y!, away(h, 2));
    pick(h, z!, away(h, 5));
    expect(h.state.phase).toBe("shadeClue");
    expect(g(h).stage).toBe(2);
    // On the second clue everyone (the cue giver and the big screen included) sees the first clue's picks.
    expect(h.last(cue(h), "shadeRound")!.earlier).toEqual([
      { player: h.ids.get(x!), square: away(h, 0) },
      { player: h.ids.get(y!), square: away(h, 2) },
      { player: h.ids.get(z!), square: away(h, 5) },
    ]);
    clue(h, "Very ripe avocado");
    expect(h.last(cue(h), "error")).toMatchObject({ code: "badMessage" });
    clue(h, "Ripe avocado");
    expect(h.state.phase).toBe("shadePick");
    pick(h, x!, away(h, 0));
    pick(h, y!, away(h, 1));
    pick(h, z!, away(h, 4));
    expect(h.state.phase).toBe("shadeReveal");
    const res = h.last("a", "shadeReveal")!;
    expect(res).toMatchObject({ target: g(h).target, clues: ["Avocado", "Ripe avocado"], last: false });
    expect(res.picks).toHaveLength(6);
    expect(scoreOf(h, x!)).toBe(6);
    expect(scoreOf(h, y!)).toBe(1 + 2);
    expect(scoreOf(h, z!)).toBe(0);
    // Three picks on the target or next to it.
    expect(res.cuePoints).toBe(3 * SHADE.cuePoint);
    expect(scoreOf(h, cue(h))).toBe(3);
  });

  it("has one clue a round with the second clue off", () => {
    const h = game({ shadeSecond: false });
    expect(h.last("a", "shadeRound")).toMatchObject({ stages: 1 });
    clue(h, "Avocado");
    for (const n of others(h)) pick(h, n, away(h, 0));
    expect(h.state.phase).toBe("shadeReveal");
    expect(h.last("a", "shadeReveal")!.picks).toHaveLength(3);
  });

  it("scores nothing without a first clue, and the first picks alone without a second", () => {
    const h = game();
    h.runToAlarm();
    expect(h.state.phase).toBe("shadeReveal");
    expect(h.last("a", "shadeReveal")).toMatchObject({ clues: [], picks: [], cuePoints: 0 });
    h.send("a", { type: "shadeNext" });
    clue(h, "Avocado");
    pick(h, others(h)[0]!, away(h, 0));
    h.runToAlarm();
    expect(h.state.phase).toBe("shadeClue");
    h.runToAlarm();
    expect(h.state.phase).toBe("shadeReveal");
    expect(h.last("a", "shadeReveal")).toMatchObject({ clues: ["Avocado"], cuePoints: 1 });
    expect(h.last("a", "shadeReveal")!.picks).toHaveLength(1);
  });
});

describe("rounds and the end", () => {
  it("gives everyone a turn to give clues, moves on when the host says so, and ends after the last round", () => {
    const h = game({ shadeSecond: false });
    const cues: string[] = [];
    for (let round = 0; round < 4; round++) {
      cues.push(cue(h));
      clue(h, "Avocado");
      for (const n of others(h)) pick(h, n, away(h, 1));
      h.send("b", { type: "shadeNext" });
      expect(h.state.phase).toBe("shadeReveal");
      h.send("a", { type: "shadeNext" });
    }
    expect(new Set(cues).size).toBe(4);
    expect(h.state.phase).toBe("results");
    expect(h.last("c", "shadeResults")!.scores).toHaveLength(4);
    h.send("a", { type: "playAgain" });
    expect(h.state.shade).toBeNull();
  });

  it("gives a refreshed phone its place back and lets a late joiner watch", () => {
    const h = game();
    const c = cue(h);
    h.send(`${c}2`, { type: "join", role: "player", token: h.tokens.get(c)! });
    expect(h.last(`${c}2`, "shadeRound")!.target).toEqual(g(h).target);
    h.join("e");
    expect(h.last("e", "shadeRound")!.target).toBeNull();
    clue(h, "Avocado", `${c}2`);
    pick(h, "e", away(h, 0));
    expect(h.last("e", "error")).toMatchObject({ code: "notAllowed" });
  });

  it("ends the round when the cue giver leaves, and carries on without a picker who leaves", () => {
    const h = game();
    clue(h, "Avocado");
    const [x, y, z] = others(h);
    pick(h, x!, away(h, 0));
    pick(h, y!, away(h, 0));
    h.send(z!, { type: "leave" });
    expect(h.state.phase).toBe("shadeClue");
    expect(g(h).stage).toBe(2);
    h.send(cue(h), { type: "leave" });
    expect(h.state.phase).toBe("shadeReveal");
    expect(h.last(x!, "shadeReveal")!.picks).toHaveLength(2);
  });
});

describe("testing bots in Shade Hunt", () => {
  it("give clues and pick squares, so one person can play a game through", () => {
    const h = new Harness(3);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { shadeRounds: 4 } });
    h.send("me", { type: "voteGame", game: "shade" });
    h.start("me");
    const me = h.ids.get("me")!;
    for (let n = 0; n < 4; n++) {
      for (let i = 0; i < 40 && h.state.phase !== "shadeReveal"; i++) {
        const s = g(h);
        if (h.state.phase === "shadeClue" && s.cue === me) clue(h, s.stage === 1 ? "Somewhere" : "Over there", "me");
        else if (h.state.phase === "shadePick" && s.players.includes(me) && !s.picks.some((p) => p.player === me && p.stage === s.stage)) pick(h, "me", s.target);
        else h.runToAlarm();
      }
      expect(h.state.phase).toBe("shadeReveal");
      const res = h.last("me", "shadeReveal")!;
      expect(res.clues).toHaveLength(2);
      expect(res.picks).toHaveLength(6);
      h.send("me", { type: "shadeNext" });
    }
    expect(h.state.phase).toBe("results");
    // A bot reading its own clue lands close, so the bots' cue givers score.
    const bots = h.state.players.filter((p) => p.bot).map((p) => g(h).scores[p.id] ?? 0);
    expect(bots.some((n) => n > 0)).toBe(true);
  });
});
