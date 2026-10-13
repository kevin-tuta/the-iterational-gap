import { IMPOSTER, IMPOSTER_CATEGORIES, imposterCountdownSeconds, imposterFound, imposterWordsEach, type Settings } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { IMPOSTER_TOPICS } from "../lib/imposter/topics.js";
import { Harness } from "../testing/harness.js";

const FOUR = ["a", "b", "c", "d"];

/** A room that has voted for Imposter and started it: everyone is writing words. */
function lobbyToWords(names: string[], settings: Partial<Settings> = {}, seed = 3): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  if (Object.keys(settings).length > 0) h.send(names[0]!, { type: "updateSettings", settings });
  for (const n of names) h.send(n, { type: "voteGame", game: "imposter" });
  h.send(names[0]!, { type: "startGame" });
  return h;
}

/** Writes every word a player still owes: "<name>-1", "<name>-2", … in the first category offered. */
function write(h: Harness, conn: string): void {
  for (;;) {
    const w = h.last(conn, "imposterWriting")!;
    if (h.state.phase !== "imposterWords" || w.written >= w.need) return;
    h.send(conn, { type: "imposterWord", category: w.own ? "Things" : w.offers[0]!, text: `${conn}-${w.written + 1}` });
  }
}

/** A game with its words written, at the start of round 1. */
function game(names: string[] = FOUR, settings: Partial<Settings> = {}, seed = 3): Harness {
  const h = lobbyToWords(names, settings, seed);
  for (const n of names) write(h, n);
  return h;
}

const round = (h: Harness) => h.state.imposter!.history[h.state.imposter!.round]!;
/** The connection name of a player id, and the other way. */
const connOf = (h: Harness, id: string): string => [...h.ids].find(([, v]) => v === id)![0];
const imposterConn = (h: Harness): string => connOf(h, round(h).imposter);
const crew = (h: Harness, names: string[] = FOUR): string[] => names.filter((n) => n !== imposterConn(h));
const vote = (h: Harness, from: string, target: string): void => h.send(from, { type: "imposterVote", target: h.ids.get(target)! });
/** Everyone votes to end, and the short countdown runs out. */
function endRound(h: Harness, names: string[] = FOUR): void {
  for (const n of names) h.send(n, { type: "imposterEnd", end: true });
  h.runToAlarm();
}

describe("the numbers Imposter runs on", () => {
  it("asks for enough words between everyone to cover the rounds, and never fewer than two each", () => {
    expect(imposterWordsEach(5, 4)).toBe(2);
    expect(imposterWordsEach(15, 3)).toBe(5);
    expect(imposterWordsEach(1, 10)).toBe(IMPOSTER.minWordsEach);
  });

  it("counts down from a minute at half the room to five seconds at all of it", () => {
    expect(imposterCountdownSeconds(1, 4)).toBeNull();
    expect(imposterCountdownSeconds(2, 4)).toBe(60);
    expect(imposterCountdownSeconds(3, 4)).toBe(33);
    expect(imposterCountdownSeconds(4, 4)).toBe(5);
    expect(imposterCountdownSeconds(1, 3)).toBeNull();
    expect(imposterCountdownSeconds(2, 3)).toBe(60);
    expect(imposterCountdownSeconds(3, 3)).toBe(5);
    expect(imposterCountdownSeconds(0, 0)).toBeNull();
    for (let n = 3; n <= 30; n++) {
      let last = Infinity;
      for (let k = Math.ceil(n / 2); k <= n; k++) {
        const s = imposterCountdownSeconds(k, n)!;
        expect(s).toBeLessThanOrEqual(last);
        last = s;
      }
    }
  });

  it("finds the imposter only with more votes than anyone else", () => {
    expect(imposterFound("x", ["x", "x", "y"])).toBe(true);
    expect(imposterFound("x", ["x", "y"])).toBe(false);
    expect(imposterFound("x", ["y", "y", "x"])).toBe(false);
    expect(imposterFound("x", [])).toBe(false);
    expect(imposterFound("x", ["x"])).toBe(true);
  });

  it("has a long list of categories, all different", () => {
    expect(IMPOSTER_CATEGORIES.length).toBeGreaterThanOrEqual(150);
    expect(new Set(IMPOSTER_CATEGORIES).size).toBe(IMPOSTER_CATEGORIES.length);
    for (const c of IMPOSTER_CATEGORIES) expect(c.length).toBeLessThanOrEqual(IMPOSTER.categoryMax);
  });
});

