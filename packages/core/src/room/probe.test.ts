import { PROBE, probeCards, probeRackProblem, probeSlotValue } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { SPARE_WORDS } from "../features/probe/probe.js";
import { isWord } from "../lib/words/dictionary.js";
import { Harness } from "../testing/harness.js";
import { BOT_WORDS } from "./probe-bot.js";

/** A room that has voted for Letter Probe and started it: everyone is choosing a word. */
function lobbyToWords(names: string[], seed = 4): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  for (const n of names) h.send(n, { type: "voteGame", game: "probe" });
  h.send(names[0]!, { type: "startGame" });
  return h;
}

/** A game with these words set (no dots unless given as [word, before, after]), at the first turn. */
function game(words: Record<string, string | [string, number, number]>, seed = 4): Harness {
  const names = Object.keys(words);
  const h = lobbyToWords(names, seed);
  for (const n of names) {
    const w = words[n]!;
    const [word, before, after] = typeof w === "string" ? [w, 0, 0] : w;
    h.send(n, { type: "probeWord", word, before, after });
  }
  return h;
}

const g = (h: Harness) => h.state.probe!;
const connOf = (h: Harness, id: string | null): string => [...h.ids].find(([, v]) => v === id)![0];
const turn = (h: Harness): string => connOf(h, g(h).turn);
const score = (h: Harness, n: string): number => g(h).scores[h.ids.get(n)!]!;
const ask = (h: Harness, from: string, target: string, letter: string): void => h.send(from, { type: "probeAsk", target: h.ids.get(target)!, letter });
const guess = (h: Harness, from: string, target: string, word: string): void => h.send(from, { type: "probeGuess", target: h.ids.get(target)!, word });
const state = (h: Harness, n: string) => h.last(n, "probeState")!;
/** Hands the turn to `name` by having everyone before them miss on a letter nobody holds. */
function turnTo(h: Harness, name: string, others: string[]): void {
  for (let i = 0; i < 10 && turn(h) !== name; i++) ask(h, turn(h), others.find((o) => o !== turn(h))!, "Q");
  expect(turn(h)).toBe(name);
}

describe("the numbers Letter Probe runs on", () => {
  it("values a rack's twelve slots 5-10-15-15-10-5 twice over", () => {
    expect(PROBE.values).toHaveLength(PROBE.slots);
    expect([0, 1, 2, 3, 4, 5, 6, 11].map(probeSlotValue)).toEqual([5, 10, 15, 15, 10, 5, 5, 5]);
    expect(probeSlotValue(12)).toBe(0);
  });

  it("lays a word out with its dots, and says why a rack won't do", () => {
    expect(probeCards("cats", 1, 2)).toEqual([".", "C", "A", "T", "S", ".", "."]);
    expect(probeRackProblem("cats", 0, 0)).toBeNull();
    expect(probeRackProblem("cat", 0, 0)).toBe("length");
    expect(probeRackProblem("abcdefghijklm", 0, 0)).toBe("length");
    expect(probeRackProblem("don't", 0, 0)).toBe("letters");
    expect(probeRackProblem("cats", 3, 3)).toBe("dots");
    expect(probeRackProblem("lighthouse", 2, 1)).toBe("slots");
    expect(probeRackProblem("lighthouse", 2, 0)).toBeNull();
  });

  it("gives bots, and players who run out of time, words that are in the word list and fit a rack", () => {
    for (const w of [...BOT_WORDS, ...SPARE_WORDS]) {
      expect(isWord(w), w).toBe(true);
      expect(probeRackProblem(w, 0, 0), w).toBeNull();
    }
  });
});

