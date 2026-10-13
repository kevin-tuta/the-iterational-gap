import { MAP, MAP_CONTINENTS, MAP_KINDS, MAP_VIEWS, distanceKm, insideCountry, mapPoints, nearestOnCountry, project, unproject, type MapContinent, type MapKind } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { COUNTRIES, countryOf, shapeOf } from "../lib/geo/countries.js";
import { BUILDINGS, CITIES, EVENTS, PEOPLE } from "../lib/geo/places.js";
import { dealQuestions, questionsOf } from "../lib/geo/questions.js";
import { createRng } from "../shared/rng.js";
import { Harness } from "../testing/harness.js";

const THREE = ["a", "b", "c"];

/** A room that has voted for Pinpoint and started it: the first place is up. */
function game(names: string[] = THREE, settings: { mapRounds?: number; mapKinds?: MapKind[]; mapContinents?: MapContinent[]; mapPauseSeconds?: number; mapSpeedBonus?: boolean } = {}, seed = 3): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { mapRounds: 3, ...settings } });
  for (const n of names) h.send(n, { type: "voteGame", game: "map" });
  h.send(names[0]!, { type: "startGame" });
  return h;
}
const g = (h: Harness) => h.state.map!;
const id = (h: Harness, n: string): string => h.ids.get(n)!;
const q = (h: Harness) => g(h).deck[g(h).round]!;
const pin = (h: Harness, n: string, lat: number, lon: number): void => h.send(n, { type: "mapGuess", round: g(h).round, lat, lon });

describe("the geography", () => {
  it("measures distances on the globe", () => {
    expect(distanceKm({ lat: 51.51, lon: -0.13 }, { lat: 48.86, lon: 2.35 })).toBeGreaterThan(330);
    expect(distanceKm({ lat: 51.51, lon: -0.13 }, { lat: 48.86, lon: 2.35 })).toBeLessThan(350);
    // Across the date line is the short way round.
    expect(distanceKm({ lat: 0, lon: 179 }, { lat: 0, lon: -179 })).toBeLessThan(230);
  });

  it("projects the map and back", () => {
    const [x, y] = project(2.35, 48.86);
    const back = unproject(x, y);
    expect(back.lon).toBeCloseTo(2.35, 6);
    expect(back.lat).toBeCloseTo(48.86, 6);
    expect(project(-180, 0)[0]).toBe(0);
    expect(project(0, 0)[1]).toBeCloseTo(0.5, 9);
  });

  it("knows what is inside a country and how far outside a pin is", () => {
    const france = shapeOf("France")!;
    expect(insideCountry(france, { lat: 46.5, lon: 2.5 })).toBe(true);
    expect(insideCountry(france, { lat: 51.51, lon: -0.13 })).toBe(false);
    const fromLondon = nearestOnCountry(france, { lat: 51.51, lon: -0.13 });
    expect(fromLondon.km).toBeGreaterThan(100);
    expect(fromLondon.km).toBeLessThan(180);
    // The nearest French coast to London is around Calais.
    expect(fromLondon.at.lat).toBeGreaterThan(50);
    expect(fromLondon.at.lon).toBeGreaterThan(1);
    // A hole in a country is not the country: Lesotho is not South Africa.
    expect(insideCountry(shapeOf("South Africa")!, { lat: -29.5, lon: 28.3 })).toBe(false);
    expect(insideCountry(shapeOf("Lesotho")!, { lat: -29.5, lon: 28.3 })).toBe(true);
    // Russia runs across the date line: its far east is inside it from either side, and nothing else at that latitude is.
    const russia = shapeOf("Russia")!;
    expect(insideCountry(russia, { lat: 66.5, lon: -172 })).toBe(true);
    expect(insideCountry(russia, { lat: 66.5, lon: 175 })).toBe(true);
    expect(insideCountry(russia, { lat: 66.5, lon: -150 })).toBe(false);
    expect(insideCountry(russia, { lat: 66.5, lon: 20 })).toBe(false);
    expect(insideCountry(russia, { lat: 55.76, lon: 37.62 })).toBe(true);
    // Across the date line: Fiji from just the other side of it.
    expect(nearestOnCountry(shapeOf("Fiji")!, { lat: -17, lon: -178.5 }).km).toBeLessThan(250);
  });

  it("scores by distance and, a little, by speed", () => {
    expect(mapPoints(0, 2000, 0, 30_000)).toEqual({ distance: MAP.points, speed: MAP.speedBonus });
    expect(mapPoints(MAP.freeKm, 2000, 30_000, 30_000)).toEqual({ distance: MAP.points, speed: 0 });
    const near = mapPoints(500, 2000, 15_000, 30_000);
    const far = mapPoints(3000, 2000, 15_000, 30_000);
    expect(near.distance).toBeGreaterThan(far.distance);
    expect(near.speed).toBeGreaterThan(far.speed);
    // A fast wild guess earns next to nothing for its speed.
    expect(mapPoints(12_000, 2000, 0, 30_000).speed).toBeLessThan(5);
    // The same miss costs more when only Europe is in play.
    expect(mapPoints(500, MAP.scaleKm.europe, 0, 30_000).distance).toBeLessThan(mapPoints(500, MAP.worldScaleKm, 0, 30_000).distance);
  });
});