describe("writing the words", () => {
  it("needs three players", () => {
    const h = new Harness();
    for (const n of ["a", "b"]) h.join(n);
    for (const n of ["a", "b"]) h.send(n, { type: "voteGame", game: "imposter" });
    h.send("a", { type: "startGame" });
    expect(h.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });
  });

  it("asks everyone for words, each from its own ten categories", () => {
    const h = lobbyToWords(FOUR);
    expect(h.state.phase).toBe("imposterWords");
    const first = h.last("a", "imposterWriting")!;
    expect(first).toMatchObject({ need: 2, written: 0, own: false, done: [], canBegin: false });
    expect(first.offers).toHaveLength(IMPOSTER.categoriesOffered);
    expect(new Set(first.offers).size).toBe(IMPOSTER.categoriesOffered);
    for (const c of first.offers) expect(IMPOSTER_CATEGORIES).toContain(c);
    h.send("a", { type: "imposterWord", category: first.offers[3]!, text: "  lighthouse " });
    const second = h.last("a", "imposterWriting")!;
    expect(second.written).toBe(1);
    expect(second.offers).not.toEqual(first.offers);
    expect(h.state.imposter!.pool).toEqual([{ category: first.offers[3], text: "lighthouse", authors: [h.ids.get("a")], used: false }]);
  });

  it("only offers categories the host has left on", () => {
    const keep = IMPOSTER_CATEGORIES.slice(0, 12);
    const h = lobbyToWords(FOUR, { imposterCategoriesOff: IMPOSTER_CATEGORIES.slice(12) });
    for (const n of FOUR) for (const c of h.last(n, "imposterWriting")!.offers) expect(keep).toContain(c);
  });

  it("turns away a category that wasn't offered, an empty word, and more words than asked for", () => {
    const h = lobbyToWords(FOUR);
    const offers = h.last("a", "imposterWriting")!.offers;
    const other = IMPOSTER_CATEGORIES.find((c) => !offers.includes(c))!;
    h.send("a", { type: "imposterWord", category: other, text: "cat" });
    expect(h.last("a", "error")).toMatchObject({ code: "badMessage" });
    h.send("a", { type: "imposterWord", category: offers[0]!, text: "   " });
    expect(h.state.imposter!.pool).toHaveLength(0);
    write(h, "a");
    h.send("a", { type: "imposterWord", category: offers[0]!, text: "extra" });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    expect(h.state.imposter!.pool).toHaveLength(2);
  });

  it("lets players write their own categories when the host says so", () => {
    const h = lobbyToWords(FOUR, { imposterCategories: "own" });
    expect(h.last("a", "imposterWriting")).toMatchObject({ own: true, offers: [] });
    h.send("a", { type: "imposterWord", category: "Things my dog ate", text: "a sock" });
    expect(h.state.imposter!.pool[0]).toMatchObject({ category: "Things my dog ate", text: "a sock" });
    h.send("a", { type: "imposterWord", category: " ", text: "a shoe" });
    expect(h.last("a", "error")).toMatchObject({ code: "badMessage" });
  });

  it("in family mode turns a rude word away rather than masking it", () => {
    const h = lobbyToWords(FOUR, { familyMode: true });
    h.send("a", { type: "imposterWord", category: h.last("a", "imposterWriting")!.offers[0]!, text: "shit" });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    expect(h.state.imposter!.pool).toHaveLength(0);
  });

  it("keeps one copy of a word two players wrote, with both as its authors", () => {
    const h = lobbyToWords(FOUR);
    for (const n of ["a", "b"]) h.send(n, { type: "imposterWord", category: h.last(n, "imposterWriting")!.offers[0]!, text: n === "a" ? "Banana" : "banana" });
    expect(h.state.imposter!.pool).toHaveLength(1);
    expect(h.state.imposter!.pool[0]!.authors).toEqual([h.ids.get("a"), h.ids.get("b")]);
  });

  it("starts the first round when everyone has finished, and says who has so far", () => {
    const h = lobbyToWords(FOUR);
    write(h, "a");
    expect(h.last("b", "imposterWriting")!.done).toEqual([h.ids.get("a")]);
    for (const n of ["b", "c"]) write(h, n);
    expect(h.state.phase).toBe("imposterWords");
    write(h, "d");
    expect(h.state.phase).toBe("imposterRound");
    expect(h.last("a", "phase")).toMatchObject({ phase: "imposterRound", game: "imposter", round: 0, totalRounds: 5 });
  });

  it("lets the host start early once there is a word for every round, and nobody else", () => {
    const h = lobbyToWords(FOUR, { imposterRounds: 3 });
    write(h, "a");
    h.send("a", { type: "imposterBegin" });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    write(h, "b");
    expect(h.last("a", "imposterWriting")!.canBegin).toBe(true);
    h.send("b", { type: "imposterBegin" });
    expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
    h.send("a", { type: "imposterBegin" });
    expect(h.state.phase).toBe("imposterRound");
  });

  it("plays fewer rounds when the pool comes up short", () => {
    const h = lobbyToWords(["a", "b", "c"], { imposterRounds: 6 });
    // Everyone writes the same two words: a pool of two.
    for (const n of ["a", "b", "c"]) for (const text of ["one", "two"]) h.send(n, { type: "imposterWord", category: h.last(n, "imposterWriting")!.offers[0]!, text });
    // Nobody is left who didn't write them, so no round can be dealt and the game ends.
    expect(h.state.phase).toBe("results");
    expect(h.last("a", "imposterResults")).toMatchObject({ rounds: [] });
  });

  it("carries on without a writer who leaves, keeping the words they wrote", () => {
    const h = lobbyToWords(FOUR);
    for (const n of ["a", "b", "c"]) write(h, n);
    h.send("d", { type: "imposterWord", category: h.last("d", "imposterWriting")!.offers[0]!, text: "left behind" });
    h.send("d", { type: "leave" });
    expect(h.state.phase).toBe("imposterRound");
    expect(h.state.imposter!.pool.map((w) => w.text)).toContain("left behind");
    expect(round(h).players).not.toContain(h.ids.get("d"));
  });
});

