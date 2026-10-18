import { DIAL, DEFAULT_SETTINGS, dialPoints } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { CLASSIC, SILLY } from "../lib/dial/scales.js";
import { Harness } from "../testing/harness.js";

const FOUR = ["a", "b", "c", "d"];

/** A room that has voted for On the Dial and started it: round one, the reader giving a clue. */
function game(settings: Record<string, unknown> = {}, names: string[] = FOUR, seed = 5): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { dialRounds: 4, ...settings } });
  for (const n of names) h.send(n, { type: "voteGame", game: "dial" });
  h.start(names[0]!);
  return h;
}

const g = (h: Harness) => h.state.dial!;
const nameOf = (h: Harness, id: string): string => [...h.ids.entries()].find(([, v]) => v === id)![0];
const reader = (h: Harness): string => nameOf(h, g(h).reader);
const others = (h: Harness, names: string[] = FOUR): string[] => names.filter((n) => n !== reader(h));
const clue = (h: Harness, text = "Lukewarm tea", n = reader(h)): void => h.send(n, { type: "dialClue", round: g(h).round, text });
const turn = (h: Harness, n: string, dial: number): void => h.send(n, { type: "dialGuess", round: g(h).round, dial });
const scoreOf = (h: Harness, n: string): number => g(h).scores[h.ids.get(n)!] ?? 0;

describe("the scales", () => {
  it("are plenty, all different, each two different ends", () => {
    expect(CLASSIC.length).toBeGreaterThanOrEqual(80);
    expect(SILLY.length).toBeGreaterThanOrEqual(50);
    const all = [...CLASSIC, ...SILLY];
    expect(new Set(all.map(([l, r]) => `${l}|${r}`)).size).toBe(all.length);
    for (const [l, r] of all) {
      expect(l, r).not.toBe(r);
      expect(l.length + r.length, l).toBeLessThanOrEqual(70);
    }
  });

  it("score 4, 3 and 2 by how close the dial is, and nothing further off", () => {
    expect(dialPoints(0)).toBe(4);
    expect(dialPoints(DIAL.bands[0].within)).toBe(4);
    expect(dialPoints(DIAL.bands[0].within + 1)).toBe(3);
    expect(dialPoints(DIAL.bands[1].within)).toBe(3);
    expect(dialPoints(DIAL.bands[2].within)).toBe(2);
    expect(dialPoints(DIAL.bands[2].within + 1)).toBe(0);
  });
});

describe("a round", () => {
  it("shows only the reader where the target is, and opens the dials once the clue is in", () => {
    const h = game();
    expect(h.state.phase).toBe("dialClue");
    const r = reader(h);
    const [left, right] = g(h).scales[0]!;
    expect(h.last(r, "dialRound")).toMatchObject({ left, right, reader: g(h).reader, clue: null, target: g(h).target });
    for (const n of others(h)) expect(h.last(n, "dialRound")!.target).toBeNull();
    expect(g(h).target).toBeGreaterThanOrEqual(DIAL.edge);
    expect(g(h).target).toBeLessThanOrEqual(DIAL.max - DIAL.edge);
    expect(h.last(r, "phase")).toMatchObject({ deadline: h.now + DIAL.clueSeconds * 1000 });
    turn(h, others(h)[0]!, 50);
    expect(h.last(others(h)[0]!, "error")).toMatchObject({ code: "wrongPhase" });
    clue(h, "Tea", others(h)[0]!);
    expect(h.last(others(h)[0]!, "error")).toMatchObject({ code: "notAllowed" });
    clue(h, "   ");
    expect(h.last(r, "error")).toMatchObject({ code: "badMessage" });
    clue(h, "  Lukewarm   tea ");
    expect(h.state.phase).toBe("dialGuess");
    expect(h.last(others(h)[1]!, "dialRound")).toMatchObject({ clue: "Lukewarm tea", target: null, done: [], mine: null });
    expect(h.last(others(h)[1]!, "phase")).toMatchObject({ deadline: h.now + DEFAULT_SETTINGS.dialSeconds * 1000 });
    turn(h, r, 50);
    expect(h.last(r, "error")).toMatchObject({ code: "notAllowed" });
  });

  it("scores each dial by how close it is, and the reader the room's average", () => {
    const h = game();
    clue(h);
    const t = g(h).target;
    const [x, y, z] = others(h);
    turn(h, x!, t + 2);
    expect(h.last(x!, "dialRound")).toMatchObject({ mine: t + 2, done: [h.ids.get(x!)] });
    turn(h, x!, t);
    expect(h.last(x!, "error")).toMatchObject({ code: "notAllowed" });
    turn(h, y!, t > 50 ? t - 10 : t + 10);
    turn(h, z!, t > 50 ? 0 : DIAL.max);
    expect(h.state.phase).toBe("dialReveal");
    const res = h.last("a", "dialReveal")!;
    expect(res).toMatchObject({ target: t, clue: "Lukewarm tea", readerPoints: 2, last: false });
    expect(res.guesses.map((x) => x.points)).toEqual([4, 2, 0]);
    expect(scoreOf(h, x!)).toBe(4);
    expect(scoreOf(h, reader(h))).toBe(2);
  });

  it("scores nothing when the reader gives no clue in time, and closes the dials when time runs out", () => {
    const h = game();
    h.runToAlarm();
    expect(h.state.phase).toBe("dialReveal");
    expect(h.last("a", "dialReveal")).toMatchObject({ clue: null, guesses: [], readerPoints: 0 });
    h.send("a", { type: "dialNext" });
    clue(h);
    turn(h, others(h)[0]!, g(h).target);
    h.runToAlarm();
    expect(h.state.phase).toBe("dialReveal");
    expect(h.last("a", "dialReveal")!.guesses).toHaveLength(1);
    expect(h.last("a", "dialReveal")!.readerPoints).toBe(4);
  });
});

