import { BLUFF } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { presentDefinition } from "../features/bluff/bluff.js";
import { BLUFF_WORDS } from "../lib/bluff/words.js";
import { Harness } from "../testing/harness.js";

const FOUR = ["a", "b", "c", "d"];

/** A room that has voted for Fake Definitions and started it: round one, everyone writing. */
function game(names: string[] = FOUR, rounds = 2, seed = 6): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { bluffRounds: rounds } });
  for (const n of names) h.send(n, { type: "voteGame", game: "bluff" });
  h.send(names[0]!, { type: "startGame" });
  return h;
}

const round = (h: Harness) => h.state.bluff!.current!;
const write = (h: Harness, n: string, text: string): void => h.send(n, { type: "bluffDefinition", text });
/** Fakes that have nothing in common, so none is taken for another. */
const FAKES: Record<string, string> = { a: "A small boat for catching eels", b: "The handle of a butter churn", c: "A tax once paid on windows", d: "To whistle through a blade of grass", e: "Dried moss used as bedding" };
const writeAll = (h: Harness, names: string[] = FOUR): void => names.forEach((n) => write(h, n, FAKES[n]!));
const opts = (h: Harness, n: string) => h.last(n, "bluffOptions")!;
const realId = (h: Harness): number => round(h).options!.find((o) => o.real)!.id;
const idOf = (h: Harness, author: string): number => round(h).options!.find((o) => o.authors.includes(h.ids.get(author)!))!.id;
const pick = (h: Harness, n: string, option: number): void => h.send(n, { type: "bluffVote", option });

describe("the word list", () => {
  it("has plenty of words, all different, each with a definition that doesn't give the word away", () => {
    expect(BLUFF_WORDS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(BLUFF_WORDS.map((w) => w.word)).size).toBe(BLUFF_WORDS.length);
    for (const w of BLUFF_WORDS) {
      expect(w.word, w.word).toMatch(/^[a-z]+$/);
      expect(w.definition.length, w.word).toBeGreaterThan(3);
      expect(w.definition.length, w.word).toBeLessThanOrEqual(BLUFF.definitionMax);
      expect(w.definition.toLowerCase(), w.word).not.toContain(w.word);
    }
  });
});

describe("writing definitions", () => {
  it("needs three players and takes no more than twelve", () => {
    const h = new Harness();
    for (const n of ["a", "b"]) h.join(n);
    for (const n of ["a", "b"]) h.send(n, { type: "voteGame", game: "bluff" });
    h.send("a", { type: "startGame" });
    expect(h.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });
    const big = new Harness();
    const names = Array.from({ length: 13 }, (_, i) => `p${i}`);
    for (const n of names) big.join(n);
    for (const n of names) big.send(n, { type: "voteGame", game: "bluff" });
    big.send("p0", { type: "startGame" });
    expect(big.last("p0", "error")).toMatchObject({ code: "notAllowed" });
  });

  it("shows everyone the word but not its definition, and keeps what a player wrote to that player", () => {
    const h = game();
    expect(h.state.phase).toBe("bluffWrite");
    const r = round(h);
    expect(BLUFF_WORDS.some((w) => w.word === r.word && w.definition === r.definition)).toBe(true);
    expect(h.last("a", "bluffRound")).toMatchObject({ round: 0, totalRounds: 2, word: r.word, done: [], mine: null });
    expect(h.last("a", "phase")).toMatchObject({ deadline: h.now + BLUFF.writeSeconds * 1000, round: 0, totalRounds: 2 });
    write(h, "a", "  A kind   of hat ");
    expect(h.last("a", "bluffRound")).toMatchObject({ done: [h.ids.get("a")], mine: "A kind of hat" });
    expect(h.last("b", "bluffRound")).toMatchObject({ done: [h.ids.get("a")], mine: null });
    write(h, "a", "A kind of boat");
    expect(round(h).written[h.ids.get("a")!]).toBe("A kind of boat");
    write(h, "a", "   ");
    expect(h.last("a", "error")).toMatchObject({ code: "badMessage" });
    expect(JSON.stringify([...h.inbox.values()])).not.toContain(r.definition);
  });

  it("moves on to picking when everyone has written, or when time runs out", () => {
    const h = game();
    writeAll(h);
    expect(h.state.phase).toBe("bluffVote");
    expect(opts(h, "a").options).toHaveLength(5);

    const slow = game();
    write(slow, "a", "A kind of hat");
    slow.runToAlarm();
    expect(slow.state.phase).toBe("bluffVote");
    // The real one and a's fake: b, c and d wrote nothing but still pick.
    expect(opts(slow, "b").options).toHaveLength(2);
    expect(opts(slow, "b").players).toHaveLength(4);
  });
});