describe("the deal", () => {
  it("gives everyone the word but one player, and only their own card", () => {
    const h = game();
    const r = round(h);
    const cards = FOUR.map((n) => h.messages(n, "imposterCard"));
    for (const c of cards) expect(c).toHaveLength(1);
    expect(cards.filter((c) => c[0]!.word === null)).toHaveLength(1);
    expect(h.last(imposterConn(h), "imposterCard")!.word).toBeNull();
    for (const n of crew(h)) expect(h.last(n, "imposterCard")!.word).toBe(r.word);
    expect(h.last("a", "imposterRound")).toMatchObject({ round: 0, totalRounds: 5, category: r.category, voted: [], ending: [], deadline: null, vote: null, tally: null });
    expect(r.players).toContain(h.last("a", "imposterRound")!.starter);
  });

  it("never makes the word's author the imposter, and over many games makes everyone the imposter", () => {
    const seen = new Set<string>();
    let twiceRunning = false;
    for (let seed = 1; seed <= 40; seed++) {
      const h = game(FOUR, { imposterRounds: 8 }, seed);
      let before: string | null = null;
      while (h.state.phase === "imposterRound") {
        const r = round(h);
        const word = h.state.imposter!.pool.find((w) => w.text === r.word)!;
        expect(word.authors).not.toContain(r.imposter);
        seen.add(connOf(h, r.imposter));
        if (before === r.imposter) twiceRunning = true;
        before = r.imposter;
        for (const n of FOUR) vote(h, n, n === "a" ? "b" : "a");
        endRound(h);
        h.send("a", { type: "imposterNext" });
      }
      expect(h.state.phase).toBe("results");
      expect(h.last("a", "imposterResults")!.rounds).toHaveLength(8);
    }
    expect([...seen].sort()).toEqual(FOUR);
    // Drawn afresh every round, so the same player can be the imposter twice in a row.
    expect(twiceRunning).toBe(true);
  });

  it("never sends a card to a big screen or to another player", () => {
    const h = lobbyToWords(FOUR);
    h.send("tv", { type: "join", role: "display" });
    for (const n of FOUR) write(h, n);
    expect(h.messages("tv", "imposterCard")).toHaveLength(0);
    expect(JSON.stringify(h.inbox.get("tv"))).not.toContain(round(h).word);
    expect(JSON.stringify(h.inbox.get(imposterConn(h)))).not.toContain(round(h).word);
  });
});

