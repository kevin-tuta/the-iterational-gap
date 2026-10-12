import { THINGS } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { THINGS_PROMPTS } from "../lib/things/prompts.js";
import { Harness } from "../testing/harness.js";

const FOUR = ["a", "b", "c", "d"];

/** A room that has voted for Who Wrote That? and started it: round one, everyone writing. */
function game(names: string[] = FOUR, rounds = 2, seed = 8): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { thingsRounds: rounds } });
  for (const n of names) h.send(n, { type: "voteGame", game: "things" });
  h.send(names[0]!, { type: "startGame" });
  return h;
}

const round = (h: Harness) => h.state.things!.current!;
const connOf = (h: Harness, id: string | null): string => [...h.ids].find(([, v]) => v === id)![0];
const turn = (h: Harness): string => connOf(h, round(h).turn);
const writeAll = (h: Harness, names: string[] = FOUR): void => names.forEach((n) => h.send(n, { type: "thingsAnswer", text: `${n}'s answer` }));
const answerOf = (h: Harness, author: string): number => round(h).answers!.find((a) => a.author === h.ids.get(author))!.id;
const guess = (h: Harness, from: string, answerBy: string, player: string): void => h.send(from, { type: "thingsGuess", answer: answerOf(h, answerBy), player: h.ids.get(player)! });
const board = (h: Harness, n: string) => h.last(n, "thingsBoard")!;
const score = (h: Harness, n: string): number => h.state.things!.scores[h.ids.get(n)!]!;

describe("the prompts", () => {
  it("are plentiful and all different", () => {
    expect(THINGS_PROMPTS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(THINGS_PROMPTS).size).toBe(THINGS_PROMPTS.length);
    for (const p of THINGS_PROMPTS) expect(p).toMatch(/^Things /);
  });
});

describe("writing answers", () => {
  it("needs three players", () => {
    const h = new Harness();
    for (const n of ["a", "b"]) h.join(n);
    for (const n of ["a", "b"]) h.send(n, { type: "voteGame", game: "things" });
    h.send("a", { type: "startGame" });
    expect(h.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });
  });

  it("shows the prompt, keeps an answer to its writer, and lets it be changed", () => {
    const h = game();
    expect(h.state.phase).toBe("thingsWrite");
    expect(THINGS_PROMPTS).toContain(round(h).prompt);
    expect(h.last("a", "thingsRound")).toMatchObject({ round: 0, totalRounds: 2, prompt: round(h).prompt, done: [], mine: null });
    h.send("a", { type: "thingsAnswer", text: "  A wet   sock " });
    expect(h.last("a", "thingsRound")).toMatchObject({ done: [h.ids.get("a")], mine: "A wet sock" });
    expect(h.last("b", "thingsRound")).toMatchObject({ done: [h.ids.get("a")], mine: null });
    h.send("a", { type: "thingsAnswer", text: "A dry sock" });
    expect(round(h).written[h.ids.get("a")!]).toBe("A dry sock");
    h.send("a", { type: "thingsAnswer", text: " " });
    expect(h.last("a", "error")).toMatchObject({ code: "badMessage" });
  });

  it("puts the answers up unsigned when everyone has written, and only those who wrote take part", () => {
    const h = game();
    writeAll(h);
    expect(h.state.phase).toBe("thingsGuess");
    const b = board(h, "a");
    expect(b.answers.map((x) => x.text).sort()).toEqual(["a's answer", "b's answer", "c's answer", "d's answer"]);
    expect(b.answers.every((x) => x.author === null)).toBe(true);
    expect(b).toMatchObject({ out: [], own: answerOf(h, "a"), last: null, deadline: h.now + THINGS.turnSeconds * 1000 });
    expect(board(h, "b").own).toBe(answerOf(h, "b"));
    expect(FOUR).toContain(turn(h));

    const slow = game();
    for (const n of ["a", "b", "c"]) slow.send(n, { type: "thingsAnswer", text: `${n}'s answer` });
    slow.runToAlarm();
    expect(slow.state.phase).toBe("thingsGuess");
    expect(board(slow, "d").players).not.toContain(slow.ids.get("d"));
    expect(board(slow, "d").own).toBeNull();
  });

  it("skips the guessing when fewer than three answers came in", () => {
    const h = game();
    for (const n of ["a", "b"]) h.send(n, { type: "thingsAnswer", text: `${n}'s answer` });
    h.runToAlarm();
    expect(h.state.phase).toBe("thingsReveal");
    expect(h.last("c", "thingsReveal")).toMatchObject({ survivor: null, points: [] });
    expect(h.last("c", "thingsReveal")!.answers).toHaveLength(2);
  });
});

