import { CODES, isOneWord, otherTeam, type CodesKind, type CodesTeam } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { CODE_WORDS } from "../lib/codes/words.js";
import { Harness } from "../testing/harness.js";

const FOUR = ["a", "b", "c", "d"];

/** A room that has voted for Cover Names and started it: teams dealt, waiting for the host to begin. */
function teams(names: string[] = FOUR, seed = 2, turnSeconds = 0): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { codesTurnSeconds: turnSeconds } });
  for (const n of names) h.send(n, { type: "voteGame", game: "codes" });
  h.send(names[0]!, { type: "startGame" });
  return h;
}
/** ...and play begun. */
function game(names: string[] = FOUR, seed = 2, turnSeconds = 0): Harness {
  const h = teams(names, seed, turnSeconds);
  h.send(names[0]!, { type: "codesBegin" });
  return h;
}
const g = (h: Harness) => h.state.codes!;
const id = (h: Harness, n: string): string => h.ids.get(n)!;
const nameOf = (h: Harness, player: string | null): string => [...h.ids].find(([, v]) => v === player)![0];
const spy = (h: Harness, team: CodesTeam): string => nameOf(h, g(h).spymaster[team]);
const guesser = (h: Harness, team: CodesTeam): string => nameOf(h, Object.keys(g(h).teams).find((p) => g(h).teams[p] === team && g(h).spymaster[team] !== p)!);
/** A face-down word of the kind asked for. */
const card = (h: Harness, kind: CodesKind, nth = 0): number => g(h).key.map((k, i) => (k === kind && !g(h).shown[i] ? i : -1)).filter((i) => i >= 0)[nth]!;
const clue = (h: Harness, count = 2, word = "zebra"): void => h.send(spy(h, g(h).turn), { type: "codesClue", word, count });
const pick = (h: Harness, kind: CodesKind, nth = 0): void => h.send(guesser(h, g(h).turn), { type: "codesGuess", card: card(h, kind, nth) });
const board = (h: Harness, n: string) => h.last(n, "codesBoard")!;

describe("the words", () => {
  it("are plentiful, all different, and short enough for a card", () => {
    expect(CODE_WORDS.length).toBeGreaterThanOrEqual(400);
    expect(new Set(CODE_WORDS).size).toBe(CODE_WORDS.length);
    for (const w of CODE_WORDS) expect(w, w).toMatch(/^[a-z]{2,9}$/);
  });

  it("a clue is one word", () => {
    expect(["ocean", "Mother-in-law", "o'clock", "café", "7"].every(isOneWord)).toBe(true);
    expect(["two words", "", " ", "semi;colon", "dash-", "a b-c"].some(isOneWord)).toBe(false);
  });
});

describe("picking teams", () => {
  it("needs four players", () => {
    const h = new Harness();
    for (const n of ["a", "b", "c"]) h.join(n);
    for (const n of ["a", "b", "c"]) h.send(n, { type: "voteGame", game: "codes" });
    h.send("a", { type: "startGame" });
    expect(h.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });
  });

  it("deals two even teams at random, each with a spymaster, ready to start", () => {
    const h = teams(["a", "b", "c", "d", "e"]);
    expect(h.state.phase).toBe("codesTeams");
    const s = h.last("a", "codesSetup")!;
    expect(s.teams).toHaveLength(5);
    expect(s.teams.filter((t) => t.team === "red")).toHaveLength(3);
    expect(s.teams.filter((t) => t.team === "blue")).toHaveLength(2);
    for (const t of ["red", "blue"] as const) expect(s.teams.find((x) => x.player === s.spymasters[t])?.team).toBe(t);
    expect(s.canBegin).toBe(true);
  });

  it("lets anyone change sides or take the spymaster's seat, and the host shuffle", () => {
    const h = teams();
    const mover = guesser(h, "red");
    h.send(mover, { type: "codesTeam", team: "blue" });
    // Red is down to its spymaster: nobody to guess.
    expect(h.last("a", "codesSetup")).toMatchObject({ canBegin: false });
    h.send("a", { type: "codesBegin" });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    h.send(mover, { type: "codesSpymaster", on: true });
    expect(g(h).spymaster.blue).toBe(id(h, mover));
    // Going back gives the seat up.
    h.send(mover, { type: "codesTeam", team: "red" });
    expect(g(h).spymaster.blue).toBeNull();
    expect(h.last("a", "codesSetup")).toMatchObject({ canBegin: false });
    h.send("b", { type: "codesShuffle" });
    expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
    h.send("a", { type: "codesShuffle" });
    expect(h.last("a", "codesSetup")).toMatchObject({ canBegin: true });
  });
});