describe("voting and ending the round", () => {
  it("takes a vote for anyone else in the round, lets it change, and says who has voted but not for whom", () => {
    const h = game();
    vote(h, "a", "a");
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    vote(h, "a", "b");
    vote(h, "a", "c");
    expect(round(h).votes).toEqual({ [h.ids.get("a")!]: h.ids.get("c") });
    expect(h.last("a", "imposterRound")).toMatchObject({ vote: h.ids.get("c"), voted: [h.ids.get("a")] });
    expect(h.last("b", "imposterRound")).toMatchObject({ vote: null, voted: [h.ids.get("a")], tally: null });
    h.send("a", { type: "imposterVote", target: null });
    expect(h.last("b", "imposterRound")!.voted).toEqual([]);
  });

  it("needs a vote before a vote to end, and taking the vote back takes that back too", () => {
    const h = game();
    h.send("a", { type: "imposterEnd", end: true });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    vote(h, "a", "b");
    h.send("a", { type: "imposterEnd", end: true });
    expect(h.last("b", "imposterRound")!.ending).toEqual([h.ids.get("a")]);
    h.send("a", { type: "imposterVote", target: null });
    expect(h.last("b", "imposterRound")!.ending).toEqual([]);
  });

  it("takes the whole vote back when a vote to end is taken back", () => {
    const h = game();
    vote(h, "a", "b");
    h.send("a", { type: "imposterEnd", end: true });
    h.send("a", { type: "imposterEnd", end: false });
    expect(round(h).votes).toEqual({});
    expect(h.last("a", "imposterRound")).toMatchObject({ vote: null, voted: [], ending: [] });
    // Changing the pick, though, keeps the vote to end.
    vote(h, "a", "b");
    h.send("a", { type: "imposterEnd", end: true });
    vote(h, "a", "c");
    expect(h.last("a", "imposterRound")).toMatchObject({ vote: h.ids.get("c"), ending: [h.ids.get("a")] });
  });

  it("starts a countdown at half the room, shortens it as more join in, and never lengthens it", () => {
    const h = game();
    for (const n of FOUR) vote(h, n, n === "a" ? "b" : "a");
    h.send("a", { type: "imposterEnd", end: true });
    expect(h.last("a", "imposterRound")!.deadline).toBeNull();
    h.send("b", { type: "imposterEnd", end: true });
    expect(h.last("a", "imposterRound")).toMatchObject({ deadline: h.now + 60_000, countdownSeconds: 60 });
    h.tick(10_000);
    h.send("c", { type: "imposterEnd", end: true });
    // 33 seconds from now is sooner than the 50 left.
    expect(h.last("a", "imposterRound")!.deadline).toBe(h.now + 33_000);
    h.tick(30_000);
    // Back to two, then three again: 33 more seconds would be later than the 3 left, so the clock stays.
    h.send("c", { type: "imposterEnd", end: false });
    vote(h, "c", "a");
    h.send("c", { type: "imposterEnd", end: true });
    expect(h.last("a", "imposterRound")!.deadline).toBe(h.now + 3000);
    expect(h.state.phase).toBe("imposterRound");
    h.tick(3000);
    expect(h.state.phase).toBe("imposterResult");
  });

  it("drops to five seconds when everyone wants to end, but not up to five", () => {
    const h = game();
    for (const n of FOUR) vote(h, n, n === "a" ? "b" : "a");
    for (const n of ["a", "b", "c"]) h.send(n, { type: "imposterEnd", end: true });
    h.send("d", { type: "imposterEnd", end: true });
    expect(h.last("a", "imposterRound")!.deadline).toBe(h.now + 5000);
    h.tick(4999);
    expect(h.state.phase).toBe("imposterRound");
    h.tick(1);
    expect(h.state.phase).toBe("imposterResult");

    const late = game();
    for (const n of FOUR) vote(late, n, n === "a" ? "b" : "a");
    for (const n of ["a", "b"]) late.send(n, { type: "imposterEnd", end: true });
    late.tick(58_000);
    for (const n of ["c", "d"]) late.send(n, { type: "imposterEnd", end: true });
    expect(late.last("a", "imposterRound")!.deadline).toBe(late.now + 2000);
  });

  it("stops the countdown when fewer than half still want to end, and starts it afresh later", () => {
    const h = game();
    for (const n of FOUR) vote(h, n, n === "a" ? "b" : "a");
    for (const n of ["a", "b"]) h.send(n, { type: "imposterEnd", end: true });
    h.tick(40_000);
    h.send("b", { type: "imposterEnd", end: false });
    expect(h.last("a", "imposterRound")).toMatchObject({ deadline: null, countdownSeconds: null });
    expect(h.room.nextAlarm()).toBeNull();
    h.tick(120_000);
    expect(h.state.phase).toBe("imposterRound");
    h.send("c", { type: "imposterEnd", end: true });
    expect(h.last("a", "imposterRound")!.deadline).toBe(h.now + 60_000);
  });

  it("counts the share of players who are here: someone dropping can start the countdown", () => {
    const h = game();
    for (const n of FOUR) vote(h, n, n === "a" ? "b" : "a");
    h.send("a", { type: "imposterEnd", end: true });
    expect(h.last("a", "imposterRound")!.deadline).toBeNull();
    h.close("d");
    h.close("c");
    // One of the two still here wants to end: that is half.
    expect(h.last("a", "imposterRound")!.deadline).toBe(h.now + 60_000);
  });

  it("shows the vote as it stands to big screens only, and only when the host turns it on", () => {
    const off = game();
    off.send("tv", { type: "join", role: "display" });
    vote(off, "a", "b");
    expect(off.last("tv", "imposterRound")!.tally).toBeNull();

    const on = lobbyToWords(FOUR, { imposterShowVotes: true });
    on.send("tv", { type: "join", role: "display" });
    for (const n of FOUR) write(on, n);
    vote(on, "a", "b");
    vote(on, "c", "b");
    expect(on.last("tv", "imposterRound")!.tally).toEqual(FOUR.map((n) => ({ player: on.ids.get(n), votes: n === "b" ? 2 : 0 })));
    for (const n of FOUR) expect(on.last(n, "imposterRound")!.tally).toBeNull();
  });
});