describe("rounds and the end", () => {
  it("gives everyone a turn to read, moves on when the host says so, and ends after the last round", () => {
    const h = game();
    const readers: string[] = [];
    for (let round = 0; round < 4; round++) {
      expect(g(h).round).toBe(round);
      readers.push(reader(h));
      clue(h);
      for (const n of others(h)) turn(h, n, 50);
      h.send("b", { type: "dialNext" });
      expect(h.state.phase).toBe("dialReveal");
      expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
      h.send("a", { type: "dialNext" });
    }
    expect(new Set(readers).size).toBe(4);
    expect(h.state.phase).toBe("results");
    expect(h.last("c", "dialResults")!.scores).toHaveLength(4);
    h.send("a", { type: "playAgain" });
    expect(h.state.dial).toBeNull();
  });

  it("deals from the chosen scales", () => {
    const h = game({ dialDeck: "silly", dialRounds: 6 });
    for (const sc of g(h).scales) expect(SILLY.some(([l, r]) => l === sc[0] && r === sc[1])).toBe(true);
    const c = game({ dialDeck: "classic" });
    for (const sc of g(c).scales) expect(CLASSIC.some(([l, r]) => l === sc[0] && r === sc[1])).toBe(true);
  });

  it("gives a refreshed phone its place back, lets a late joiner watch, and deals them in next round", () => {
    const h = game();
    const r = reader(h);
    h.send(`${r}2`, { type: "join", role: "player", token: h.tokens.get(r)! });
    expect(h.last(`${r}2`, "dialRound")!.target).toBe(g(h).target);
    h.join("e");
    expect(h.last("e", "dialRound")!.target).toBeNull();
    clue(h, "Tea", `${r}2`);
    turn(h, "e", 50);
    expect(h.last("e", "error")).toMatchObject({ code: "notAllowed" });
    h.runToAlarm();
    h.send(r === "a" ? "a2" : "a", { type: "dialNext" });
    expect([...g(h).players, g(h).reader]).toContain(h.ids.get("e"));
  });

  it("ends the round when the reader leaves, and carries on without a guesser who leaves", () => {
    const h = game();
    clue(h);
    const [x, y, z] = others(h);
    turn(h, x!, 50);
    turn(h, y!, 50);
    h.send(z!, { type: "leave" });
    expect(h.state.phase).toBe("dialReveal");
    h.send(h.state.hostId === h.ids.get("a") ? "a" : FOUR.find((n) => h.ids.get(n) === h.state.hostId)!, { type: "dialNext" });
    expect(h.state.phase).toBe("dialClue");
    h.send(reader(h), { type: "leave" });
    expect(h.state.phase).toBe("dialReveal");
    expect(h.last(x!, "dialReveal")).toMatchObject({ clue: null });
  });

  it("needs two players", () => {
    const h = new Harness();
    h.join("a");
    h.send("a", { type: "voteGame", game: "dial" });
    h.start("a");
    expect(h.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });
  });
});

describe("testing bots in On the Dial", () => {
  it("give clues and turn dials, so one person can play a game through", () => {
    const h = new Harness(3);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { dialRounds: 4 } });
    h.send("me", { type: "voteGame", game: "dial" });
    h.start("me");
    let botClues = 0;
    for (let n = 0; n < 4; n++) {
      for (let i = 0; i < 30 && h.state.phase !== "dialReveal"; i++) {
        if (h.state.phase === "dialClue" && g(h).reader === h.ids.get("me")) clue(h, "Somewhere about here", "me");
        else if (h.state.phase === "dialGuess" && g(h).players.includes(h.ids.get("me")!) && !(h.ids.get("me")! in g(h).dials)) turn(h, "me", g(h).target);
        else h.runToAlarm();
      }
      expect(h.state.phase).toBe("dialReveal");
      const res = h.last("me", "dialReveal")!;
      expect(res.clue).not.toBeNull();
      if (g(h).reader !== h.ids.get("me")) botClues++;
      expect(res.guesses).toHaveLength(3);
      h.send("me", { type: "dialNext" });
    }
    expect(botClues).toBe(3);
    expect(h.state.phase).toBe("results");
  });
});