describe("the places", () => {
  it("every country asked for has an outline and a continent", () => {
    const asked = COUNTRIES.filter((c) => !c.place);
    expect(asked.length).toBeGreaterThanOrEqual(190);
    expect(new Set(COUNTRIES.map((c) => c.atlas)).size).toBe(COUNTRIES.length);
    for (const c of COUNTRIES) {
      expect(shapeOf(c.atlas), c.atlas).toBeDefined();
      expect(c.continents.length, c.atlas).toBeGreaterThan(0);
    }
  });

  it("every city, building and event is in the country it names", () => {
    const spots = [...CITIES, ...BUILDINGS].map((s) => ({ name: s[0], country: s[1], lat: s[2], lon: s[3] }));
    const events = EVENTS.map((e) => ({ name: e[0], country: e[2], lat: e[3], lon: e[4] }));
    const off: string[] = [];
    for (const s of [...spots, ...events]) {
      const shape = shapeOf(s.country);
      if (!shape || !countryOf(s.country)) {
        off.push(`${s.name}: unknown country ${s.country}`);
        continue;
      }
      // On the coast, or on a border river, the outline can put a spot just outside.
      if (!insideCountry(shape, s) && nearestOnCountry(shape, s).km > MAP.freeKm) off.push(`${s.name}: ${Math.round(nearestOnCountry(shape, s).km)} km outside ${s.country}`);
    }
    expect(off).toEqual([]);
  });

  it("every person's country is one the game knows, and nothing is listed twice", () => {
    for (const p of PEOPLE) expect(countryOf(p[2]), `${p[0]}: ${p[2]}`).toBeDefined();
    for (const list of [CITIES.map((x) => x[0]), BUILDINGS.map((x) => x[0]), EVENTS.map((x) => x[0]), PEOPLE.map((x) => x[0])]) expect(new Set(list).size).toBe(list.length);
    expect(CITIES.length).toBeGreaterThanOrEqual(150);
    expect(BUILDINGS.length).toBeGreaterThanOrEqual(90);
    expect(EVENTS.length).toBeGreaterThanOrEqual(80);
    expect(PEOPLE.length).toBeGreaterThanOrEqual(140);
  });

  it("every kind has enough places on every continent for the longest game", () => {
    for (const kind of MAP_KINDS) {
      for (const c of MAP_CONTINENTS) {
        const n = questionsOf(kind).filter((x) => x.continents.includes(c)).length;
        expect(n, `${kind} in ${c}`).toBeGreaterThanOrEqual(8);
      }
    }
    for (const c of MAP_CONTINENTS) expect(dealQuestions(MAP.maxRounds, MAP_KINDS, [c], createRng(1))).toHaveLength(MAP.maxRounds);
  });

  it("deals a mix of kinds from the continents asked for, none twice", () => {
    const deck = dealQuestions(20, MAP_KINDS, ["africa", "oceania"], createRng(7));
    expect(deck).toHaveLength(20);
    expect(new Set(deck.map((x) => `${x.kind}:${x.title}`)).size).toBe(20);
    for (const kind of MAP_KINDS) expect(deck.filter((x) => x.kind === kind)).toHaveLength(4);
    for (const x of deck) expect(x.continents.some((c) => c === "africa" || c === "oceania"), x.title).toBe(true);
    // Every answer sits on the map its continent opens on.
    for (const c of MAP_CONTINENTS) {
      const view = MAP_VIEWS[c];
      for (const x of dealQuestions(20, ["city", "building", "event"], [c], createRng(2))) {
        expect(x.lat >= view.south && x.lat <= view.north && x.lon >= view.west && x.lon <= view.east, `${x.title} on the ${c} map`).toBe(true);
      }
    }
    expect(dealQuestions(5, ["country"], ["southAmerica"], createRng(1)).every((x) => x.country !== null)).toBe(true);
  });
});

