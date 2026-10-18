import { TIMELINE, TIMELINE_LEVELS, resolveModes, DEFAULT_SETTINGS, slotsOff, timelineSlots, yearLabel, type TimelineCard } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { EVENTS } from "../lib/geo/places.js";
import { dealMoments } from "../lib/timeline/deal.js";
import { MOMENTS } from "../lib/timeline/moments.js";
import { createRng } from "../shared/rng.js";
import { Harness } from "../testing/harness.js";

const FOUR = ["a", "b", "c", "d"];

/** A room that has voted for Then & Now and started it: round one, everyone guessing. */
function game(settings: Record<string, unknown> = {}, names: string[] = FOUR, seed = 4): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { timelineRounds: 3, ...settings } });
  for (const n of names) h.send(n, { type: "voteGame", game: "timeline" });
  h.start(names[0]!);
  return h;
}

const g = (h: Harness) => h.state.timeline!;
const card = (h: Harness): TimelineCard => g(h).cards[g(h).round]!;
const right = (h: Harness): number[] => timelineSlots(g(h).line, card(h).year);
const place = (h: Harness, n: string, slot: number): void => h.send(n, { type: "timelinePlace", round: g(h).round, slot });
const year = (h: Harness, n: string, y: number): void => h.send(n, { type: "timelineYear", round: g(h).round, year: y });
const bet = (h: Harness, n: string, y: number): void => h.send(n, { type: "timelineBet", round: g(h).round, year: y });
const reveal = (h: Harness, n = "a") => h.last(n, "timelineReveal")!;
const scoreOf = (h: Harness, n: string): number => g(h).scores[h.ids.get(n)!] ?? 0;

/** Sets the cards still to come, and the timeline, so a test knows exactly what is being asked. */
function rig(h: Harness, line: [string, number][], cards: [string, number][]): void {
  const c = (t: string, y: number): TimelineCard => ({ title: t, date: yearLabel(y), year: y });
  g(h).line = line.map(([t, y]) => c(t, y));
  g(h).cards.splice(g(h).round, cards.length, ...cards.map(([t, y]) => c(t, y)));
}

describe("the moments", () => {
  it("are plenty at every level, all different, none older than 5000 BC, with a year that matches the date shown", () => {
    expect(MOMENTS.length).toBeGreaterThanOrEqual(300);
    expect(new Set(MOMENTS.map((m) => m[0])).size).toBe(MOMENTS.length);
    for (const level of [1, 2, 3] as const) expect(MOMENTS.filter((m) => m[3] === level).length, `level ${level}`).toBeGreaterThanOrEqual(80);
    for (const [title, date, y] of MOMENTS) {
      expect(y, title).toBeGreaterThanOrEqual(TIMELINE.minYear);
      expect(y, title).toBeLessThanOrEqual(2025);
      // The date as written names the year it sorts by: "1945–46" sorts as 1945, "44 BC" as -44.
      expect(date, title).toContain(String(Math.abs(y)));
      expect(date.includes("BC"), title).toBe(y < 0);
    }
  });

  it("include every one of Pinpoint's events but the dinosaurs, dated the same way", () => {
    const byTitle = new Map(MOMENTS.map((m) => [m[0], m]));
    const missing = EVENTS.filter(([title]) => !byTitle.has(title)).map(([title]) => title);
    expect(missing).toEqual(["The asteroid impact that ended the dinosaurs"]);
    for (const [title, when] of EVENTS) if (byTitle.has(title)) expect(byTitle.get(title)![1], title).toBe(when);
  });

  it("are dealt from the level's pool, kept the level's gap apart, starting from a well-known one", () => {
    for (const level of TIMELINE_LEVELS) {
      for (let seed = 1; seed <= 20; seed++) {
        const { start, cards } = dealMoments(level, TIMELINE.maxRounds, createRng(seed));
        expect(cards).toHaveLength(TIMELINE.maxRounds);
        const all = [start, ...cards];
        expect(new Set(all.map((c) => c.title)).size).toBe(all.length);
        expect(MOMENTS.find((m) => m[0] === start.title)![3]).toBe(1);
        const levels = new Set(cards.map((c) => MOMENTS.find((m) => m[0] === c.title)![3]));
        expect([...levels].every((l) => ({ easy: [1], medium: [1, 2], historian: [2, 3] })[level].includes(l))).toBe(true);
        const gap = TIMELINE.minGap[level];
        for (const a of all) for (const b of all) if (a !== b) expect(Math.abs(a.year - b.year), `${a.title} / ${b.title}`).toBeGreaterThanOrEqual(gap);
      }
    }
  });
});