describe("starting, and choosing words", () => {
  it("needs two players and takes no more than eight", () => {
    const one = new Harness();
    one.join("a");
    one.send("a", { type: "voteGame", game: "probe" });
    one.send("a", { type: "startGame" });
    expect(one.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });

    const nine = new Harness();
    const names = "abcdefghi".split("");
    for (const n of names) nine.join(n);
    for (const n of names) nine.send(n, { type: "voteGame", game: "probe" });
    nine.send("a", { type: "startGame" });
    expect(nine.last("a", "error")).toMatchObject({ code: "notAllowed" });
    expect(nine.state.phase).toBe("lobby");
    nine.send("i", { type: "leave" });
    nine.send("a", { type: "startGame" });
    expect(nine.state.phase).toBe("probeWords");
  });

  it("turns away words that are too short, not words, or padded too far", () => {
    const h = lobbyToWords(["a", "b"]);
    for (const [word, before, after] of [["cat", 0, 0], ["zzzzq", 0, 0], ["cats", 3, 3], ["lighthouse", 2, 1], ["ca ts", 0, 0]] as const) {
      h.send("a", { type: "probeWord", word, before, after });
      expect(h.last("a", "error"), word).toMatchObject({ code: "notAllowed" });
    }
    expect(g(h).chosen).toEqual({});
  });

  it("keeps a word to its owner, lets it be changed, and starts when everyone has one", () => {
    const h = lobbyToWords(["a", "b"]);
    h.send("a", { type: "probeWord", word: "cats", before: 1, after: 0 });
    expect(h.last("a", "probeSetup")).toMatchObject({ ready: [h.ids.get("a")], mine: { word: "CATS", before: 1, after: 0 } });
    expect(h.last("b", "probeSetup")).toMatchObject({ ready: [h.ids.get("a")], mine: null });
    h.send("a", { type: "probeWord", word: "lantern", before: 0, after: 2 });
    expect(h.state.phase).toBe("probeWords");
    h.send("b", { type: "probeWord", word: "puzzle", before: 0, after: 0 });
    expect(h.state.phase).toBe("probe");
    expect(h.last("a", "probeRack")!.cards.join("")).toBe("LANTERN..");
    expect(h.last("b", "probeRack")!.cards.join("")).toBe("PUZZLE");
    expect(h.messages("b", "probeRack")).toHaveLength(1);
    const s = state(h, "b");
    expect(s.racks.map((r) => r.cards)).toEqual([Array(9).fill(null), Array(6).fill(null)]);
    expect(s).toMatchObject({ pending: null, final: null, last: null, deadline: h.now + PROBE.turnSeconds * 1000 });
    expect(JSON.stringify(h.inbox.get("b"))).not.toContain("LANTERN");
  });

  it("gives a word to anyone who runs out of time", () => {
    const h = lobbyToWords(["a", "b"]);
    h.send("a", { type: "probeWord", word: "cats", before: 0, after: 0 });
    h.runToAlarm();
    expect(h.state.phase).toBe("probe");
    expect(SPARE_WORDS).toContain(g(h).racks[h.ids.get("b")!]!.word);
    expect(g(h).racks[h.ids.get("a")!]!.word).toBe("CATS");
  });
});