describe("guessing who wrote what", () => {
  it("scores a right guess, puts that writer out, and lets the guesser go again", () => {
    const h = game();
    writeAll(h);
    const me = turn(h);
    const [x, y] = FOUR.filter((n) => n !== me) as [string, string, string];
    guess(h, me, x, x);
    expect(score(h, me)).toBe(THINGS.points.match);
    const b = board(h, y);
    expect(b.out).toEqual([h.ids.get(x)]);
    expect(b.answers.find((a) => a.id === answerOf(h, x))!.author).toBe(h.ids.get(x));
    expect(b.last).toMatchObject({ kind: "right", by: h.ids.get(me), player: h.ids.get(x) });
    expect(turn(h)).toBe(me);
    // An answer already matched, or a player already out, can't be guessed again.
    guess(h, me, x, y);
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    guess(h, me, y, x);
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
  });

  it("passes the turn on a wrong guess, to the next writer still in", () => {
    const h = game();
    writeAll(h);
    const me = turn(h);
    const [x, y] = FOUR.filter((n) => n !== me) as [string, string, string];
    guess(h, x, me, me);
    expect(h.last(x, "error")).toMatchObject({ code: "notAllowed" });
    guess(h, me, x, y);
    expect(score(h, me)).toBe(0);
    expect(board(h, x).last).toMatchObject({ kind: "wrong", by: h.ids.get(me), answer: answerOf(h, x), player: h.ids.get(y) });
    expect(board(h, x).answers.every((a) => a.author === null)).toBe(true);
    const order = round(h).players.map((p) => connOf(h, p));
    expect(turn(h)).toBe(order[(order.indexOf(me) + 1) % 4]);
  });

  it("won't take a guess at your own answer or at yourself", () => {
    const h = game();
    writeAll(h);
    const me = turn(h);
    const other = FOUR.find((n) => n !== me)!;
    guess(h, me, me, other);
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    guess(h, me, other, me);
    expect(h.last(me, "error")).toMatchObject({ code: "notAllowed" });
    expect(turn(h)).toBe(me);
  });

  it("ends the round when one writer is left, and pays them for it", () => {
    const h = game();
    writeAll(h);
    const me = turn(h);
    for (const n of FOUR.filter((x) => x !== me)) guess(h, me, n, n);
    expect(h.state.phase).toBe("thingsReveal");
    const res = h.last("a", "thingsReveal")!;
    expect(res.survivor).toBe(h.ids.get(me));
    expect(res.points).toEqual([{ player: h.ids.get(me), points: 3 * THINGS.points.match + THINGS.points.last }]);
    expect(res.answers.find((a) => a.author === h.ids.get(me))!.by).toBeNull();
    expect(res.answers.filter((a) => a.by === h.ids.get(me))).toHaveLength(3);
    expect(res).toMatchObject({ round: 0, last: false });
    expect(res.scores[0]).toEqual({ player: h.ids.get(me), points: 9 });
  });

  it("skips writers who are out when the turn moves, and passes it when time runs out", () => {
    const h = game();
    writeAll(h);
    const order = round(h).players.map((p) => connOf(h, p));
    const first = turn(h);
    const next = order[(order.indexOf(first) + 1) % 4]!;
    const after = order[(order.indexOf(first) + 2) % 4]!;
    guess(h, first, next, next);
    h.runToAlarm();
    expect(board(h, "a").last).toMatchObject({ kind: "timeout", by: h.ids.get(first) });
    // `next` is out, so the turn goes past them.
    expect(turn(h)).toBe(after);
    expect(board(h, "a").deadline).toBe(h.now + THINGS.turnSeconds * 1000);
  });
});

describe("rounds, the end, and coming and going", () => {
  it("moves on when the host says so, with a new prompt, and ends after the last round", () => {
    const h = game();
    const first = round(h).prompt;
    for (let n = 0; n < 2; n++) {
      writeAll(h);
      const me = turn(h);
      for (const x of FOUR.filter((p) => p !== me)) guess(h, me, x, x);
      if (n === 0) {
        h.send("b", { type: "thingsNext" });
        expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
      }
      h.send("a", { type: "thingsNext" });
      if (n === 0) {
        expect(h.state.phase).toBe("thingsWrite");
        expect(round(h).prompt).not.toBe(first);
      }
    }
    expect(h.state.phase).toBe("results");
    expect(h.last("c", "thingsResults")!.scores.reduce((sum, s) => sum + s.points, 0)).toBe(18);
    h.send("a", { type: "playAgain" });
    expect(h.state.things).toBeNull();
  });

  it("gives a refreshed phone its place back and lets a late joiner watch", () => {
    const h = game();
    writeAll(h);
    h.send("a2", { type: "join", role: "player", token: h.tokens.get("a")! });
    expect(h.last("a2", "thingsBoard")).toMatchObject({ own: answerOf(h, "a") });
    h.join("e");
    expect(h.last("e", "thingsBoard")).toMatchObject({ own: null });
    h.send("e", { type: "thingsGuess", answer: 0, player: h.ids.get("a")! });
    expect(h.last("e", "error")).toMatchObject({ code: "notAllowed" });
  });

  it("shows a leaver's answer as theirs, scores it for nobody, and moves the turn on", () => {
    const h = game();
    writeAll(h);
    const gone = turn(h);
    h.send(gone, { type: "leave" });
    const stay = FOUR.filter((n) => n !== gone);
    const b = board(h, stay[0]!);
    expect(b.out).toEqual([h.ids.get(gone)]);
    expect(b.answers.find((a) => a.author !== null)).toMatchObject({ author: h.ids.get(gone) });
    expect(stay).toContain(turn(h));
    // Two more leave: one writer is left, the round ends and they score for outlasting the rest.
    h.send(stay[1]!, { type: "leave" });
    h.send(stay[2]!, { type: "leave" });
    expect(h.state.phase).toBe("thingsReveal");
    expect(h.last(stay[0]!, "thingsReveal")!.survivor).toBe(h.ids.get(stay[0]!));
  });
});

describe("testing bots in Who Wrote That?", () => {
  it("write and guess, so one person can play a game through", () => {
    const h = new Harness(5);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { thingsRounds: 2 } });
    h.send("me", { type: "voteGame", game: "things" });
    h.send("me", { type: "startGame" });
    for (let n = 0; n < 2; n++) {
      h.send("me", { type: "thingsAnswer", text: "My own answer" });
      // The person never guesses: their turns run out, and the bots match each other at random until one writer is left.
      for (let i = 0; i < 400 && h.state.phase !== "thingsReveal"; i++) h.runToAlarm();
      expect(h.state.phase).toBe("thingsReveal");
      h.send("me", { type: "thingsNext" });
    }
    expect(h.state.phase).toBe("results");
  });
});