describe("the timeline", () => {
  it("knows where a year goes, either side of a card of the same year", () => {
    const line = [{ year: -44 }, { year: 1066 }, { year: 1969 }, { year: 1969 }];
    expect(timelineSlots(line, -500)).toEqual([0]);
    expect(timelineSlots(line, 1500)).toEqual([2]);
    expect(timelineSlots(line, 1969)).toEqual([2, 3, 4]);
    expect(timelineSlots(line, 2001)).toEqual([4]);
    expect(timelineSlots([], 1900)).toEqual([0]);
    expect(slotsOff([2, 3], 0)).toBe(2);
    expect(slotsOff([2, 3], 3)).toBe(0);
    expect(yearLabel(-44)).toBe("44 BC");
    expect(yearLabel(1066)).toBe("1066");
  });
});

describe("placing cards", () => {
  it("shows the card without its date and the timeline with dates, and keeps a player's guess to that player", () => {
    const h = game();
    expect(h.state.phase).toBe("timelineGuess");
    const r = h.last("a", "timelineRound")!;
    expect(r).toMatchObject({ round: 0, totalRounds: 3, title: card(h).title, guess: "slot", bets: false, done: [], mine: null });
    expect(r.line).toHaveLength(1);
    expect(r.line[0]!.date).not.toBe("");
    expect(h.last("a", "phase")).toMatchObject({ deadline: h.now + DEFAULT_SETTINGS.timelineSeconds * 1000, round: 0, totalRounds: 3 });
    expect(JSON.stringify([...h.inbox.values()])).not.toContain(`"date":"${card(h).date}","year":${card(h).year}`);
    place(h, "a", 1);
    expect(h.last("a", "timelineRound")).toMatchObject({ done: [h.ids.get("a")], mine: { slot: 1, year: null } });
    expect(h.last("b", "timelineRound")).toMatchObject({ done: [h.ids.get("a")], mine: null });
    place(h, "a", 0);
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    place(h, "b", 5);
    expect(h.last("b", "error")).toMatchObject({ code: "badMessage" });
    year(h, "b", 1900);
    expect(h.last("b", "error")).toMatchObject({ code: "notAllowed" });
  });

  it("scores the right spot, and one spot off only once the timeline is long, then puts the card in place", () => {
    const h = game();
    rig(h, [["A", 1000], ["B", 1500]], [["Mid", 1200]]);
    place(h, "a", 1);
    place(h, "b", 0);
    place(h, "c", 2);
    place(h, "d", 1);
    expect(h.state.phase).toBe("timelineReveal");
    const r = reveal(h);
    expect(r).toMatchObject({ card: { title: "Mid", year: 1200 }, right: [1], at: 1, last: false });
    expect(r.line.map((c) => c.title)).toEqual(["A", "Mid", "B"]);
    expect(r.guesses.find((x) => x.player === h.ids.get("a"))).toMatchObject({ slot: 1, off: 0, points: TIMELINE.points.slot });
    expect(r.guesses.find((x) => x.player === h.ids.get("b"))).toMatchObject({ slot: 0, off: 1, points: 0 });

    h.send("a", { type: "timelineNext" });
    const long: [string, number][] = [["A", 1000], ["B", 1100], ["C", 1300], ["D", 1400], ["E", 1500]];
    rig(h, long, [["Mid", 1200]]);
    expect(g(h).line.length).toBe(TIMELINE.nearFrom);
    place(h, "a", 2);
    place(h, "b", 1);
    place(h, "c", 3);
    place(h, "d", 0);
    const r2 = reveal(h);
    expect(r2.guesses.find((x) => x.player === h.ids.get("b"))).toMatchObject({ off: 1, points: TIMELINE.points.nearSlot });
    expect(r2.guesses.find((x) => x.player === h.ids.get("c"))).toMatchObject({ off: 1, points: TIMELINE.points.nearSlot });
    expect(r2.guesses.find((x) => x.player === h.ids.get("d"))).toMatchObject({ off: 2, points: 0 });
    expect(scoreOf(h, "a")).toBe(TIMELINE.points.slot * 2);
  });

  it("takes either side of a card from the same year", () => {
    const h = game();
    rig(h, [["A", 1969], ["B", 2000]], [["Same", 1969]]);
    place(h, "a", 0);
    place(h, "b", 1);
    place(h, "c", 2);
    place(h, "d", 2);
    const r = reveal(h);
    expect(r.right).toEqual([0, 1]);
    expect(r.at).toBe(1);
    expect(r.guesses.filter((x) => x.points === TIMELINE.points.slot)).toHaveLength(2);
  });

  it("closes when time runs out, scoring the guesses that are in", () => {
    const h = game();
    place(h, "a", right(h)[0]!);
    h.runToAlarm();
    expect(h.state.phase).toBe("timelineReveal");
    expect(reveal(h).guesses).toHaveLength(1);
    expect(scoreOf(h, "a")).toBe(TIMELINE.points.slot);
    expect(scoreOf(h, "b")).toBe(0);
  });
});