describe("asking for letters", () => {
  it("turns a card over for a hit, scores its slot, and lets the asker go on; a miss passes the turn", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    turnTo(h, "a", ["a", "b"]);
    ask(h, "b", "a", "L");
    expect(h.last("b", "error")).toMatchObject({ code: "notAllowed" });
    ask(h, "a", "a", "L");
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    ask(h, "a", "b", "Z");
    // PUZZLE has two Zs, so b chooses; see below. Ask for a single letter instead after it resolves.
    h.send("b", { type: "probeExpose", slot: 2 });
    expect(score(h, "a")).toBe(15);
    expect(state(h, "a").racks[1]!.cards).toEqual([null, null, "Z", null, null, null]);
    expect(state(h, "a").last).toMatchObject({ kind: "hit", by: h.ids.get("a"), target: h.ids.get("b"), text: "Z", points: 15 });
    expect(turn(h)).toBe("a");
    ask(h, "a", "b", "P");
    expect(score(h, "a")).toBe(20);
    ask(h, "a", "b", "X");
    expect(state(h, "a").last).toMatchObject({ kind: "miss", text: "X", points: 0 });
    expect(score(h, "a")).toBe(20);
    expect(turn(h)).toBe("b");
  });

  it("lets the holder of several choose which to turn over, and nobody else", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    turnTo(h, "b", ["a", "b"]);
    ask(h, "b", "a", "N");
    expect(state(h, "b")).toMatchObject({ pending: { asker: h.ids.get("b"), target: h.ids.get("a"), letter: "N" }, deadline: h.now + PROBE.chooseSeconds * 1000 });
    ask(h, "b", "a", "L");
    expect(h.last("b", "error")).toMatchObject({ code: "notAllowed" });
    h.send("b", { type: "probeExpose", slot: 2 });
    expect(h.last("b", "error")).toMatchObject({ code: "notAllowed" });
    h.send("a", { type: "probeExpose", slot: 0 });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    // Slots 2 and 6 hold the Ns: 15 and 5.
    h.send("a", { type: "probeExpose", slot: 6 });
    expect(score(h, "b")).toBe(5);
    expect(state(h, "b").pending).toBeNull();
    expect(turn(h)).toBe("b");
    // The one N left needs no choosing.
    ask(h, "b", "a", "N");
    expect(score(h, "b")).toBe(20);
  });

  it("turns over the cheapest when the holder doesn't choose in time, or isn't there", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    turnTo(h, "b", ["a", "b"]);
    ask(h, "b", "a", "N");
    h.runToAlarm();
    expect(score(h, "b")).toBe(5);
    expect(g(h).racks[h.ids.get("a")!]!.up[6]).toBe(true);
    expect(turn(h)).toBe("b");

    const away = game({ a: "LANTERN", b: "PUZZLE" });
    turnTo(away, "b", ["a", "b"]);
    away.close("a");
    ask(away, "b", "a", "N");
    expect(g(away).pending).toBeNull();
    expect(score(away, "b")).toBe(5);
  });

  it("charges for a dot that isn't there, and pays for one that is", () => {
    const h = game({ a: ["CATS", 1, 0], b: "PUZZLE" });
    turnTo(h, "b", ["a", "b"]);
    ask(h, "b", "a", ".");
    expect(score(h, "b")).toBe(5);
    expect(turn(h)).toBe("b");
    ask(h, "b", "a", ".");
    expect(score(h, "b")).toBe(5 - PROBE.points.dotWrong);
    expect(state(h, "a").last).toMatchObject({ kind: "dotMiss", points: -50 });
    expect(turn(h)).toBe("a");
  });

  it("pays a bonus for a word's last card", () => {
    const h = game({ a: "CATS", b: "PUZZLE", c: "LANTERN" });
    turnTo(h, "b", ["a", "b", "c"]);
    for (const l of "CAT") ask(h, "b", "a", l);
    expect(score(h, "b")).toBe(5 + 10 + 15);
    ask(h, "b", "a", "S");
    expect(score(h, "b")).toBe(30 + 15 + PROBE.points.lastCard);
    expect(state(h, "a").racks[0]!.cards.join("")).toBe("CATS");
    // a's word is out, but a still plays; b can't ask a any more.
    ask(h, "b", "a", "E");
    expect(h.last("b", "error")).toMatchObject({ code: "notAllowed" });
    ask(h, "b", "c", "Q");
    expect(turn(h)).toBe("c");
  });

  it("passes the turn when time runs out", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    const first = turn(h);
    h.runToAlarm();
    expect(turn(h)).not.toBe(first);
    expect(state(h, "a").last).toMatchObject({ kind: "timeout", by: h.ids.get(first) });
    expect(state(h, "a").deadline).toBe(h.now + PROBE.turnSeconds * 1000);
  });
});