describe("play", () => {
  it("lays 25 words: nine for the team that goes first, eight for the other, seven bystanders and an assassin", () => {
    const h = game();
    expect(h.state.phase).toBe("codes");
    const first = g(h).turn;
    const count = (k: CodesKind) => g(h).key.filter((x) => x === k).length;
    expect(g(h).words).toHaveLength(CODES.size);
    expect(new Set(g(h).words).size).toBe(CODES.size);
    expect([count(first), count(otherTeam(first)), count("neutral"), count("assassin")]).toEqual([9, 8, 7, 1]);
    const b = board(h, "a");
    expect(b).toMatchObject({ turn: first, stage: "clue", clue: null, deadline: null, over: null });
    expect(b.left[first]).toBe(9);
    expect(b.shown.every((x) => x === null)).toBe(true);
  });

  it("shows the key to the spymasters and to nobody else", () => {
    const h = game();
    for (const t of ["red", "blue"] as const) {
      expect(board(h, spy(h, t)).key).toEqual(g(h).key);
      expect(board(h, guesser(h, t)).key).toBeNull();
    }
    h.send("tv", { type: "join", role: "display" });
    expect(board(h, "tv").key).toBeNull();
  });

  it("takes a one-word clue from the right spymaster, and not a word on the table", () => {
    const h = game();
    const team = g(h).turn;
    h.send(guesser(h, team), { type: "codesClue", word: "zebra", count: 2 });
    expect(h.last(guesser(h, team), "error")).toMatchObject({ code: "notAllowed" });
    h.send(spy(h, otherTeam(team)), { type: "codesClue", word: "zebra", count: 2 });
    expect(h.last(spy(h, otherTeam(team)), "error")).toMatchObject({ code: "notAllowed" });
    h.send(spy(h, team), { type: "codesClue", word: "two words", count: 2 });
    expect(h.last(spy(h, team), "error")).toMatchObject({ code: "badMessage" });
    h.send(spy(h, team), { type: "codesClue", word: g(h).words[3]!.toUpperCase(), count: 2 });
    expect(h.last(spy(h, team), "error")).toMatchObject({ code: "notAllowed" });
    h.send(spy(h, team), { type: "codesClue", word: " Zebra ", count: 2 });
    expect(board(h, "a")).toMatchObject({ stage: "guess", clue: { word: "Zebra", count: 2 }, picksLeft: 3, picksMade: 0, last: { kind: "clue", team } });
  });

  it("lets the team go on while it picks its own words, up to one more than the number", () => {
    const h = game();
    const team = g(h).turn;
    clue(h, 2);
    h.send(spy(h, team), { type: "codesGuess", card: card(h, team) });
    expect(h.last(spy(h, team), "error")).toMatchObject({ code: "notAllowed" });
    h.send(guesser(h, otherTeam(team)), { type: "codesGuess", card: card(h, team) });
    expect(h.last(guesser(h, otherTeam(team)), "error")).toMatchObject({ code: "notAllowed" });
    h.send(guesser(h, team), { type: "codesPass" });
    expect(h.last(guesser(h, team), "error")).toMatchObject({ code: "notAllowed" });
    const first = card(h, team);
    pick(h, team);
    expect(board(h, "a")).toMatchObject({ turn: team, stage: "guess", picksLeft: 2, picksMade: 1, last: { kind: "guess", card: first, result: team } });
    expect(board(h, "a").shown[first]).toBe(team);
    expect(board(h, "a").left[team]).toBe(8);
    h.send(guesser(h, team), { type: "codesGuess", card: first });
    expect(h.last(guesser(h, team), "error")).toMatchObject({ code: "notAllowed" });
    pick(h, team);
    pick(h, team);
    // Three picks on a clue for two: the turn is over.
    expect(board(h, "a")).toMatchObject({ turn: otherTeam(team), stage: "clue", clue: null });
    expect(board(h, "a").turns).toEqual([{ team, clue: { word: "zebra", count: 2 }, picks: [expect.objectContaining({ result: team }), expect.objectContaining({ result: team }), expect.objectContaining({ result: team })] }]);
  });

  it("ends the turn on a bystander or the other team's word (which counts for them), or when the team stops", () => {
    const h = game();
    const team = g(h).turn;
    clue(h);
    pick(h, "neutral");
    expect(board(h, "a")).toMatchObject({ turn: otherTeam(team), stage: "clue", last: { result: "neutral" } });
    clue(h);
    pick(h, team);
    expect(board(h, "a")).toMatchObject({ turn: team, stage: "clue" });
    expect(board(h, "a").left[team]).toBe(8);
    clue(h, 3);
    pick(h, team);
    h.send(guesser(h, team), { type: "codesPass" });
    expect(board(h, "a")).toMatchObject({ turn: otherTeam(team), last: { kind: "pass", team } });
  });

  it("is won by finding every word, and the key is then shown to all", () => {
    const h = game();
    const team = g(h).turn;
    for (let turn = 0; turn < 3; turn++) {
      clue(h, 2, `clue${"abc"[turn]}`);
      pick(h, team);
      pick(h, team);
      pick(h, team);
      if (turn < 2) {
        // The other team gives a clue and hits a bystander.
        clue(h, 1, `other${"ab"[turn]}`);
        pick(h, "neutral");
      }
    }
    expect(h.state.phase).toBe("results");
    const b = board(h, guesser(h, otherTeam(team)));
    expect(b.over).toEqual({ winner: team, reason: "found" });
    expect(b.key).toEqual(g(h).key);
    expect(b.left[team]).toBe(0);
    h.send("a", { type: "playAgain" });
    expect(h.state.codes).toBeNull();
  });

  it("is lost at once by picking the assassin", () => {
    const h = game();
    const team = g(h).turn;
    clue(h);
    pick(h, "assassin");
    expect(h.state.phase).toBe("results");
    expect(board(h, "a")).toMatchObject({ over: { winner: otherTeam(team), reason: "assassin" }, last: { result: "assassin" } });
  });

  it("is won by the other team finding your last word for you", () => {
    const h = game();
    const second = otherTeam(g(h).turn);
    // All but one of the second team's words are already up.
    g(h).key.forEach((k, i) => {
      if (k === second && i !== card(h, second, 0)) g(h).shown[i] = true;
    });
    g(h).shown[card(h, second, 1)] = false;
    expect(g(h).key.filter((k, i) => k === second && !g(h).shown[i]).length).toBeLessThanOrEqual(2);
    while (g(h).key.filter((k, i) => k === second && !g(h).shown[i]).length > 1) g(h).shown[card(h, second)] = true;
    clue(h);
    pick(h, second);
    expect(board(h, "a").over).toEqual({ winner: second, reason: "found" });
  });

  it("passes the turn when the clock runs out, if the host has set one", () => {
    const h = game(FOUR, 2, 60);
    const team = g(h).turn;
    expect(board(h, "a").deadline).toBe(h.now + 60_000);
    h.runToAlarm();
    expect(board(h, "a")).toMatchObject({ turn: otherTeam(team), stage: "clue", last: { kind: "timeout", team }, deadline: h.now + 60_000 });
    expect(board(h, "a").turns).toEqual([{ team, clue: null, picks: [] }]);
    clue(h);
    expect(board(h, "a").deadline).toBe(h.now + 60_000);
    h.runToAlarm();
    expect(board(h, "a")).toMatchObject({ turn: team, stage: "clue" });
  });
});

