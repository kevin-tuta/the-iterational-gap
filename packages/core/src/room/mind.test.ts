import { MIND, mindLevels, mindLives, mindReward } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { Harness } from "../testing/harness.js";

const THREE = ["a", "b", "c"];

/** A room that has voted for In Sync and started it, with the opening pause over. */
function game(names: string[] = THREE, graceMs = 150, seed = 6): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { mindGraceMs: graceMs } });
  for (const n of names) h.send(n, { type: "voteGame", game: "mind" });
  h.send(names[0]!, { type: "startGame" });
  h.tick(MIND.dealPauseMs);
  return h;
}
const g = (h: Harness) => h.state.mind!;
const id = (h: Harness, n: string): string => h.ids.get(n)!;
const nameOf = (h: Harness, player: string): string => [...h.ids].find(([, v]) => v === player)![0];
/** Gives each player the cards named, lowest first, in place of what was dealt. */
function hands(h: Harness, cards: Record<string, number[]>): void {
  for (const [n, list] of Object.entries(cards)) g(h).hands[id(h, n)] = [...list];
}
const play = (h: Harness, n: string, at?: number): void => h.send(n, { type: "mindPlay", level: g(h).level, ...(at === undefined ? {} : { at }) });
const pile = (h: Harness): number[] => g(h).pile.map((x) => x.card);
/** Whoever holds the lowest card plays it, until the level is over. */
function playLevel(h: Harness): void {
  for (let i = 0; i < 120 && h.state.phase === "mind"; i++) {
    const [player] = Object.entries(g(h).hands).filter(([, c]) => c.length > 0).sort((x, y) => x[1][0]! - y[1][0]!)[0]!;
    play(h, nameOf(h, player));
  }
}

describe("the numbers", () => {
  it("shorten the game as the room grows", () => {
    expect([2, 3, 4, 5, 6, 7, 8].map(mindLevels)).toEqual([12, 10, 8, 6, 5, 4, 4]);
    expect([2, 3, 4, 5, 8].map(mindLives)).toEqual([2, 3, 4, 5, 5]);
    for (let p = MIND.minPlayers; p <= MIND.maxPlayers; p++) expect(p * mindLevels(p)).toBeLessThanOrEqual(MIND.cards);
    expect([1, 2, 3, 5, 6, 8, 9, 10].map(mindReward)).toEqual([null, "star", "life", "star", "life", "star", "life", null]);
  });
});