describe("letters already asked", () => {
  it("are kept to memory unless the host turns the setting on", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    ask(h, turn(h), turn(h) === "a" ? "b" : "a", "Q");
    expect(state(h, "a").ruledOut).toBeNull();
  });

  it("lists, per player, the letters they said no to: not the ones found, which may be there again", () => {
    const h = new Harness(4);
    for (const n of ["a", "b"]) h.join(n);
    h.send("a", { type: "updateSettings", settings: { probeHideAsked: true } });
    for (const n of ["a", "b"]) h.send(n, { type: "voteGame", game: "probe" });
    h.send("a", { type: "startGame" });
    h.send("a", { type: "probeWord", word: "lantern", before: 0, after: 0 });
    h.send("b", { type: "probeWord", word: "puzzle", before: 0, after: 0 });
    expect(state(h, "a").ruledOut).toEqual([{ player: h.ids.get("a"), letters: [] }, { player: h.ids.get("b"), letters: [] }]);
    turnTo(h, "a", ["a", "b"]);
    ask(h, "a", "b", "P");
    ask(h, "a", "b", "P");
    // The first P was found; the second question for one got a no.
    expect(state(h, "b").ruledOut![1]).toEqual({ player: h.ids.get("b"), letters: ["P"] });
    ask(h, "b", "a", ".");
    ask(h, "a", "b", "P");
    expect(state(h, "a").ruledOut).toEqual([{ player: h.ids.get("a"), letters: ["."] }, { player: h.ids.get("b"), letters: ["P"] }]);
  });
});

describe("guessing a whole word", () => {
  it("pays 100 and every card still face down, at any time, and turns the rack over", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE", c: "CASTLE" });
    turnTo(h, "a", ["a", "b", "c"]);
    ask(h, "a", "b", "P");
    // c isn't on turn, but may guess.
    guess(h, "c", "b", "puzzle");
    expect(score(h, "c")).toBe(PROBE.points.wordRight + 10 + 15 + 15 + 10 + 5);
    expect(state(h, "a").racks[1]!.cards.join("")).toBe("PUZZLE");
    expect(state(h, "a").last).toMatchObject({ kind: "guessRight", by: h.ids.get("c"), text: "PUZZLE" });
    expect(turn(h)).toBe("a");
  });

  it("costs 50 when wrong, and tells the room what was guessed", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    guess(h, "a", "b", "muzzle");
    expect(score(h, "a")).toBe(-PROBE.points.wordWrong);
    expect(state(h, "b").last).toMatchObject({ kind: "guessWrong", text: "MUZZLE", points: -50 });
    expect(g(h).racks[h.ids.get("b")!]!.up.some(Boolean)).toBe(false);
    guess(h, "a", "a", "lantern");
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
  });

  it("isn't allowed once fewer than five cards are face down", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    turnTo(h, "a", ["a", "b"]);
    ask(h, "a", "b", "P");
    ask(h, "a", "b", "U");
    expect(g(h).racks[h.ids.get("b")!]!.up.filter((u) => !u)).toHaveLength(4);
    guess(h, "a", "b", "puzzle");
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    expect(score(h, "a")).toBe(15);
  });
});

describe("the end of the game", () => {
  it("gives the others two turns each at the last word, then pays its owner for what stayed hidden", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE", c: "CASTLE" });
    guess(h, "a", "b", "puzzle");
    guess(h, "a", "c", "castle");
    const s = state(h, "b");
    expect(s.final).toEqual({ survivor: h.ids.get("a"), left: [{ player: h.ids.get("b"), turns: 2 }, { player: h.ids.get("c"), turns: 2 }] });
    expect(s.last).toMatchObject({ kind: "final", by: h.ids.get("a") });
    expect(turn(h)).not.toBe("a");
    const before = score(h, "a");
    // Whoever was mid-turn finishes that turn free; then two turns each. a never gets a turn: there is nobody to ask.
    let misses = 0;
    while (h.state.phase === "probe") {
      expect(turn(h)).not.toBe("a");
      ask(h, turn(h), "a", "Q");
      misses++;
    }
    expect(misses).toBe(5);
    const end = h.last("b", "probeResults")!;
    // All seven cards stayed hidden: their values, 50 for outlasting everyone, 100 more for five or more hidden.
    const cards = [0, 1, 2, 3, 4, 5, 6].reduce((sum, i) => sum + probeSlotValue(i), 0);
    expect(end.survivor).toEqual({ player: h.ids.get("a"), points: cards + PROBE.points.survivor + PROBE.points.survivorHidden });
    expect(score(h, "a")).toBe(before + cards + 150);
    expect(end.racks.map((r) => r.word)).toEqual(["LANTERN", "PUZZLE", "CASTLE"]);
    expect(end.scores[0]!.player).toBe(h.ids.get("a"));
  });

  it("ends at once when the last word is turned over too, with no bonus for anyone", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    guess(h, "a", "b", "puzzle");
    expect(state(h, "a").final).toMatchObject({ survivor: h.ids.get("a") });
    guess(h, "b", "a", "lantern");
    expect(h.state.phase).toBe("results");
    expect(h.last("a", "probeResults")!.survivor).toBeNull();
    h.send("a", { type: "playAgain" });
    expect(h.state.probe).toBeNull();
  });

  it("pays a smaller bonus when fewer than five cards stayed hidden", () => {
    const h = game({ a: "CATS", b: "PUZZLE" });
    guess(h, "a", "b", "puzzle");
    // b was on turn or gets one: two (or three) misses and it is over.
    while (h.state.phase === "probe") ask(h, "b", "a", "Q");
    expect(h.last("a", "probeResults")!.survivor).toEqual({ player: h.ids.get("a"), points: 5 + 10 + 15 + 15 + PROBE.points.survivor });
  });
});