describe("a round", () => {
  it("can be played alone", () => {
    const h = game(["a"]);
    expect(h.state.phase).toBe("mapGuess");
    expect(h.last("a", "mapRound")).toMatchObject({ round: 0, totalRounds: 3, done: [], mine: null });
  });

  it("shows the prompt, then opens the map, and never sends the answer early", () => {
    const h = game();
    const r = h.last("a", "mapRound")!;
    expect(r.prompt).toEqual({ kind: q(h).kind, title: q(h).title, detail: q(h).detail });
    expect(r.view).toEqual(MAP_VIEWS.world);
    expect(r.openAt).toBe(h.now + 2000);
    expect(r.deadline).toBe(h.now + 2000 + 30_000);
    expect(JSON.stringify(h.inbox.get("a"))).not.toContain(`"answer"`);
    expect(h.last("a", "phase")).toMatchObject({ phase: "mapGuess", round: 0, totalRounds: 3, deadline: r.deadline });
  });

  it("opens on the continent when only one is in play, with its own scoring scale", () => {
    const h = game(THREE, { mapContinents: ["europe"], mapPauseSeconds: 0 });
    expect(h.last("a", "mapRound")).toMatchObject({ view: MAP_VIEWS.europe, openAt: h.now });
    expect(g(h).scaleKm).toBe(MAP.scaleKm.europe);
    expect(g(h).deck.every((x) => x.continents.includes("europe"))).toBe(true);
  });

  it("takes one pin each, scores it at once, and ends when everyone has pinned", () => {
    const h = game(THREE, { mapKinds: ["city"] });
    const answer = q(h);
    h.tick(2000 + 6000);
    pin(h, "a", answer.lat, answer.lon);
    expect(h.last("a", "mapRound")).toMatchObject({ done: [id(h, "a")], mine: { lat: answer.lat, lon: answer.lon } });
    expect(h.last("b", "mapRound")).toMatchObject({ done: [id(h, "a")], mine: null });
    pin(h, "a", 0, 0);
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    h.tick(9000);
    pin(h, "b", answer.lat + 5, answer.lon);
    expect(h.state.phase).toBe("mapGuess");
    pin(h, "c", -answer.lat, answer.lon > 0 ? answer.lon - 180 : answer.lon + 180);
    expect(h.state.phase).toBe("mapReveal");
    const reveal = h.last("b", "mapReveal")!;
    expect(reveal.answer).toMatchObject({ name: answer.answer, lat: answer.lat, lon: answer.lon, country: null });
    expect(reveal.guesses.map((x) => x.player)).toEqual([id(h, "a"), id(h, "b"), id(h, "c")]);
    const [first, second, third] = reveal.guesses;
    // A perfect pin 6 of 30 seconds in: all the distance points and four fifths of the speed bonus.
    expect(first).toMatchObject({ km: 0, points: MAP.points + MAP.speedBonus * 0.8, speed: MAP.speedBonus * 0.8 });
    expect(second!.km).toBeGreaterThan(540);
    expect(second!.km).toBeLessThan(570);
    expect(second!.to).toEqual({ lat: answer.lat, lon: answer.lon });
    expect(second!.points).toBeLessThan(first!.points);
    expect(third!.points).toBeLessThan(10);
    expect(reveal.scores[0]).toEqual({ player: id(h, "a"), points: first!.points });
    expect(reveal.last).toBe(false);
  });

  it("scores on distance alone when the host turns the speed bonus off", () => {
    const h = game(THREE, { mapKinds: ["city"], mapSpeedBonus: false });
    const answer = q(h);
    h.tick(2000);
    // An instant pin and one at the last moment, both on the spot, and a quick miss.
    pin(h, "a", answer.lat, answer.lon);
    pin(h, "c", answer.lat + 5, answer.lon);
    h.tick(29_000);
    pin(h, "b", answer.lat, answer.lon);
    const guesses = h.last("a", "mapReveal")!.guesses;
    expect(guesses.find((x) => x.player === id(h, "a"))).toMatchObject({ points: MAP.points, speed: 0 });
    expect(guesses.find((x) => x.player === id(h, "b"))).toMatchObject({ points: MAP.points, speed: 0 });
    expect(guesses.find((x) => x.player === id(h, "c"))).toMatchObject({ speed: 0 });
    expect(guesses.find((x) => x.player === id(h, "c"))!.points).toBeLessThan(MAP.points);
    // The time to pin still applies.
    expect(h.last("a", "mapRound")!.deadline - h.last("a", "mapRound")!.openAt).toBe(30_000);
  });

  it("counts anywhere inside a country, and measures a miss to its border", () => {
    const h = game(THREE, { mapKinds: ["country"], mapContinents: ["southAmerica"] });
    const answer = q(h);
    const shape = shapeOf(answer.country!)!;
    h.tick(2000);
    // The middle of the country's largest piece may be sea for an odd-shaped one; walk in from the border instead.
    const edge = nearestOnCountry(shape, { lat: answer.lat, lon: answer.lon });
    const inside = insideCountry(shape, { lat: answer.lat, lon: answer.lon }) ? { lat: answer.lat, lon: answer.lon } : edge.at;
    pin(h, "a", inside.lat, inside.lon);
    pin(h, "b", 60, 100);
    h.runToAlarm();
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.answer.country).toBe(answer.country);
    expect(reveal.guesses[0]).toMatchObject({ player: id(h, "a"), km: 0 });
    const miss = reveal.guesses[1]!;
    expect(miss.player).toBe(id(h, "b"));
    expect(miss.km).toBeGreaterThan(5000);
    expect(insideCountry(shape, miss.to) || nearestOnCountry(shape, miss.to).km < 1).toBe(true);
    // The third player never pinned: no guess, no points.
    expect(reveal.guesses).toHaveLength(2);
    expect(g(h).scores[id(h, "c")]).toBe(0);
  });

  it("moves on when the host says, and ends after the last place", () => {
    const h = game();
    for (let r = 0; r < 3; r++) {
      expect(g(h).round).toBe(r);
      h.runToAlarm();
      expect(h.last("a", "mapReveal")).toMatchObject({ round: r, guesses: [], last: r === 2 });
      h.send("b", { type: "mapNext" });
      expect(h.last("b", "error")).toMatchObject({ code: "notHost" });
      h.send("a", { type: "mapNext" });
    }
    expect(h.state.phase).toBe("results");
    expect(h.last("c", "mapResults")!.scores).toHaveLength(3);
    h.send("a", { type: "playAgain" });
    expect(h.state.map).toBeNull();
  });

  it("carries on when someone leaves, and lets a late joiner in at the next place", () => {
    const h = game(THREE, { mapKinds: ["city"] });
    h.join("d");
    expect(h.last("d", "mapRound")).toMatchObject({ mine: null });
    expect(g(h).players).not.toContain(id(h, "d"));
    pin(h, "a", 0, 0);
    pin(h, "b", 0, 0);
    h.send("c", { type: "leave" });
    expect(h.state.phase).toBe("mapReveal");
    h.send("a", { type: "mapNext" });
    expect(g(h).players).toEqual([id(h, "a"), id(h, "b"), id(h, "d")]);
  });

  it("gives a refreshed phone its pin back, and a big screen the answer", () => {
    const h = game(THREE, { mapKinds: ["city"] });
    pin(h, "a", 10, 20);
    const token = h.tokens.get("a")!;
    h.close("a");
    h.send("a2", { type: "join", role: "player", token });
    expect(h.last("a2", "mapRound")).toMatchObject({ mine: { lat: 10, lon: 20 } });
    h.runToAlarm();
    h.send("tv", { type: "join", role: "display" });
    expect(h.last("tv", "mapReveal")!.guesses).toHaveLength(1);
  });
});

describe("bots", () => {
  it("play a whole game on their own, pinning after the map opens", () => {
    const h = new Harness(5);
    h.join("a");
    for (let i = 0; i < 3; i++) h.send("a", { type: "addBot" });
    h.send("a", { type: "voteGame", game: "map" });
    h.send("a", { type: "startGame" });
    const total = g(h).deck.length;
    expect(total).toBe(8);
    for (let i = 0; i < 400 && h.state.phase !== "results"; i++) {
      if (h.state.phase === "mapReveal") {
        expect(h.last("a", "mapReveal")!.guesses).toHaveLength(3);
        h.send("a", { type: "mapNext" });
      } else h.runToAlarm();
    }
    expect(h.state.phase).toBe("results");
    const scores = h.last("a", "mapResults")!.scores;
    expect(scores).toHaveLength(4);
    expect(scores.filter((s) => s.points > 0)).toHaveLength(3);
  });
});