describe("guessing years", () => {
  it("scores the closest guess, the next closest a little, and the exact year more on top", () => {
    const h = game({ timelineGuess: "year" });
    expect(h.last("a", "timelineRound")).toMatchObject({ guess: "year", bets: false });
    rig(h, [["A", 1000]], [["Moon", 1969]]);
    place(h, "a", 0);
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    year(h, "a", 1969);
    year(h, "b", 1972);
    year(h, "c", 1966);
    year(h, "d", 1900);
    const r = reveal(h);
    const of = (n: string) => r.guesses.find((x) => x.player === h.ids.get(n))!;
    expect(of("a")).toMatchObject({ year: 1969, off: 0, points: TIMELINE.points.closest + TIMELINE.points.exact });
    expect(of("b")).toMatchObject({ off: 3, points: TIMELINE.points.second });
    expect(of("c")).toMatchObject({ off: 3, points: TIMELINE.points.second });
    expect(of("d")).toMatchObject({ off: 69, points: 0 });
    expect(r.at).toBe(1);
    expect(r.right).toEqual([1]);
  });

  it("takes years BC", () => {
    const h = game({ timelineGuess: "year" });
    rig(h, [["A", 1000]], [["Caesar", -44]]);
    year(h, "a", -50);
    year(h, "b", 30);
    year(h, "c", TIMELINE.minYear - 1);
    expect(h.last("c", "error")).toMatchObject({ code: "badMessage" });
    h.runToAlarm();
    expect(reveal(h).guesses.find((x) => x.player === h.ids.get("a"))).toMatchObject({ off: 6, points: TIMELINE.points.closest });
  });
});

describe("bets", () => {
  it("need years to bet on and three players", () => {
    expect(resolveModes("timeline", { ...DEFAULT_SETTINGS, timelineBets: true }, 4).locked.timelineBets).toBe("betsNeedYears");
    expect(resolveModes("timeline", { ...DEFAULT_SETTINGS, timelineBets: true, timelineGuess: "year" }, 2).locked.timelineBets).toBe("betsNeedThree");
    expect(resolveModes("timeline", { ...DEFAULT_SETTINGS, timelineBets: true, timelineGuess: "year" }, 3).settings.timelineBets).toBe(true);
    const h = game({ timelineBets: true });
    expect(g(h).bets).toBe(false);
  });

  it("lay the years out lowest first, take one bet each on a year someone guessed, and pay those who backed the closest", () => {
    const h = game({ timelineGuess: "year", timelineBets: true });
    expect(g(h).bets).toBe(true);
    rig(h, [["A", 1000]], [["Moon", 1969]]);
    year(h, "a", 1975);
    year(h, "b", 1950);
    year(h, "c", 1975);
    year(h, "d", 1970);
    expect(h.state.phase).toBe("timelineBet");
    const b = h.last("a", "timelineBets")!;
    expect(b.options).toEqual([
      { year: 1950, players: [h.ids.get("b")] },
      { year: 1970, players: [h.ids.get("d")] },
      { year: 1975, players: [h.ids.get("a"), h.ids.get("c")] },
    ]);
    expect(h.last("a", "phase")).toMatchObject({ deadline: h.now + TIMELINE.betSeconds * 1000 });
    bet(h, "a", 1969);
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    bet(h, "a", 1970);
    expect(h.last("a", "timelineBets")).toMatchObject({ mine: 1970, done: [h.ids.get("a")] });
    bet(h, "a", 1975);
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    bet(h, "b", 1975);
    bet(h, "c", 1970);
    bet(h, "d", 1950);
    expect(h.state.phase).toBe("timelineReveal");
    const of = (n: string) => reveal(h).guesses.find((x) => x.player === h.ids.get(n))!;
    expect(of("a")).toMatchObject({ points: TIMELINE.points.second, bet: 1970, betPoints: TIMELINE.points.bet });
    expect(of("c")).toMatchObject({ betPoints: TIMELINE.points.bet });
    expect(of("b")).toMatchObject({ points: 0, betPoints: 0 });
    expect(of("d")).toMatchObject({ points: TIMELINE.points.closest, betPoints: 0 });
    expect(scoreOf(h, "a")).toBe(TIMELINE.points.second + TIMELINE.points.bet);
  });

  it("are skipped when everyone guessed the same year, and close when time runs out", () => {
    const h = game({ timelineGuess: "year", timelineBets: true });
    for (const n of FOUR) year(h, n, 1500);
    expect(h.state.phase).toBe("timelineReveal");
    h.send("a", { type: "timelineNext" });
    year(h, "a", 1500);
    year(h, "b", 1600);
    h.runToAlarm();
    expect(h.state.phase).toBe("timelineBet");
    bet(h, "c", 1600);
    h.runToAlarm();
    expect(h.state.phase).toBe("timelineReveal");
    expect(reveal(h).guesses.find((x) => x.player === h.ids.get("c"))!.bet).toBe(1600);
  });
});