describe("a level", () => {
  it("needs two players", () => {
    const h = new Harness();
    h.join("a");
    h.send("a", { type: "voteGame", game: "mind" });
    h.send("a", { type: "startGame" });
    expect(h.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });
  });

  it("deals a card each at level one, tells nobody what the others hold, and waits a moment before play", () => {
    const h = new Harness(6);
    for (const n of THREE) h.join(n);
    for (const n of THREE) h.send(n, { type: "voteGame", game: "mind" });
    h.send("a", { type: "startGame" });
    expect(h.state.phase).toBe("mind");
    const all = THREE.flatMap((n) => h.last(n, "mindHand")!.cards);
    expect(all).toHaveLength(3);
    expect(new Set(all).size).toBe(3);
    for (const c of all) expect(c >= 1 && c <= MIND.cards).toBe(true);
    const st = h.last("a", "mindState")!;
    expect(st).toMatchObject({ level: 1, levels: 10, lives: 3, stars: 1, pile: [], played: 0, starVotes: [], pausedUntil: h.now + MIND.dealPauseMs });
    expect(st.players).toEqual(THREE.map((n) => ({ player: id(h, n), cards: 1 })));
    expect(st.last).toMatchObject({ kind: "deal" });
    // Nothing about another player's hand reaches a phone.
    expect(h.messages("a", "mindHand")).toHaveLength(1);
    // A tap during the pause does nothing.
    play(h, "a");
    expect(g(h).pile).toEqual([]);
    expect(g(h).pending).toEqual([]);
  });

  it("puts the lowest card out there down at once", () => {
    const h = game();
    hands(h, { a: [10], b: [20], c: [30] });
    play(h, "a");
    expect(pile(h)).toEqual([10]);
    expect(h.last("a", "mindHand")!.cards).toEqual([]);
    expect(h.last("b", "mindState")).toMatchObject({ pile: [{ card: 10, player: id(h, "a") }], played: 1, last: { kind: "play", by: id(h, "a"), card: 10 } });
    expect(h.state.closeAt).toBeNull();
  });

  it("calls a mistake when a card goes down with a lower one still held, once every earlier tap could have arrived", () => {
    const h = game();
    hands(h, { a: [10, 60], b: [20, 25], c: [30] });
    play(h, "c");
    // Not yet: b or a may have tapped a moment before and be on a slower connection.
    expect(pile(h)).toEqual([]);
    expect(h.state.closeAt).toBe(h.now + 150 + MIND.backMs);
    h.tick(150 + MIND.backMs);
    expect(pile(h)).toEqual([30]);
    expect(g(h)).toMatchObject({ lives: 2, mistakes: 1, pausedUntil: h.now + MIND.pauseMs });
    expect(g(h).hands).toEqual({ [id(h, "a")]: [60], [id(h, "b")]: [], [id(h, "c")]: [] });
    expect(h.last("a", "mindState")!.last).toMatchObject({
      kind: "mistake",
      by: id(h, "c"),
      card: 30,
      caught: [
        { player: id(h, "a"), cards: [10] },
        { player: id(h, "b"), cards: [20, 25] },
      ],
    });
    expect(h.last("b", "mindHand")!.cards).toEqual([]);
    // Play is stopped for a moment.
    play(h, "a");
    expect(pile(h)).toEqual([30]);
    h.tick(MIND.pauseMs);
    play(h, "a");
    expect(h.state.phase).toBe("mindLevel");
  });

  it("forgives two cards slapped down almost together, whichever arrives first", () => {
    const h = game();
    hands(h, { a: [45], b: [46], c: [90] });
    // b's 46 arrives first; a's 45 was tapped 100 ms later (inside the grace) and arrives after it.
    play(h, "b", h.now);
    expect(pile(h)).toEqual([]);
    h.tick(120);
    play(h, "a", h.now - 20);
    expect(pile(h)).toEqual([45, 46]);
    expect(g(h)).toMatchObject({ lives: 3, mistakes: 0 });
  });

  it("orders plays by when they were tapped, not when they arrived", () => {
    const h = game();
    hands(h, { a: [45], b: [46], c: [90] });
    // a tapped first but is on a slow connection: the tap is 180 ms old when it lands, after b's.
    const tapped = h.now;
    h.tick(60);
    play(h, "b", h.now);
    h.tick(120);
    play(h, "a", tapped);
    expect(pile(h)).toEqual([45, 46]);
    expect(g(h).lives).toBe(3);
  });

  it("still calls it when the lower card was tapped clearly later", () => {
    const h = game();
    hands(h, { a: [45], b: [46], c: [90] });
    play(h, "b", h.now);
    h.tick(250);
    play(h, "a", h.now);
    expect(pile(h)).toEqual([46]);
    expect(g(h).lives).toBe(2);
    expect(g(h).last).toMatchObject({ kind: "mistake", by: id(h, "b"), caught: [{ player: id(h, "a"), cards: [45] }] });
  });

  it("with no grace, a lower card tapped any later is a mistake, and a claimed time is only trusted so far back", () => {
    const h = game(THREE, 0);
    hands(h, { a: [45], b: [46], c: [90] });
    play(h, "b", h.now);
    h.tick(50);
    play(h, "a", h.now);
    expect(g(h).lives).toBe(2);
    h.tick(MIND.pauseMs);
    hands(h, { a: [70], b: [71], c: [90] });
    play(h, "b", h.now);
    h.tick(MIND.backMs - 10);
    // a claims to have tapped a full second ago.
    play(h, "a", h.now - 1000);
    expect(pile(h).slice(-2)).toEqual([70, 71]);
    expect(g(h).lives).toBe(2);
  });

  it("ends the level when every hand is empty, with its reward, and the host deals the next", () => {
    const h = game();
    playLevel(h);
    expect(h.state.phase).toBe("mindLevel");
    expect(h.last("a", "mindLevel")).toMatchObject({ level: 1, levels: 10, lives: 3, stars: 1, reward: null });
    h.send("b", { type: "mindNext" });
    expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
    h.send("a", { type: "mindNext" });
    expect(g(h).level).toBe(2);
    expect(THREE.map((n) => h.last(n, "mindHand")!.cards.length)).toEqual([2, 2, 2]);
    expect(h.last("a", "phase")).toMatchObject({ phase: "mind", round: 1, totalRounds: 10 });
    h.tick(MIND.dealPauseMs);
    playLevel(h);
    expect(h.last("a", "mindLevel")).toMatchObject({ level: 2, stars: 2, reward: "star" });
    h.send("a", { type: "mindNext" });
    h.tick(MIND.dealPauseMs);
    playLevel(h);
    expect(h.last("a", "mindLevel")).toMatchObject({ level: 3, lives: 4, reward: "life" });
  });

  it("is won by finishing the last level", () => {
    const h = game(["a", "b", "c", "d", "e", "f", "g", "h"]);
    expect(g(h)).toMatchObject({ levels: 4, lives: 5 });
    for (let level = 1; level <= 4; level++) {
      playLevel(h);
      if (level < 4) {
        h.send("a", { type: "mindNext" });
        h.tick(MIND.dealPauseMs);
      }
    }
    expect(h.state.phase).toBe("results");
    expect(h.last("h", "mindResults")).toMatchObject({ won: true, level: 4, levels: 4, lives: 5, mistakes: 0 });
    h.send("a", { type: "playAgain" });
    expect(h.state.mind).toBeNull();
  });

  it("is lost when the last life goes", () => {
    const h = game(["a", "b"]);
    expect(g(h).lives).toBe(2);
    hands(h, { a: [10, 11], b: [50] });
    play(h, "b");
    h.tick(150 + MIND.backMs);
    expect(g(h).lives).toBe(1);
    expect(h.state.phase).toBe("mindLevel");
    h.send("a", { type: "mindNext" });
    h.tick(MIND.dealPauseMs);
    hands(h, { a: [10, 11], b: [50, 60] });
    play(h, "b");
    h.tick(150 + MIND.backMs);
    expect(h.state.phase).toBe("results");
    expect(h.last("a", "mindResults")).toMatchObject({ won: false, level: 2, lives: 0, mistakes: 2, last: { kind: "mistake", card: 50 } });
  });
});