describe("coming and going", () => {
  it("gives a refreshed phone its rack and the game back, and lets a late joiner watch", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE" });
    h.send("a2", { type: "join", role: "player", token: h.tokens.get("a")! });
    expect(h.last("a2", "probeRack")!.cards.join("")).toBe("LANTERN");
    expect(h.last("a2", "probeState")).toBeDefined();
    h.join("z");
    expect(h.messages("z", "probeRack")).toHaveLength(0);
    expect(h.last("z", "probeState")!.players).not.toContain(h.ids.get("z"));
    h.send("z", { type: "probeGuess", target: h.ids.get("a")!, word: "lantern" });
    expect(h.last("z", "error")).toMatchObject({ code: "notAllowed" });
    h.send("tv", { type: "join", role: "display" });
    expect(h.last("tv", "probeState")).toBeDefined();
    expect(h.messages("tv", "probeRack")).toHaveLength(0);
  });

  it("takes a leaver's word out of the game and moves the turn on", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE", c: "CASTLE" });
    const leaver = turn(h);
    h.send(leaver, { type: "leave" });
    const stay = ["a", "b", "c"].filter((n) => n !== leaver);
    expect(state(h, stay[0]!).players).toHaveLength(2);
    expect(state(h, stay[0]!).racks).toHaveLength(2);
    expect(stay).toContain(turn(h));
    expect(state(h, stay[0]!).last).toMatchObject({ kind: "left", by: h.ids.get(leaver) });
    h.send(stay[1]!, { type: "leave" });
    expect(h.state.phase).toBe("results");
  });

  it("carries on when the player being asked leaves before choosing a card", () => {
    const h = game({ a: "LANTERN", b: "PUZZLE", c: "CASTLE" });
    turnTo(h, "b", ["a", "b", "c"]);
    ask(h, "b", "a", "N");
    h.send("a", { type: "leave" });
    expect(g(h).pending).toBeNull();
    expect(turn(h)).toBe("b");
    expect(score(h, "b")).toBe(0);
  });
});

describe("testing bots in Letter Probe", () => {
  it("hide words and ask for letters, so a game plays through to the end", () => {
    const h = new Harness(9);
    h.join("me");
    for (let i = 0; i < 2; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "voteGame", game: "probe" });
    h.send("me", { type: "startGame" });
    h.send("me", { type: "probeWord", word: "lantern", before: 1, after: 1 });
    // The person never asks: their turns run out, and the bots turn every word over between them.
    for (let i = 0; i < 3000 && h.state.phase !== "results"; i++) h.runToAlarm();
    expect(h.state.phase).toBe("results");
    const end = h.last("me", "probeResults")!;
    expect(end.racks).toHaveLength(3);
    expect(end.scores.some((s) => s.points > 0)).toBe(true);
  });
});