describe("picking the real one", () => {
  it("shuffles the real definition in, tells each player which is theirs, and won't let them pick it", () => {
    const h = game();
    writeAll(h);
    const mine = opts(h, "a");
    expect(mine.options.map((o) => o.text)).toContain(presentDefinition(round(h).definition));
    // Nothing in the punctuation tells the real one from the fakes.
    for (const o of mine.options) expect(o.text).toMatch(/^[A-Z].*[^.\s]$/);
    expect(presentDefinition("  a belch.  ")).toBe("A belch");
    expect(mine.own).toBe(idOf(h, "a"));
    expect(opts(h, "b").own).toBe(idOf(h, "b"));
    expect(mine).toMatchObject({ vote: null, voted: [], knew: false });
    pick(h, "a", idOf(h, "a"));
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    pick(h, "a", 99);
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    pick(h, "a", idOf(h, "b"));
    pick(h, "a", realId(h));
    expect(opts(h, "a")).toMatchObject({ vote: realId(h), voted: [h.ids.get("a")] });
    expect(opts(h, "b")).toMatchObject({ vote: null, voted: [h.ids.get("a")] });
    // Nothing says which is real, or who wrote what, until the reveal.
    expect(Object.keys(opts(h, "b").options[0]!).sort()).toEqual(["id", "text"]);
  });

  it("scores two for the real one and one to a fake's author for each player it fools", () => {
    const h = game();
    writeAll(h);
    pick(h, "a", realId(h));
    pick(h, "b", idOf(h, "a"));
    pick(h, "c", idOf(h, "a"));
    pick(h, "d", idOf(h, "c"));
    expect(h.state.phase).toBe("bluffReveal");
    const res = h.last("a", "bluffReveal")!;
    const points = Object.fromEntries(res.points.map((p) => [p.player, p.points]));
    expect(points).toEqual({ [h.ids.get("a")!]: BLUFF.points.real + 2 * BLUFF.points.fooled, [h.ids.get("c")!]: BLUFF.points.fooled });
    expect(res.scores[0]).toEqual({ player: h.ids.get("a"), points: 4 });
    expect(res.scores).toHaveLength(4);
    const real = res.options.find((o) => o.real)!;
    expect(real).toMatchObject({ text: presentDefinition(round(h).definition), authors: [], voters: [h.ids.get("a")] });
    expect(res.options.find((o) => o.id === idOf(h, "a"))).toMatchObject({ real: false, authors: [h.ids.get("a")], voters: [h.ids.get("b"), h.ids.get("c")] });
    expect(res).toMatchObject({ round: 0, last: false, knew: [] });
  });

  it("closes when time runs out, counting the picks that are in", () => {
    const h = game();
    writeAll(h);
    pick(h, "b", realId(h));
    h.runToAlarm();
    expect(h.state.phase).toBe("bluffReveal");
    expect(h.last("a", "bluffReveal")!.points).toEqual([{ player: h.ids.get("b"), points: 2 }]);
  });

  it("counts the same fake from two players once, and pays them both", () => {
    const h = game();
    write(h, "a", "A small boat for catching eels");
    write(h, "b", "a small boat for catching eels!");
    write(h, "c", "The handle of a churn");
    write(h, "d", "A tax on windows");
    expect(opts(h, "a").options).toHaveLength(4);
    expect(idOf(h, "a")).toBe(idOf(h, "b"));
    pick(h, "c", idOf(h, "a"));
    pick(h, "d", realId(h));
    pick(h, "a", realId(h));
    pick(h, "b", idOf(h, "c"));
    const points = Object.fromEntries(h.last("a", "bluffReveal")!.points.map((p) => [p.player, p.points]));
    expect(points[h.ids.get("a")!]).toBe(BLUFF.points.real + BLUFF.points.fooled);
    expect(points[h.ids.get("b")!]).toBe(BLUFF.points.fooled);
  });

  it("pays a player who writes the real definition, and sits them out of the picking", () => {
    const h = game();
    write(h, "a", round(h).definition.toLowerCase());
    for (const n of ["b", "c", "d"]) write(h, n, FAKES[n]!);
    expect(round(h).knew).toEqual([h.ids.get("a")]);
    expect(opts(h, "a")).toMatchObject({ knew: true, own: null });
    expect(opts(h, "a").options).toHaveLength(4);
    expect(opts(h, "a").players).not.toContain(h.ids.get("a"));
    pick(h, "a", realId(h));
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    for (const n of ["b", "c", "d"]) pick(h, n, realId(h));
    const res = h.last("b", "bluffReveal")!;
    expect(res.knew).toEqual([h.ids.get("a")]);
    expect(res.points.find((p) => p.player === h.ids.get("a"))!.points).toBe(BLUFF.points.knew);
  });
});