describe("rounds and the end", () => {
  it("moves on when the host says so, with the timeline a card longer, and ends after the last card", () => {
    const h = game();
    const first = card(h).title;
    for (const n of FOUR) place(h, n, 0);
    h.send("b", { type: "timelineNext" });
    expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
    h.send("a", { type: "timelineNext" });
    expect(h.state.phase).toBe("timelineGuess");
    expect(card(h).title).not.toBe(first);
    expect(h.last("a", "timelineRound")).toMatchObject({ round: 1, done: [], mine: null });
    expect(h.last("a", "timelineRound")!.line.map((c) => c.title)).toContain(first);
    for (let round = 1; round < 3; round++) {
      for (const n of FOUR) place(h, n, right(h)[0]!);
      if (round < 2) h.send("a", { type: "timelineNext" });
    }
    expect(reveal(h)).toMatchObject({ round: 2, last: true });
    h.send("a", { type: "timelineNext" });
    expect(h.state.phase).toBe("results");
    const res = h.last("c", "timelineResults")!;
    expect(res.line).toHaveLength(4);
    expect(res.line.map((c) => c.year)).toEqual([...res.line.map((c) => c.year)].sort((x, y) => x - y));
    h.send("a", { type: "playAgain" });
    expect(h.state.timeline).toBeNull();
  });

  it("gives a refreshed phone its place back, lets a late joiner watch, and deals them in next round", () => {
    const h = game();
    place(h, "a", 0);
    h.send("a2", { type: "join", role: "player", token: h.tokens.get("a")! });
    expect(h.last("a2", "timelineRound")).toMatchObject({ mine: { slot: 0 } });
    h.join("e");
    expect(h.last("e", "timelineRound")!.players).not.toContain(h.ids.get("e"));
    place(h, "e", 0);
    expect(h.last("e", "error")).toMatchObject({ code: "notAllowed" });
    h.runToAlarm();
    expect(h.last("e", "timelineReveal")).toBeDefined();
    h.send("a2", { type: "timelineNext" });
    expect(g(h).players).toContain(h.ids.get("e"));
  });

  it("carries on when a player leaves, without waiting for them", () => {
    const h = game({ timelineGuess: "year", timelineBets: true });
    for (const n of ["a", "b", "c"]) year(h, n, 1500 + n.charCodeAt(0));
    h.send("d", { type: "leave" });
    expect(h.state.phase).toBe("timelineBet");
    for (const n of ["a", "b"]) bet(h, n, 1500 + "a".charCodeAt(0));
    h.send("c", { type: "leave" });
    expect(h.state.phase).toBe("timelineReveal");
  });
});

describe("testing bots in Then & Now", () => {
  it("place cards, so one person can play a game through", () => {
    const h = new Harness(3);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { timelineRounds: 3 } });
    h.send("me", { type: "voteGame", game: "timeline" });
    h.start("me");
    for (let n = 0; n < 3; n++) {
      place(h, "me", right(h)[0]!);
      for (let i = 0; i < 20 && h.state.phase === "timelineGuess"; i++) h.runToAlarm();
      expect(h.state.phase).toBe("timelineReveal");
      expect(reveal(h, "me").guesses).toHaveLength(4);
      h.send("me", { type: "timelineNext" });
    }
    expect(h.state.phase).toBe("results");
    expect(scoreOf(h, "me")).toBe(3 * TIMELINE.points.slot);
  });

  it("guess years and bet", () => {
    const h = new Harness(5);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { timelineRounds: 3, timelineGuess: "year", timelineBets: true } });
    h.send("me", { type: "voteGame", game: "timeline" });
    h.start("me");
    for (let n = 0; n < 3; n++) {
      year(h, "me", card(h).year);
      for (let i = 0; i < 20 && h.state.phase !== "timelineReveal"; i++) {
        if (h.state.phase === "timelineBet" && !(h.ids.get("me")! in g(h).backs)) bet(h, "me", card(h).year);
        else h.runToAlarm();
      }
      expect(h.state.phase).toBe("timelineReveal");
      const bots = reveal(h, "me").guesses.filter((x) => x.player !== h.ids.get("me"));
      expect(bots).toHaveLength(3);
      expect(bots.every((x) => x.year !== null)).toBe(true);
      h.send("me", { type: "timelineNext" });
    }
    expect(h.state.phase).toBe("results");
    expect(scoreOf(h, "me")).toBeGreaterThanOrEqual(3 * (TIMELINE.points.closest + TIMELINE.points.exact));
  });
});