describe("the result and the scores", () => {
  it("names a found imposter at once: two points to each who voted for them, none to the imposter", () => {
    const h = game();
    const imp = imposterConn(h);
    const [x, y, z] = crew(h) as [string, string, string];
    vote(h, x, imp);
    vote(h, y, imp);
    vote(h, z, y);
    vote(h, imp, x);
    endRound(h);
    const res = h.last("a", "imposterResult")!;
    expect(res).toMatchObject({ found: true, left: false, imposter: h.ids.get(imp), round: 0, last: false });
    expect(res.votes).toHaveLength(4);
    expect(res.points).toEqual(expect.arrayContaining([{ player: h.ids.get(x), points: 2 }, { player: h.ids.get(y), points: 2 }]));
    expect(res.points).toHaveLength(2);
    expect(res.scores.slice(0, 2).map((s) => s.points)).toEqual([2, 2]);
    expect(res.scores).toHaveLength(4);
  });

  it("does not find an imposter who only ties for the most votes", () => {
    const h = game();
    const imp = imposterConn(h);
    const [x, y, z] = crew(h) as [string, string, string];
    vote(h, x, imp);
    vote(h, y, imp);
    vote(h, z, x);
    vote(h, imp, x);
    h.send(y, { type: "imposterVote", target: null });
    vote(h, y, x);
    vote(h, z, imp);
    // imp 2 (x, z), x 2 (y, imp).
    endRound(h);
    expect(h.last("a", "imposterResult")).toMatchObject({ found: false, imposter: null, points: null });
  });

  it("keeps an escaped imposter secret: no name, no points, and totals that give nothing away", () => {
    const h = game();
    const imp = imposterConn(h);
    const [x, y, z] = crew(h) as [string, string, string];
    vote(h, x, imp);
    vote(h, y, z);
    vote(h, z, y);
    vote(h, imp, y);
    endRound(h);
    for (const n of FOUR) {
      const res = h.last(n, "imposterResult")!;
      expect(res).toMatchObject({ found: false, imposter: null, points: null });
      expect(res.scores.every((s) => s.points === 0)).toBe(true);
    }
    // The room knows: one for the right vote, three for getting away.
    expect(round(h).points).toEqual({ [h.ids.get(x)!]: 1, [h.ids.get(imp)!]: 3 });
  });

  it("gives every phone a reveal button, and only the imposter's does anything", () => {
    const h = game();
    const imp = imposterConn(h);
    const [x, y, z] = crew(h) as [string, string, string];
    vote(h, x, imp);
    vote(h, y, z);
    vote(h, z, y);
    endRound(h);
    h.clear();
    for (const n of [x, y, z]) h.send(n, { type: "imposterReveal" });
    // Not a word back, to anyone: not even an error to the player who pressed it.
    expect([...h.inbox.values()].flat()).toEqual([]);
    h.send(imp, { type: "imposterReveal" });
    const res = h.last(x, "imposterResult")!;
    expect(res).toMatchObject({ found: false, imposter: h.ids.get(imp) });
    expect(res.points).toEqual(expect.arrayContaining([{ player: h.ids.get(x), points: 1 }, { player: h.ids.get(imp), points: 3 }]));
    expect(res.scores[0]).toEqual({ player: h.ids.get(imp), points: 3 });
    h.clear();
    h.send(imp, { type: "imposterReveal" });
    expect([...h.inbox.values()].flat()).toEqual([]);
  });

  it("moves on when the host says so, and lays every round open at the end", () => {
    const h = game(FOUR, { imposterRounds: 2 });
    const first = { imp: imposterConn(h), word: round(h).word };
    const voter = crew(h)[0]!;
    for (const n of crew(h)) vote(h, n, first.imp);
    vote(h, first.imp, voter);
    endRound(h);
    h.send("b", { type: "imposterNext" });
    expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
    h.send("a", { type: "imposterNext" });
    expect(h.state.phase).toBe("imposterRound");
    expect(h.last("a", "imposterRound")).toMatchObject({ round: 1, voted: [], ending: [] });
    expect(round(h).word).not.toBe(first.word);
    expect(h.messages(voter, "imposterCard")).toHaveLength(2);

    // One vote each: the imposter ties with everyone, so gets away.
    vote(h, "a", "b");
    vote(h, "b", "a");
    vote(h, "c", "d");
    vote(h, "d", "c");
    endRound(h);
    expect(h.last("a", "imposterResult")).toMatchObject({ round: 1, last: true, found: false, imposter: null });
    // The round still hidden is left out of the totals: only round one's points show (three right votes, two each).
    expect(h.last("a", "imposterResult")!.scores.reduce((sum, s) => sum + s.points, 0)).toBe(6);
    h.send("a", { type: "imposterNext" });
    expect(h.state.phase).toBe("results");
    const end = h.last("b", "imposterResults")!;
    expect(end.rounds).toHaveLength(2);
    expect(end.rounds[0]).toMatchObject({ word: first.word, imposter: h.ids.get(first.imp), found: true, revealed: false });
    expect(end.rounds[1]).toMatchObject({ found: false, revealed: false });
    // Round one: 6. Round two: one right vote (1) and an escape (3).
    expect(end.rounds[1]!.points).toEqual(expect.arrayContaining([{ player: end.rounds[1]!.imposter, points: 3 }]));
    expect(end.rounds[1]!.points).toHaveLength(2);
    expect(end.scores.reduce((sum, s) => sum + s.points, 0)).toBe(10);
    expect(end.scores.map((s) => s.points)).toEqual([...end.scores.map((s) => s.points)].sort((x, y) => y - x));

    h.send("a", { type: "playAgain" });
    expect(h.state.phase).toBe("lobby");
    expect(h.state.imposter).toBeNull();
  });
});