describe("throwing stars", () => {
  it("are used when everyone holding cards agrees: each throws out their lowest", () => {
    const h = game();
    hands(h, { a: [10, 60], b: [20], c: [] });
    h.send("a", { type: "mindStar", on: true });
    expect(h.last("b", "mindState")).toMatchObject({ starVotes: [id(h, "a")], stars: 1 });
    h.send("a", { type: "mindStar", on: false });
    expect(g(h).starVotes).toEqual([]);
    h.send("a", { type: "mindStar", on: true });
    // c holds nothing, so c's say isn't needed.
    h.send("b", { type: "mindStar", on: true });
    expect(g(h)).toMatchObject({ stars: 0, starVotes: [] });
    expect(g(h).hands[id(h, "a")]).toEqual([60]);
    expect(g(h).last).toMatchObject({ kind: "star", caught: [{ player: id(h, "a"), cards: [10] }, { player: id(h, "b"), cards: [20] }] });
    expect(pile(h)).toEqual([]);
    h.send("a", { type: "mindStar", on: true });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
  });
});

describe("coming and going", () => {
  it("throws a leaver's cards out and carries on", () => {
    const h = game();
    hands(h, { a: [10], b: [20, 21], c: [30] });
    h.send("b", { type: "leave" });
    expect(g(h).players).toEqual([id(h, "a"), id(h, "c")]);
    expect(g(h).last).toMatchObject({ kind: "left", by: id(h, "b"), caught: [{ player: id(h, "b"), cards: [20, 21] }] });
    play(h, "a");
    play(h, "c");
    expect(pile(h)).toEqual([10, 30]);
    expect(h.state.phase).toBe("mindLevel");
  });

  it("ends the game when one player is left", () => {
    const h = game(["a", "b"]);
    h.send("b", { type: "leave" });
    expect(h.state.phase).toBe("results");
    expect(h.last("a", "mindResults")).toMatchObject({ won: false });
  });

  it("deals a late joiner in at the next level, and gives a refreshed phone its hand back", () => {
    const h = game();
    h.join("d");
    expect(h.last("d", "mindState")).toMatchObject({ level: 1 });
    expect(h.messages("d", "mindHand")).toHaveLength(0);
    const token = h.tokens.get("a")!;
    const cards = [...g(h).hands[id(h, "a")]!];
    h.close("a");
    h.send("a2", { type: "join", role: "player", token });
    expect(h.last("a2", "mindHand")!.cards).toEqual(cards);
    // From here on "a" is the new connection.
    h.ids.set("a2", id(h, "a"));
    h.ids.delete("a");
    playLevel(h);
    h.send("a2", { type: "mindNext" });
    expect(g(h).players).toContain(id(h, "d"));
    expect(h.last("d", "mindHand")!.cards).toHaveLength(2);
    h.send("tv", { type: "join", role: "display" });
    expect(h.last("tv", "mindState")).toMatchObject({ level: 2 });
    expect(h.messages("tv", "mindHand")).toHaveLength(0);
  });
});

describe("bots", () => {
  it("play a game through to a win or a loss", () => {
    const h = new Harness(9);
    h.join("a");
    for (let i = 0; i < 3; i++) h.send("a", { type: "addBot" });
    h.send("a", { type: "voteGame", game: "mind" });
    h.send("a", { type: "startGame" });
    for (let i = 0; i < 5000 && h.state.phase !== "results"; i++) {
      if (h.state.phase === "mindLevel") h.send("a", { type: "mindNext" });
      else if (h.room.nextAlarm() !== null) h.runToAlarm();
      // The person never plays: once only their cards are left, they do.
      else h.send("a", { type: "mindPlay", level: g(h).level });
    }
    expect(h.state.phase).toBe("results");
    const res = h.last("a", "mindResults")!;
    // The bots played cards of their own (the person's taps alone can't empty four hands), and nobody was stuck.
    expect(h.messages("a", "mindState").filter((m) => m.last?.kind === "play" && m.last.by !== h.ids.get("a")).length).toBeGreaterThan(0);
    expect(res.level).toBeGreaterThanOrEqual(1);
    expect(res.won ? res.level === res.levels : res.lives === 0).toBe(true);
  });
});