describe("coming and going", () => {
  it("puts a late joiner straight onto the smaller team", () => {
    const h = game(["a", "b", "c", "d", "e"]);
    h.join("f");
    expect(g(h).teams[id(h, "f")]).toBe("blue");
    expect(h.state.players.find((p) => p.id === id(h, "f"))?.status).toBe("playing");
    expect(board(h, "f").key).toBeNull();
  });

  it("fills a spymaster's seat when they leave, and ends the game when a team can't go on", () => {
    const h = game(["a", "b", "c", "d", "e"]);
    const red = spy(h, "red");
    h.send(red, { type: "leave" });
    expect(g(h).spymaster.red).not.toBeNull();
    expect(g(h).spymaster.red).not.toBe(id(h, red));
    expect(h.state.phase).toBe("codes");
    h.send(spy(h, "red"), { type: "leave" });
    expect(h.state.phase).toBe("results");
    expect(g(h).over).toEqual({ winner: "blue", reason: "left" });
  });

  it("gives a refreshed spymaster the key back", () => {
    const h = game();
    const red = spy(h, "red");
    const token = h.tokens.get(red)!;
    h.close(red);
    h.send("again", { type: "join", role: "player", token });
    expect(board(h, "again").key).toEqual(g(h).key);
  });
});

describe("bots", () => {
  it("play a game through", () => {
    const h = new Harness(4);
    h.join("a");
    for (let i = 0; i < 3; i++) h.send("a", { type: "addBot" });
    h.send("a", { type: "voteGame", game: "codes" });
    h.send("a", { type: "startGame" });
    // The person takes a guesser's seat and never guesses: their bot teammate, if they have one, does.
    if (g(h).spymaster[g(h).teams[id(h, "a")]!] === id(h, "a")) {
      h.send("a", { type: "codesSpymaster", on: false });
      const mate = Object.keys(g(h).teams).find((p) => p !== id(h, "a") && g(h).teams[p] === g(h).teams[id(h, "a")])!;
      g(h).spymaster[g(h).teams[id(h, "a")]!] = mate;
    }
    h.send("a", { type: "codesBegin" });
    for (let i = 0; i < 600 && h.state.phase === "codes"; i++) {
      const me = g(h).teams[id(h, "a")]!;
      if (g(h).turn === me && g(h).stage === "guess") h.send("a", { type: "codesGuess", card: g(h).shown.indexOf(false) });
      else h.runToAlarm();
    }
    expect(h.state.phase).toBe("results");
    expect(g(h).over).not.toBeNull();
  });
});