describe("coming and going", () => {
  it("gives a refreshed phone its card and its vote back", () => {
    const h = game();
    vote(h, "a", "b");
    h.send("a2", { type: "join", role: "player", token: h.tokens.get("a")! });
    expect(h.last("a2", "imposterCard")).toEqual(h.last("a", "imposterCard"));
    expect(h.last("a2", "imposterRound")).toMatchObject({ vote: h.ids.get("b") });
  });

  it("lets a late joiner watch the round, then deals them in from the next", () => {
    const h = game();
    h.join("e");
    expect(h.messages("e", "imposterCard")).toHaveLength(0);
    expect(h.last("e", "imposterRound")!.players).not.toContain(h.ids.get("e"));
    vote(h, "e", "a");
    expect(h.last("e", "error")).toMatchObject({ code: "notAllowed" });
    for (const n of FOUR) vote(h, n, n === "a" ? "b" : "a");
    endRound(h);
    expect(h.last("e", "imposterResult")).toBeDefined();
    h.send("a", { type: "imposterNext" });
    expect(round(h).players).toContain(h.ids.get("e"));
    expect(h.messages("e", "imposterCard")).toHaveLength(1);
  });

  it("drops a leaver's vote and the votes for them", () => {
    const h = game(["a", "b", "c", "d", "e"]);
    const gone = crew(h, ["a", "b", "c", "d", "e"]).find((n) => n !== "a")!;
    const stay = ["a", "b", "c", "d", "e"].filter((n) => n !== gone);
    vote(h, stay[0]!, gone);
    h.send(stay[0]!, { type: "imposterEnd", end: true });
    vote(h, gone, stay[1]!);
    h.send(gone, { type: "leave" });
    expect(round(h).votes).toEqual({});
    expect(round(h).ending).toEqual([]);
    expect(round(h).players).toHaveLength(4);
    expect(h.state.phase).toBe("imposterRound");
  });

  it("ends the round with no points when the imposter leaves", () => {
    const h = game(["a", "b", "c", "d", "e"]);
    const imp = imposterConn(h);
    const other = crew(h, ["a", "b", "c", "d", "e"])[0]!;
    vote(h, other, imp);
    h.send(imp, { type: "leave" });
    expect(h.state.phase).toBe("imposterResult");
    expect(h.last(other, "imposterResult")).toMatchObject({ left: true, found: false, imposter: h.ids.get(imp), points: [], votes: [] });
  });

  it("ends the game when too few are left to deal another round", () => {
    const h = game(["a", "b", "c"]);
    for (const n of ["a", "b", "c"]) vote(h, n, n === "a" ? "b" : "a");
    endRound(h, ["a", "b", "c"]);
    h.send("c", { type: "leave" });
    h.send("a", { type: "imposterNext" });
    expect(h.state.phase).toBe("results");
    expect(h.last("a", "imposterResults")!.rounds).toHaveLength(1);
  });
});