describe("rounds and the end", () => {
  it("moves on when the host says so, with a new word, and ends after the last round", () => {
    const h = game();
    const first = round(h).word;
    writeAll(h);
    for (const n of FOUR) pick(h, n, realId(h));
    h.send("b", { type: "bluffNext" });
    expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
    h.send("a", { type: "bluffNext" });
    expect(h.state.phase).toBe("bluffWrite");
    expect(round(h).word).not.toBe(first);
    expect(h.last("a", "bluffRound")).toMatchObject({ round: 1, done: [], mine: null });
    writeAll(h);
    for (const n of FOUR) pick(h, n, realId(h));
    expect(h.last("a", "bluffReveal")).toMatchObject({ round: 1, last: true });
    h.send("a", { type: "bluffNext" });
    expect(h.state.phase).toBe("results");
    expect(h.last("c", "bluffResults")!.scores.map((s) => s.points)).toEqual([4, 4, 4, 4]);
    h.send("a", { type: "playAgain" });
    expect(h.state.bluff).toBeNull();
  });

  it("gives a refreshed phone its place back, lets a late joiner watch, and deals them in next round", () => {
    const h = game();
    write(h, "a", "A kind of hat");
    h.send("a2", { type: "join", role: "player", token: h.tokens.get("a")! });
    expect(h.last("a2", "bluffRound")).toMatchObject({ mine: "A kind of hat" });
    h.join("e");
    expect(h.last("e", "bluffRound")!.players).not.toContain(h.ids.get("e"));
    write(h, "e", "Sneaking in");
    expect(h.last("e", "error")).toMatchObject({ code: "notAllowed" });
    h.runToAlarm();
    h.runToAlarm();
    expect(h.state.phase).toBe("bluffReveal");
    expect(h.last("e", "bluffReveal")).toBeDefined();
    h.send("a2", { type: "bluffNext" });
    expect(round(h).players).toContain(h.ids.get("e"));
  });

  it("carries on when a player leaves, without waiting for them", () => {
    const h = game();
    for (const n of ["a", "b", "c"]) write(h, n, FAKES[n]!);
    h.send("d", { type: "leave" });
    expect(h.state.phase).toBe("bluffVote");
    for (const n of ["a", "b"]) pick(h, n, realId(h));
    h.send("c", { type: "leave" });
    expect(h.state.phase).toBe("bluffReveal");
  });
});

describe("testing bots in Fake Definitions", () => {
  it("write and pick, so one person can play a game through", () => {
    const h = new Harness(3);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { bluffRounds: 2 } });
    h.send("me", { type: "voteGame", game: "bluff" });
    h.send("me", { type: "startGame" });
    for (let n = 0; n < 2; n++) {
      write(h, "me", "My own invention");
      for (let i = 0; i < 20 && h.state.phase === "bluffWrite"; i++) h.runToAlarm();
      expect(h.state.phase).toBe("bluffVote");
      pick(h, "me", realId(h));
      for (let i = 0; i < 20 && h.state.phase === "bluffVote"; i++) h.runToAlarm();
      expect(h.state.phase).toBe("bluffReveal");
      h.send("me", { type: "bluffNext" });
    }
    expect(h.state.phase).toBe("results");
    expect(h.last("me", "bluffResults")!.scores.find((s) => s.player === h.ids.get("me"))!.points).toBeGreaterThanOrEqual(4);
  });
});