describe("the word grid (Chameleon mode)", () => {
  /** A game dealt from topic cards: no writing, straight into round one. */
  function grid(settings: Partial<Settings> = {}, seed = 3): Harness {
    return lobbyToWords(FOUR, { imposterSource: "grid", ...settings }, seed);
  }
  /** Everyone votes so that the imposter has the most votes, and the round ends. */
  function find(h: Harness): string {
    const imp = imposterConn(h);
    const other = crew(h)[0]!;
    for (const n of crew(h)) vote(h, n, imp);
    vote(h, imp, other);
    endRound(h);
    return imp;
  }

  it("has topic cards of sixteen different words", () => {
    expect(IMPOSTER_TOPICS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(IMPOSTER_TOPICS.map((t) => t.topic)).size).toBe(IMPOSTER_TOPICS.length);
    for (const t of IMPOSTER_TOPICS) {
      expect(t.words, t.topic).toHaveLength(IMPOSTER.gridWords);
      expect(new Set(t.words.map((w) => w.toLowerCase())).size, t.topic).toBe(IMPOSTER.gridWords);
    }
  });

  it("skips the writing and deals everyone a grid with the secret word on it", () => {
    const h = grid();
    expect(h.state.phase).toBe("imposterRound");
    expect(h.messages("a", "imposterWriting")).toHaveLength(0);
    const r = round(h);
    const msg = h.last("a", "imposterRound")!;
    expect(msg.grid).toHaveLength(IMPOSTER.gridWords);
    expect(msg.grid).toContain(r.word);
    expect(IMPOSTER_TOPICS.find((t) => t.topic === msg.category)!.words).toEqual(msg.grid);
    // The imposter sees the same grid, and a card that doesn't say which word.
    expect(h.last(imposterConn(h), "imposterRound")!.grid).toEqual(msg.grid);
    expect(h.last(imposterConn(h), "imposterCard")!.word).toBeNull();
    for (const n of crew(h)) expect(h.last(n, "imposterCard")!.word).toBe(r.word);
    expect(msg.totalRounds).toBe(5);
  });

  it("gives a found imposter one guess, and holds the points until it is made", () => {
    const h = grid();
    const imp = find(h);
    const res = h.last("a", "imposterResult")!;
    expect(res).toMatchObject({ found: true, imposter: h.ids.get(imp), points: null, word: null, guess: { state: "pending", said: null, deadline: h.now + IMPOSTER.guessSeconds * 1000 } });
    expect(res.scores.every((s) => s.points === 0)).toBe(true);
    h.send("a", { type: "imposterNext" });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    const other = crew(h)[0]!;
    h.send(other, { type: "imposterGuess", word: round(h).word });
    expect(h.last(other, "error")).toMatchObject({ code: "notAllowed" });
    h.send(imp, { type: "imposterGuess", word: "Xylophone of doom" });
    expect(h.last(imp, "error")).toMatchObject({ code: "badMessage" });
    expect(round(h).guess).toBe("pending");
  });

  it("lets a right guess save the imposter: they score, and the votes lose their bonus", () => {
    const h = grid();
    const imp = find(h);
    h.send(imp, { type: "imposterGuess", word: round(h).word });
    const res = h.last("a", "imposterResult")!;
    expect(res).toMatchObject({ found: true, word: round(h).word, guess: { state: "right", said: round(h).word, deadline: null } });
    const points = Object.fromEntries(res.points!.map((p) => [p.player, p.points]));
    expect(points[h.ids.get(imp)!]).toBe(IMPOSTER.points.guessed);
    for (const n of crew(h)) expect(points[h.ids.get(n)!]).toBe(IMPOSTER.points.vote);
    h.send("a", { type: "imposterNext" });
    expect(h.state.phase).toBe("imposterRound");
    expect(h.last("a", "imposterRound")!.category).not.toBe(res.category);
  });

  it("scores a wrong guess, or none in time, as an imposter found", () => {
    const h = grid();
    const imp = find(h);
    const wrong = round(h).grid!.find((w) => w !== round(h).word)!;
    h.send(imp, { type: "imposterGuess", word: wrong });
    const res = h.last("a", "imposterResult")!;
    expect(res).toMatchObject({ word: round(h).word, guess: { state: "wrong", said: wrong } });
    const points = Object.fromEntries(res.points!.map((p) => [p.player, p.points]));
    expect(points[h.ids.get(imp)!]).toBeUndefined();
    for (const n of crew(h)) expect(points[h.ids.get(n)!]).toBe(IMPOSTER.points.vote + IMPOSTER.points.found);

    const slow = grid();
    find(slow);
    slow.runToAlarm();
    expect(slow.last("a", "imposterResult")).toMatchObject({ guess: { state: "wrong", said: null }, word: round(slow).word });
    expect(slow.last("a", "imposterResult")!.points).toHaveLength(3);
  });

  it("offers no guess to an imposter who gets away, or when the host turns guessing off", () => {
    const h = grid();
    const imp = imposterConn(h);
    for (const n of FOUR) vote(h, n, n === "a" ? "b" : "a");
    endRound(h);
    const found = round(h).found;
    // With these votes the imposter is found only if they are a or b with the most votes; either way no guess is pending unless found.
    expect(h.last("a", "imposterResult")!.guess?.state ?? "none").toBe(found ? "pending" : "none");
    expect(imp).toBeDefined();

    const off = grid({ imposterGuess: false });
    const who = find(off);
    const res = off.last("a", "imposterResult")!;
    expect(res).toMatchObject({ found: true, imposter: off.ids.get(who), guess: null, word: null });
    expect(res.points).toHaveLength(3);
  });

  it("is played through by bots, a found one taking its guess", () => {
    const h = new Harness(12);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { imposterRounds: 3, imposterSource: "grid" } });
    h.send("me", { type: "voteGame", game: "imposter" });
    h.send("me", { type: "startGame" });
    for (let n = 0; n < 3; n++) {
      for (let i = 0; i < 40 && h.state.phase === "imposterRound"; i++) h.runToAlarm();
      expect(h.state.phase).toBe("imposterResult");
      // A guess pending is a bot's to make (or the clock's, when the person is the one found).
      for (let i = 0; i < 10 && round(h).guess === "pending"; i++) h.runToAlarm();
      expect(round(h).guess).not.toBe("pending");
      h.send("me", { type: "imposterNext" });
    }
    expect(h.state.phase).toBe("results");
    expect(h.last("me", "imposterResults")!.rounds).toHaveLength(3);
  });
});

describe("testing bots in Imposter", () => {
  it("write their words, vote and vote to end, so one person can play a game through", () => {
    const h = new Harness(11);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { imposterRounds: 3 } });
    h.send("me", { type: "voteGame", game: "imposter" });
    h.send("me", { type: "startGame" });
    write(h, "me");
    for (let i = 0; i < 20 && h.state.phase === "imposterWords"; i++) h.runToAlarm();
    expect(h.state.phase).toBe("imposterRound");
    expect(h.state.imposter!.pool).toHaveLength(8);
    for (let n = 0; n < 3; n++) {
      // The bots alone are more than half the room, so the round ends without the person.
      for (let i = 0; i < 40 && h.state.phase === "imposterRound"; i++) h.runToAlarm();
      expect(h.state.phase).toBe("imposterResult");
      expect(h.last("me", "imposterResult")!.votes).toHaveLength(3);
      h.send("me", { type: "imposterNext" });
    }
    expect(h.state.phase).toBe("results");
    expect(h.last("me", "imposterResults")!.rounds).toHaveLength(3);
  });
});
