import { FLAG_CODES, FLAG_TWINS, MAP, MAP_CONTINENTS, MAP_DECKS, MAP_KINDS, MAP_VIEWS, ZOOM_CITIES, ZOOM_COUNTRIES, ZOOM_KINDS, dealTeams, distanceKm, insideCountry, mainBox, mapPoints, nearestOnCountry, project, unproject, type MapContinent, type MapDeck, type MapDifficulty, type MapKind, type MapScoring, type MapTeamMode, type MapZoom } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { COUNTRIES, countryOf, shapeOf } from "../lib/geo/countries.js";
import { BUILDINGS, CITIES, EVENTS, PEOPLE } from "../lib/geo/places.js";
import { ANIMALS, CAPITALS, FOOD, NATURE } from "../lib/geo/categories.js";
import { cluesOf } from "../lib/geo/clues.js";
import { DECKS } from "../lib/geo/decks.js";
import { LEVEL_LISTS } from "../lib/geo/difficulty.js";
import { allQuestions, dealQuestions, deckQuestions, questionsOf, zoomQuestionsOf } from "../lib/geo/questions.js";
import { regionShapes, regionsOf } from "../lib/geo/regions.js";
import { streetQuestionsOf, streetShapeOf } from "../lib/geo/streets.js";
import { ZOOM_PLACES } from "../lib/geo/zoom-places.js";
import { createRng } from "../shared/rng.js";
import { mapBotMove } from "./map-bot.js";
import { Harness } from "../testing/harness.js";

const THREE = ["a", "b", "c"];

/** A room that has voted for Pinpoint and started it: the first place is up. */
function game(names: string[] = THREE, settings: { mapRounds?: number; mapKinds?: MapKind[]; mapContinents?: MapContinent[]; mapPauseSeconds?: number; mapSpeedBonus?: boolean; mapDifficulty?: MapDifficulty; mapDeck?: MapDeck; mapScoring?: MapScoring; mapElimination?: boolean; mapHints?: boolean; mapTeams?: MapTeamMode; mapTeamCount?: number; mapTeamSeed?: number; mapZoom?: MapZoom; mapBorders?: boolean; mapBets?: boolean } = {}, seed = 3): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  h.send(names[0]!, { type: "updateSettings", settings: { mapRounds: 3, ...settings } });
  h.send(names[0]!, { type: "pickGame", game: "map" });
  h.start(names[0]!);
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

  it("every city, building, event, capital and natural feature is in the country it names", () => {
    const spots = [...CITIES, ...BUILDINGS, ...CAPITALS, ...NATURE].map((s) => ({ name: s[0], country: s[1], lat: s[2], lon: s[3] }));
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

  it("every dish and animal belongs to countries the game asks for, and nothing is listed twice", () => {
    for (const t of [...FOOD, ...ANIMALS]) {
      expect(t[2].length, t[0]).toBeGreaterThan(0);
      expect(new Set(t[2]).size, t[0]).toBe(t[2].length);
      for (const c of t[2]) expect(countryOf(c)?.place, `${t[0]}: ${c}`).toBe(false);
    }
    for (const list of [CAPITALS, NATURE, FOOD, ANIMALS]) expect(new Set(list.map((x) => x[0])).size).toBe(list.length);
    // One capital for each country, and only for countries the game asks for.
    expect(new Set(CAPITALS.map((x) => x[1])).size).toBe(CAPITALS.length);
    for (const c of CAPITALS) expect(countryOf(c[1])?.place, c[0]).toBe(false);
    expect(CAPITALS.length).toBeGreaterThanOrEqual(150);
    expect(NATURE.length).toBeGreaterThanOrEqual(90);
    expect(FOOD.length).toBeGreaterThanOrEqual(100);
    expect(ANIMALS.length).toBeGreaterThanOrEqual(80);
  });

  it("asks for a capital either way round, but never both ways, nor the same city as a city", () => {
    const capitals = questionsOf("capital");
    const paris = capitals.filter((x) => x.group === "place:Paris");
    expect(paris.map((x) => [x.title, x.answer, x.countries.length])).toEqual([["Paris", "France", 1], ["The capital of France", "Paris, France", 0]]);
    expect(capitals.find((x) => x.answer === "Amsterdam, Netherlands")!.title).toBe("The capital of the Netherlands");
    expect(capitals.find((x) => x.answer === "Banjul, The Gambia")!.title).toBe("The capital of the Gambia");
    for (let seed = 1; seed <= 20; seed++) {
      const deck = dealQuestions(MAP.maxRounds, { kinds: ["capital", "city"], continents: ["europe"] }, createRng(seed));
      const groups = deck.map((x) => x.group);
      expect(new Set(groups).size, `seed ${seed}`).toBe(groups.length);
    }
  });

  it("a dish or an animal with several countries counts in any of them, and says so in the answer", () => {
    const pavlova = questionsOf("food").find((x) => x.title === "Pavlova")!;
    expect(pavlova).toMatchObject({ answer: "Australia or New Zealand", countries: ["Australia", "New Zealand"], continents: ["oceania"], detail: "Meringue topped with cream and fruit" });
    expect(questionsOf("food").find((x) => x.title === "Kava")!.answer).toBe("Fiji, Vanuatu, Tonga and 1 more");
    const cassowary = questionsOf("animal").find((x) => x.title === "Southern cassowary")!;
    // Two of its three countries are in Oceania, so that is where it is asked for; a pin in Indonesia still counts.
    expect(cassowary.continents).toEqual(["oceania"]);
    expect(questionsOf("animal").find((x) => x.title === "Giant panda")!).toMatchObject({ answer: "China", countries: ["China"] });
  });

  it("asks for a flag by its picture alone, for countries the game knows, with look-alikes as one question", () => {
    const all = questionsOf("flag");
    for (const c of Object.keys(FLAG_CODES)) expect(countryOf(c)?.place, c).toBe(false);
    expect(all.length).toBe(Object.keys(FLAG_CODES).length - FLAG_TWINS.length);
    const france = all.find((x) => x.title === "France")!;
    expect(france).toMatchObject({ shown: "", image: "/map/flags/fr.svg", countries: ["France"], answer: "France", level: 1 });
    const twins = all.find((x) => x.countries.includes("Chad"))!;
    expect(twins).toMatchObject({ title: "Chad / Romania", answer: "Chad or Romania", countries: ["Chad", "Romania"], image: "/map/flags/td.svg", continents: ["africa", "europe"] });
    expect(all.filter((x) => x.countries.includes("Romania"))).toHaveLength(1);
    // The room never sends the country's name with the flag.
    const h = game(THREE, { mapKinds: ["flag"] });
    const sent = h.last("a", "mapRound")!.prompt;
    expect(sent).toEqual({ kind: "flag", title: "", detail: null, image: q(h).image, ask: null, clue: null });
    expect(JSON.stringify(h.inbox.get("a"))).not.toContain(q(h).answer);
  });

  it("every kind has enough places on every continent for the longest game", () => {
    for (const kind of MAP_KINDS) {
      for (const c of MAP_CONTINENTS) {
        const n = questionsOf(kind).filter((x) => x.continents.includes(c)).length;
        expect(n, `${kind} in ${c}`).toBeGreaterThanOrEqual(8);
      }
    }
    for (const c of MAP_CONTINENTS) expect(dealQuestions(MAP.maxRounds, { kinds: MAP_KINDS, continents: [c] }, createRng(1))).toHaveLength(MAP.maxRounds);
  });

  it("deals a mix of kinds from the continents asked for, none twice", () => {
    const deck = dealQuestions(20, { kinds: MAP_KINDS, continents: ["africa", "oceania"] }, createRng(7));
    expect(deck).toHaveLength(20);
    expect(new Set(deck.map((x) => `${x.kind}:${x.title}`)).size).toBe(20);
    for (const kind of MAP_KINDS) expect(deck.filter((x) => x.kind === kind)).toHaveLength(2);
    for (const x of deck) expect(x.continents.some((c) => c === "africa" || c === "oceania"), x.title).toBe(true);
    // Every answer sits on the map its continent opens on.
    for (const c of MAP_CONTINENTS) {
      const view = MAP_VIEWS[c];
      for (const x of dealQuestions(20, { kinds: ["city", "building", "event"], continents: [c] }, createRng(2))) {
        expect(x.lat >= view.south && x.lat <= view.north && x.lon >= view.west && x.lon <= view.east, `${x.title} on the ${c} map`).toBe(true);
      }
    }
    expect(dealQuestions(5, { kinds: ["country"], continents: ["southAmerica"] }, createRng(1)).every((x) => x.countries.length === 1)).toBe(true);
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
    expect(r.prompt).toEqual({ kind: q(h).kind, title: q(h).title, detail: q(h).detail, image: null, ask: null, clue: null });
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
    expect(reveal.answer).toMatchObject({ name: answer.answer, lat: answer.lat, lon: answer.lon, countries: [] });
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

  it("scores distance alone with the speed bonus off, and keeps the clock", () => {
    const h = game(THREE, { mapKinds: ["city"], mapSpeedBonus: false });
    const answer = q(h);
    expect(h.last("a", "mapRound")!.deadline).toBe(h.now + 2000 + 30_000);
    h.tick(2000);
    pin(h, "a", answer.lat, answer.lon);
    h.tick(20_000);
    pin(h, "b", answer.lat, answer.lon);
    h.runToAlarm();
    expect(h.state.phase).toBe("mapReveal");
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.guesses.map((x) => [x.points, x.speed])).toEqual([[MAP.points, 0], [MAP.points, 0]]);
    expect(reveal.scores.find((x) => x.player === id(h, "c"))).toEqual({ player: id(h, "c"), points: 0 });
  });

  it("counts anywhere inside a country, and measures a miss to its border", () => {
    const h = game(THREE, { mapKinds: ["country"], mapContinents: ["southAmerica"] });
    const answer = q(h);
    const shape = shapeOf(answer.countries[0]!)!;
    h.tick(2000);
    // The middle of the country's largest piece may be sea for an odd-shaped one; walk in from the border instead.
    const edge = nearestOnCountry(shape, { lat: answer.lat, lon: answer.lon });
    const inside = insideCountry(shape, { lat: answer.lat, lon: answer.lon }) ? { lat: answer.lat, lon: answer.lon } : edge.at;
    pin(h, "a", inside.lat, inside.lon);
    pin(h, "b", 60, 100);
    h.runToAlarm();
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.answer.countries).toEqual(answer.countries);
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
    h.send("a", { type: "pickGame", game: "map" });
    h.start("a");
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

describe("difficulty", () => {
  it("lists only real places, none as both easy and hard", () => {
    for (const kind of MAP_KINDS) {
      const titles = new Set(questionsOf(kind).map((x) => x.title));
      const { easy, hard } = { easy: LEVEL_LISTS.easy[kind], hard: LEVEL_LISTS.hard[kind] };
      expect([...easy, ...hard].filter((t) => !titles.has(t))).toEqual([]);
      expect(easy.filter((t) => hard.includes(t))).toEqual([]);
      expect(new Set([...easy, ...hard]).size).toBe(easy.length + hard.length);
    }
  });

  it("has a fair share of every level in every kind, and counts the very small states as hard", () => {
    for (const kind of MAP_KINDS) {
      const all = questionsOf(kind);
      for (const level of [1, 2, 3]) expect(all.filter((x) => x.level === level).length / all.length).toBeGreaterThan(0.12);
    }
    expect(questionsOf("country").find((x) => x.title === "Nauru")!.level).toBe(3);
    expect(questionsOf("country").find((x) => x.title === "France")!.level).toBe(1);
    expect(questionsOf("city").find((x) => x.title === "Lima")!.level).toBe(2);
  });

  it("deals only the level asked for when there are enough places", () => {
    for (const [difficulty, level] of [["easy", 1], ["medium", 2], ["hard", 3]] as const) {
      const deck = dealQuestions(MAP.maxRounds, { kinds: MAP_KINDS, continents: MAP_CONTINENTS, difficulty }, createRng(4));
      expect(deck).toHaveLength(MAP.maxRounds);
      expect(deck.every((x) => x.level === level)).toBe(true);
    }
  });

  it("lets in the next levels rather than deal a short game", () => {
    // Oceania has only a few easy cities: an easy game of twenty takes medium ones too, and hard ones only if it must.
    const few = questionsOf("city").filter((x) => x.continents.includes("oceania"));
    expect(few.filter((x) => x.level === 1).length).toBeLessThan(MAP.maxRounds);
    const deck = dealQuestions(few.length, { kinds: ["city"], continents: ["oceania"], difficulty: "easy" }, createRng(4));
    expect(deck).toHaveLength(few.length);
    const some = dealQuestions(3, { kinds: ["city"], continents: ["oceania"], difficulty: "hard" }, createRng(4));
    expect(some.every((x) => x.level === 3)).toBe(true);
  });

  it("a game plays at the host's difficulty", () => {
    const h = game(THREE, { mapRounds: 6, mapDifficulty: "easy" });
    expect(g(h).deck).toHaveLength(6);
    expect(g(h).deck.every((x) => x.level === 1)).toBe(true);
  });
});

describe("preset decks", () => {
  const decks = Object.keys(DECKS) as (keyof typeof DECKS)[];

  it("name only real places, each once, with enough for the longest game", () => {
    const titles = allQuestions().map((x) => x.title);
    for (const d of decks) {
      expect(DECKS[d].filter((t) => !titles.includes(t))).toEqual([]);
      expect(new Set(DECKS[d]).size).toBe(DECKS[d].length);
      // A deck finds its places by name, so each name in it must be one question's alone (Singapore is a country and a city).
      expect(deckQuestions(d).length).toBe(DECKS[d].length);
      expect(DECKS[d].length).toBeGreaterThanOrEqual(MAP.maxRounds);
    }
    expect([...decks].sort()).toEqual(MAP_DECKS.filter((d) => d !== "none").sort());
  });

  it("a game with a deck deals from it alone, on the whole world, whatever kinds and continents were picked", () => {
    const h = game(THREE, { mapRounds: 10, mapDeck: "battles", mapKinds: ["city"], mapContinents: ["oceania"], mapDifficulty: "easy" });
    expect(g(h).deck).toHaveLength(10);
    expect(g(h).deck.every((x) => DECKS.battles.includes(x.title))).toBe(true);
    expect(g(h).view).toEqual(MAP_VIEWS.world);
    expect(g(h).scaleKm).toBe(MAP.worldScaleKm);
    // The host's own picks are back once the game is over.
    expect(h.last("a", "roomUpdate")!.settings).toMatchObject({ mapDeck: "battles", mapKinds: ["city"], mapContinents: ["oceania"] });
  });
});

describe("an answer that is any of several countries", () => {
  it("counts a pin inside any of them, and measures a miss to the nearest", () => {
    const h = game(THREE, { mapKinds: ["country"], mapPauseSeconds: 0 });
    const q0 = g(h).deck[0]!;
    q0.countries = ["France", "Japan"];
    q0.image = "/map/flags/fr.svg";
    h.send("a", { type: "updateSettings", settings: {} });
    pin(h, "a", 36.2, 138.2); // central Japan
    pin(h, "b", 46.5, 2.5); // central France
    pin(h, "c", 51.5, -0.1); // London: nearer France than Japan
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.answer.countries).toEqual(["France", "Japan"]);
    expect(reveal.prompt.image).toBe("/map/flags/fr.svg");
    const by = (n: string) => reveal.guesses.find((x) => x.player === id(h, n))!;
    expect(by("a").km).toBe(0);
    expect(by("b").km).toBe(0);
    expect(by("c").km).toBeGreaterThan(100);
    expect(by("c").km).toBeLessThan(250);
    expect(by("c").to.lon).toBeGreaterThan(-3);
    expect(by("c").to.lon).toBeLessThan(5);
  });
});

describe("closest wins", () => {
  it("scores one point for the closest pin only, and the earlier of two as close as each other", () => {
    const h = game(THREE, { mapKinds: ["city"], mapScoring: "closest", mapPauseSeconds: 0 });
    const a = q(h);
    pin(h, "a", a.lat + 3, a.lon);
    h.tick(2000);
    pin(h, "b", a.lat + 1, a.lon);
    pin(h, "c", a.lat - 8, a.lon);
    let reveal = h.last("a", "mapReveal")!;
    expect(reveal).toMatchObject({ scoring: "closest", winner: id(h, "b"), out: [], alive: null });
    expect(reveal.guesses.map((x) => [x.player, x.points, x.speed])).toEqual([[id(h, "b"), 1, 0], [id(h, "a"), 0, 0], [id(h, "c"), 0, 0]]);
    expect(reveal.scores[0]).toEqual({ player: id(h, "b"), points: 1 });
    // Two pins on the spot: the one that came in first wins.
    h.send("a", { type: "mapNext" });
    const b = q(h);
    pin(h, "c", b.lat, b.lon);
    h.tick(3000);
    pin(h, "a", b.lat, b.lon);
    pin(h, "b", 0, 0);
    reveal = h.last("a", "mapReveal")!;
    expect(reveal.winner).toBe(id(h, "c"));
    expect(reveal.scores.map((x) => x.points).sort()).toEqual([0, 1, 1]);
  });

  it("gives the round to nobody when nobody pins", () => {
    const h = game(THREE, { mapScoring: "closest" });
    h.runToAlarm();
    expect(h.last("a", "mapReveal")).toMatchObject({ winner: null, guesses: [] });
  });
});

describe("elimination", () => {
  const FOUR = ["a", "b", "c", "d"];
  /** Everyone still in pins; the listed player pins furthest. */
  function round(h: Harness, names: string[], worst: string): void {
    const x = q(h);
    for (const n of names) pin(h, n, n === worst ? -x.lat : x.lat + names.indexOf(n) * 0.5, n === worst ? (x.lon > 0 ? x.lon - 170 : x.lon + 170) : x.lon);
  }

  it("lasts until one player is left, whatever number of places was asked for", () => {
    const h = game(FOUR, { mapKinds: ["city"], mapElimination: true, mapRounds: 12, mapPauseSeconds: 0 });
    expect(g(h).deck).toHaveLength(3);
    expect(h.last("a", "mapRound")!.alive).toEqual(FOUR.map((n) => id(h, n)));
    round(h, FOUR, "d");
    let reveal = h.last("a", "mapReveal")!;
    expect(reveal).toMatchObject({ scoring: "elimination", out: [id(h, "d")], alive: ["a", "b", "c"].map((n) => id(h, n)), last: false });
    // Staying in scores a point; going out scores nothing.
    expect(Object.fromEntries(reveal.guesses.map((x) => [x.player, x.points]))).toEqual({ [id(h, "a")]: 1, [id(h, "b")]: 1, [id(h, "c")]: 1, [id(h, "d")]: 0 });
    h.send("a", { type: "mapNext" });
    // The round waits only for those still in; someone who is out can still pin, for nothing.
    const x = q(h);
    pin(h, "d", x.lat, x.lon);
    expect(h.state.phase).toBe("mapGuess");
    round(h, ["a", "b", "c"], "b");
    reveal = h.last("a", "mapReveal")!;
    expect(reveal.out).toEqual([id(h, "b")]);
    expect(reveal.guesses.find((y) => y.player === id(h, "d"))).toMatchObject({ km: 0, points: 0 });
    h.send("a", { type: "mapNext" });
    round(h, ["a", "c"], "c");
    reveal = h.last("a", "mapReveal")!;
    expect(reveal).toMatchObject({ out: [id(h, "c")], alive: [id(h, "a")], last: true });
    h.send("a", { type: "mapNext" });
    expect(h.state.phase).toBe("results");
    expect(h.last("a", "mapResults")!.scores.map((s) => [s.player, s.points])).toEqual([[id(h, "a"), 3], [id(h, "c"), 2], [id(h, "b"), 1], [id(h, "d"), 0]]);
  });

  it("puts out anyone still in who doesn't pin, and of two pins as far off as each other, the later", () => {
    const h = game(FOUR, { mapKinds: ["city"], mapElimination: true, mapPauseSeconds: 0 });
    const x = q(h);
    pin(h, "a", x.lat, x.lon);
    pin(h, "b", x.lat, x.lon);
    h.runToAlarm();
    expect(h.last("a", "mapReveal")!.out).toEqual([id(h, "c"), id(h, "d")]);
    h.send("a", { type: "mapNext" });
    const y = q(h);
    pin(h, "b", y.lat, y.lon);
    h.tick(1500);
    pin(h, "a", y.lat, y.lon);
    expect(h.last("a", "mapReveal")).toMatchObject({ out: [id(h, "a")], alive: [id(h, "b")], last: true });
  });

  it("puts nobody out of a round nobody pinned in, and ends when a leaver leaves one player", () => {
    const h = game(FOUR, { mapElimination: true });
    h.runToAlarm();
    expect(h.last("a", "mapReveal")).toMatchObject({ out: [], last: false });
    h.send("b", { type: "leave" });
    h.send("c", { type: "leave" });
    h.send("d", { type: "leave" });
    h.send("a", { type: "mapNext" });
    expect(h.state.phase).toBe("results");
  });

  it("is switched off with fewer than three players, and switches the other scoring modes off", () => {
    const two = game(["a", "b"], { mapElimination: true, mapRounds: 4 });
    expect(g(two).alive).toBeNull();
    expect(g(two).deck).toHaveLength(4);
    const h = game(FOUR, { mapElimination: true, mapScoring: "closest", mapHints: true });
    expect(g(h)).toMatchObject({ closest: false, clue: 0, speedBonus: false });
    expect(h.last("a", "roomUpdate")!.settings).toMatchObject({ mapElimination: true, mapScoring: "distance", mapHints: false, mapSpeedBonus: false });
  });
});

describe("hints over time", () => {
  it("shows three clues as the clock runs, never the name early, and multiplies a pin by its clue", () => {
    const h = game(THREE, { mapKinds: ["city"], mapHints: true });
    const x = q(h);
    const first = h.last("a", "mapRound")!;
    expect(first.prompt.clue).toEqual({ stage: 1, of: 3, worth: 3 });
    expect(first.prompt.title).toMatch(/^A city in /);
    expect(first.clueAt).toBe(first.openAt + 10_000);
    expect(JSON.stringify(h.inbox.get("a"))).not.toContain(x.title);
    // The pause before the map opens is part of the first clue.
    h.tick(2000 + 4000);
    pin(h, "a", x.lat, x.lon);
    h.runToAlarm();
    const second = h.last("b", "mapRound")!;
    expect(second.prompt).toMatchObject({ title: `A city in ${x.where}`, clue: { stage: 2, of: 3, worth: 2 } });
    expect(second.clueAt).toBe(first.openAt + 20_000);
    pin(h, "b", x.lat, x.lon);
    h.runToAlarm();
    const third = h.last("c", "mapRound")!;
    expect(third.prompt).toMatchObject({ title: x.title, clue: { stage: 3, of: 3, worth: 1 } });
    expect(third.clueAt).toBeNull();
    pin(h, "c", x.lat, x.lon);
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.prompt).toMatchObject({ title: x.title, clue: null });
    // On the spot each time: the same distance points, times 3, 2 and 1. No bonus for speed.
    expect(reveal.guesses.map((y) => [y.player, y.points, y.clue, y.speed])).toEqual([[id(h, "a"), 3 * MAP.points, 1, 0], [id(h, "b"), 2 * MAP.points, 2, 0], [id(h, "c"), MAP.points, 3, 0]]);
    // The next place starts again from its first clue.
    h.send("a", { type: "mapNext" });
    expect(h.last("a", "mapRound")!.prompt.clue).toEqual({ stage: 1, of: 3, worth: 3 });
  });

  it("writes clues for every kind that end with the question itself and don't name the answer before then", () => {
    for (const kind of MAP_KINDS) {
      for (const x of questionsOf(kind)) {
        const clues = cluesOf(x);
        expect(clues).toHaveLength(MAP.clueWorth.length);
        expect(clues[2]).toEqual({ title: x.shown ?? x.title, detail: x.detail, image: x.image });
        const opening = `${clues[0]!.title} ${clues[0]!.detail ?? ""}`;
        const early = `${opening} ${clues[1]!.title} ${clues[1]!.detail ?? ""}`;
        // A spot's second clue names its country, which is the clue (and a few cities share their country's name: Tunis, Mexico City).
        if (x.title.length > 3) expect(x.countries.length > 0 ? early : opening, `${kind}: ${x.title}`).not.toContain(x.title);
        if (x.countries.length > 0) for (const c of x.countries) expect(early, `${kind}: ${x.title}`).not.toContain(countryOf(c)!.name);
        expect(clues[0]!.image).toBeNull();
        expect(clues[1]!.image).toBeNull();
      }
    }
    const byTitle = (kind: MapKind, title: string) => cluesOf(questionsOf(kind).find((x) => x.title === title)!).slice(0, 2);
    expect(byTitle("country", "Madagascar")).toEqual([{ title: "A country in Africa", detail: null, image: null }, { title: "A country in Africa", detail: "Its name starts with M", image: null }]);
    expect(byTitle("flag", "France")[1]).toEqual({ title: "The flag of a country in Europe", detail: "Its name starts with F", image: null });
    expect(byTitle("person", "Frida Kahlo")[1]).toMatchObject({ title: "Someone born in North America", detail: questionsOf("person").find((x) => x.title === "Frida Kahlo")!.detail });
    expect(byTitle("building", "Taj Mahal")).toMatchObject([{ title: "A building or landmark in Asia" }, { title: "A building or landmark in India" }]);
    expect(byTitle("capital", "The capital of France")).toEqual([{ title: "A capital city in Europe", detail: "Pin the city", image: null }, { title: "A capital city in Europe", detail: "Its name starts with P", image: null }]);
    expect(byTitle("capital", "Canberra")).toEqual([{ title: "A country in Oceania", detail: "Pin the country", image: null }, { title: "A country in Oceania", detail: "Its name starts with A", image: null }]);
    expect(byTitle("animal", "Giant panda")).toEqual([{ title: "An animal that lives in Asia", detail: null, image: null }, { title: "An animal that lives in Asia", detail: "Bear", image: null }]);
  });
});

describe("teams", () => {
  const SIX = ["a", "b", "c", "d", "e", "f"];
  type TeamSettings = Parameters<typeof game>[1];
  /** A team game with the pause off, and the two teams as lists of connection names. */
  function teamGame(settings: TeamSettings, names = SIX): { h: Harness; teams: string[][] } {
    const h = game(names, { mapKinds: ["city"], mapPauseSeconds: 0, ...settings });
    const nameOf = new Map(names.map((n) => [id(h, n), n]));
    return { h, teams: g(h).teams!.map((t) => t.map((p) => nameOf.get(p)!)) };
  }
  /** Pins `north` degrees north of the answer. */
  const off = (h: Harness, n: string, north: number): void => pin(h, n, q(h).lat + north, q(h).lon);
  const ptsAt = (h: Harness, north: number): number => mapPoints(distanceKm({ lat: q(h).lat + north, lon: q(h).lon }, q(h)), g(h).scaleKm, 0, 30_000).distance;

  it("deals the same teams for the same players and seed, evenly, and differently for another seed", () => {
    const ids = ["p1", "p2", "p3", "p4", "p5", "p6", "p7"];
    expect(dealTeams(ids, 2, 5)).toEqual(dealTeams([...ids].reverse(), 2, 5));
    expect(dealTeams(ids, 2, 5).map((t) => t.length).sort()).toEqual([3, 4]);
    expect(dealTeams(ids, 3, 5).map((t) => t.length).sort()).toEqual([2, 2, 3]);
    expect([...dealTeams(ids, 3, 5).flat()].sort()).toEqual(ids);
    // Never a team of one: four players can't make three teams.
    expect(dealTeams(ids.slice(0, 4), 4, 1).map((t) => t.length)).toEqual([2, 2]);
    expect(new Set([0, 1, 2, 3, 4, 5].map((seed) => JSON.stringify(dealTeams(ids, 2, seed)))).size).toBeGreaterThan(1);
  });

  it("plays the teams the setup screen showed, and tells every device who is on which", () => {
    const { h } = teamGame({ mapTeams: "nearest", mapTeamCount: 3, mapTeamSeed: 7 });
    const dealt = dealTeams(SIX.map((n) => id(h, n)), 3, 7);
    expect(g(h).teams).toEqual(dealt);
    expect(h.last("f", "mapRound")!.teams).toEqual(dealt);
  });

  it("nearest: a team scores its closest pin, and every member has the team's score", () => {
    const { h, teams } = teamGame({ mapTeams: "nearest", mapSpeedBonus: false });
    const [red, blue] = teams as [string[], string[]];
    off(h, red[0]!, 6);
    off(h, red[1]!, 1);
    off(h, red[2]!, 9);
    off(h, blue[0]!, 3);
    off(h, blue[1]!, 4);
    off(h, blue[2]!, 12);
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.teamRound).toEqual([{ team: 0, points: ptsAt(h, 1), pin: id(h, red[1]!) }, { team: 1, points: ptsAt(h, 3), pin: id(h, blue[0]!) }]);
    expect(reveal.teamScores).toEqual([{ team: 0, points: ptsAt(h, 1) }, { team: 1, points: ptsAt(h, 3) }]);
    for (const n of red) expect(reveal.scores.find((s) => s.player === id(h, n))!.points).toBe(ptsAt(h, 1));
    for (const n of blue) expect(reveal.scores.find((s) => s.player === id(h, n))!.points).toBe(ptsAt(h, 3));
    // The totals add up over rounds.
    h.send("a", { type: "mapNext" });
    off(h, red[0]!, 20);
    h.runToAlarm();
    expect(h.last("a", "mapReveal")!.teamScores).toEqual([{ team: 0, points: ptsAt(h, 1) + ptsAt(h, 20) }, { team: 1, points: ptsAt(h, 3) }]);
  });

  it("average: a team scores the average of its members' points, counting a member with no pin as nothing", () => {
    const { h, teams } = teamGame({ mapTeams: "average", mapSpeedBonus: false, mapScoring: "closest" });
    // An average needs every pin to score, so closest wins is off with it.
    expect(g(h).closest).toBe(false);
    const [red, blue] = teams as [string[], string[]];
    off(h, red[0]!, 0);
    off(h, red[1]!, 0);
    off(h, blue[0]!, 0);
    off(h, blue[1]!, 5);
    off(h, blue[2]!, 5);
    h.runToAlarm();
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.teamRound).toEqual([{ team: 0, points: Math.round((2 * MAP.points) / 3), pin: null }, { team: 1, points: Math.round((MAP.points + 2 * ptsAt(h, 5)) / 3), pin: null }]);
  });

  it("vote: each team sees only its own pins, votes, and scores the pin with most votes", () => {
    const { h, teams } = teamGame({ mapTeams: "vote" });
    expect(g(h).speedBonus).toBe(false);
    const [red, blue] = teams as [string[], string[]];
    off(h, red[0]!, 1);
    off(h, red[1]!, 8);
    off(h, red[2]!, 9);
    off(h, blue[0]!, 2);
    off(h, blue[1]!, 7);
    off(h, blue[2]!, 3);
    expect(h.state.phase).toBe("mapTeamVote");
    const vote = h.last(red[0]!, "mapTeamVote")!;
    expect(vote.deadline).toBe(h.now + MAP.teamVoteSeconds * 1000);
    expect(vote.pins.map((p) => p.player).sort()).toEqual(red.map((n) => id(h, n)).sort());
    expect(h.last(blue[0]!, "mapTeamVote")!.pins.map((p) => p.player).sort()).toEqual(blue.map((n) => id(h, n)).sort());
    expect(vote.voters).toHaveLength(6);
    expect(JSON.stringify(vote)).not.toContain(`"answer"`);
    // A vote for the other team's pin is refused.
    h.send(red[0]!, { type: "mapPick", round: 0, player: id(h, blue[0]!) });
    expect(h.last(red[0]!, "error")).toMatchObject({ code: "notAllowed" });
    // Red talks itself out of its best pin; blue is split and its earliest pin of the level ones counts.
    h.send(red[0]!, { type: "mapPick", round: 0, player: id(h, red[1]!) });
    h.send(red[1]!, { type: "mapPick", round: 0, player: id(h, red[1]!) });
    h.send(red[2]!, { type: "mapPick", round: 0, player: id(h, red[0]!) });
    expect(h.last(blue[0]!, "mapTeamVote")).toMatchObject({ voted: red.map((n) => id(h, n)), mine: null });
    h.send(blue[0]!, { type: "mapPick", round: 0, player: id(h, blue[1]!) });
    h.send(blue[1]!, { type: "mapPick", round: 0, player: id(h, blue[2]!) });
    expect(h.state.phase).toBe("mapTeamVote");
    h.send(blue[2]!, { type: "mapPick", round: 0, player: id(h, blue[0]!) });
    expect(h.state.phase).toBe("mapReveal");
    expect(h.last("a", "mapReveal")!.teamRound).toEqual([{ team: 0, points: ptsAt(h, 8), pin: id(h, red[1]!) }, { team: 1, points: ptsAt(h, 2), pin: id(h, blue[0]!) }]);
  });

  it("vote: there is nothing to vote on with one pin a team, and the vote closes when time runs out", () => {
    const { h, teams } = teamGame({ mapTeams: "vote" });
    const [red, blue] = teams as [string[], string[]];
    off(h, red[0]!, 1);
    off(h, blue[0]!, 2);
    h.runToAlarm();
    expect(h.state.phase).toBe("mapReveal");
    expect(h.last("a", "mapReveal")!.teamRound!.map((r) => r.pin)).toEqual([id(h, red[0]!), id(h, blue[0]!)]);
    h.send("a", { type: "mapNext" });
    // Only red has a choice to make; nobody votes, so its earliest pin counts.
    off(h, red[1]!, 9);
    h.tick(1000);
    off(h, red[0]!, 1);
    off(h, blue[0]!, 2);
    h.runToAlarm();
    expect(h.state.phase).toBe("mapTeamVote");
    expect(h.last("a", "mapTeamVote")!.voters.sort()).toEqual(red.map((n) => id(h, n)).sort());
    h.runToAlarm();
    expect(h.state.phase).toBe("mapReveal");
    expect(h.last("a", "mapReveal")!.teamRound![0]!.pin).toBe(id(h, red[1]!));
  });

  it("with closest wins, the team whose counting pin is closest takes the round", () => {
    const { h, teams } = teamGame({ mapTeams: "nearest", mapScoring: "closest" });
    const [red, blue] = teams as [string[], string[]];
    off(h, red[0]!, 4);
    off(h, blue[0]!, 2);
    off(h, blue[1]!, 6);
    h.runToAlarm();
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal).toMatchObject({ scoring: "closest", winner: id(h, blue[0]!) });
    expect(reveal.teamRound).toEqual([{ team: 0, points: 0, pin: id(h, red[0]!) }, { team: 1, points: 1, pin: id(h, blue[0]!) }]);
    expect(reveal.teamScores).toEqual([{ team: 1, points: 1 }, { team: 0, points: 0 }]);
  });

  it("needs four players, switches elimination off, and puts a late joiner on the smaller team", () => {
    const three = game(THREE, { mapTeams: "nearest" });
    expect(g(three).teams).toBeNull();
    expect(h3(three)).toBe("off");
    const { h } = teamGame({ mapTeams: "nearest", mapElimination: true }, ["a", "b", "c", "d", "e"]);
    expect(g(h).alive).toBeNull();
    expect(g(h).teams!.map((t) => t.length).sort()).toEqual([2, 3]);
    h.join("late", "Late");
    h.runToAlarm();
    h.send("a", { type: "mapNext" });
    expect(g(h).teams!.map((t) => t.length)).toEqual([3, 3]);
    expect(g(h).teams!.flat()).toContain(id(h, "late"));
    // The results name the teams.
    h.state.phase = "mapReveal";
    g(h).round = g(h).deck.length - 1;
    h.send("a", { type: "mapNext" });
    expect(h.last("a", "mapResults")).toMatchObject({ teams: g(h).teams, teamScores: [{ team: 0, points: 0 }, { team: 1, points: 0 }] });
  });
  const h3 = (h: Harness): string => h.last("a", "roomUpdate")!.settings.mapTeams;
});

describe("bets", () => {
  /** Ann on the answer, Ben a little off, Cal a long way off. */
  const pinAll = (h: Harness): void => {
    pin(h, "a", q(h).lat, q(h).lon);
    pin(h, "b", Math.max(-50, Math.min(70, q(h).lat + 12)), q(h).lon);
    pin(h, "c", Math.max(-50, Math.min(70, q(h).lat - 35)), q(h).lon > 0 ? q(h).lon - 90 : q(h).lon + 90);
  };

  it("show every pin once they are in, with no answer, and take one bet each on a pin that was dropped", () => {
    const h = game(THREE, { mapBets: true });
    expect(g(h).bets).toBe(true);
    pinAll(h);
    expect(h.state.phase).toBe("mapBet");
    const b = h.last("b", "mapBets")!;
    expect(b.pins.map((p) => p.player).sort()).toEqual(THREE.map((n) => id(h, n)).sort());
    expect(b).toMatchObject({ done: [], mine: null });
    expect(h.last("a", "phase")).toMatchObject({ deadline: h.now + MAP.betSeconds * 1000 });
    expect(h.messages("a", "mapReveal")).toHaveLength(0);
    h.send("b", { type: "mapBet", round: 0, player: id(h, "a") });
    expect(h.last("b", "mapBets")).toMatchObject({ done: [id(h, "b")], mine: id(h, "a") });
    h.send("b", { type: "mapBet", round: 0, player: id(h, "c") });
    expect(h.last("b", "error")).toMatchObject({ code: "notAllowed" });
  });

  it("pay those who backed the closest pin, on top of their own pin's points", () => {
    const h = game(THREE, { mapBets: true });
    pinAll(h);
    const before = { a: g(h).guesses[id(h, "a")]!.points, b: g(h).guesses[id(h, "b")]!.points };
    h.send("a", { type: "mapBet", round: 0, player: id(h, "a") });
    h.send("b", { type: "mapBet", round: 0, player: id(h, "a") });
    h.send("c", { type: "mapBet", round: 0, player: id(h, "b") });
    expect(h.state.phase).toBe("mapReveal");
    const r = h.last("c", "mapReveal")!;
    expect(r.bets).toEqual(expect.arrayContaining([
      { player: id(h, "a"), on: id(h, "a"), points: MAP.betPoints },
      { player: id(h, "b"), on: id(h, "a"), points: MAP.betPoints },
      { player: id(h, "c"), on: id(h, "b"), points: 0 },
    ]));
    expect(g(h).scores[id(h, "a")]).toBe(before.a + MAP.betPoints);
    expect(g(h).scores[id(h, "b")]).toBe(before.b + MAP.betPoints);
  });

  it("are worth a round's point with closest wins, close when time runs out, and are skipped with only one pin", () => {
    const h = game(THREE, { mapBets: true, mapScoring: "closest" });
    pinAll(h);
    h.send("c", { type: "mapBet", round: 0, player: id(h, "a") });
    h.runToAlarm();
    expect(h.state.phase).toBe("mapReveal");
    expect(g(h).scores[id(h, "c")]).toBe(MAP.roundPoint);
    expect(h.last("a", "mapReveal")!.bets).toEqual([{ player: id(h, "c"), on: id(h, "a"), points: MAP.roundPoint }]);
    h.send("a", { type: "mapNext" });
    pin(h, "a", 0, 0);
    h.runToAlarm();
    expect(h.state.phase).toBe("mapReveal");
  });

  it("are off without them, and a leaver's bet goes with them", () => {
    const off = game(THREE);
    pinAll(off);
    expect(off.state.phase).toBe("mapReveal");
    expect(off.last("a", "mapReveal")!.bets).toBeNull();
    const h = game(THREE, { mapBets: true });
    pinAll(h);
    h.send("a", { type: "mapBet", round: 0, player: id(h, "b") });
    h.send("b", { type: "mapBet", round: 0, player: id(h, "b") });
    h.send("c", { type: "leave" });
    expect(h.state.phase).toBe("mapReveal");
  });

  it("are placed by bots", () => {
    const h = new Harness(4);
    h.join("me");
    for (let i = 0; i < 3; i++) h.send("me", { type: "addBot" });
    h.send("me", { type: "updateSettings", settings: { mapRounds: 3, mapBets: true } });
    h.send("me", { type: "pickGame", game: "map" });
    h.start("me");
    pin(h, "me", q(h).lat, q(h).lon);
    for (let i = 0; i < 20 && h.state.phase === "mapGuess"; i++) h.runToAlarm();
    expect(h.state.phase).toBe("mapBet");
    h.send("me", { type: "mapBet", round: 0, player: id(h, "me") });
    for (let i = 0; i < 20 && h.state.phase === "mapBet"; i++) h.runToAlarm();
    expect(h.state.phase).toBe("mapReveal");
    expect(h.last("me", "mapReveal")!.bets).toHaveLength(4);
  });
});

describe("zooming in on a country", () => {
  const zooms = Object.entries(ZOOM_COUNTRIES) as [MapZoom, NonNullable<(typeof ZOOM_COUNTRIES)[MapZoom]>][];

  it("has an outline for every region asked for, each once, inside its country's opening map", () => {
    expect(zooms.map(([z]) => z).sort()).toEqual(["australia", "canada", "china", "russia", "unitedStates"]);
    for (const [, zoom] of zooms) {
      const { ask, clue, regions } = regionsOf(zoom.id);
      expect(ask).toMatch(/^Where is this /);
      expect(clue.length).toBeGreaterThan(5);
      expect(regions.length, zoom.id).toBeGreaterThanOrEqual(8);
      expect(new Set(regions.map((r) => r.name)).size).toBe(regions.length);
      expect(new Set(regions.map((r) => r.shown)).size).toBe(regions.length);
      const drawn = new Set(regionShapes(zoom.id).map((x) => x.name));
      expect(regions.filter((r) => !drawn.has(r.name)).map((r) => r.name)).toEqual([]);
      expect(shapeOf(zoom.atlas), zoom.atlas).toBeDefined();
    }
    expect(regionsOf("us").regions).toHaveLength(50);
    expect(regionsOf("ca").regions).toHaveLength(13);
    expect(regionsOf("cn").regions.find((r) => r.name === "cn:Xizang")!.shown).toBe("Tibet");
    // Disputed, so neither drawn nor asked for.
    expect(regionShapes("ru").some((x) => /Crimea|Sevastopol/.test(x.name))).toBe(false);
  });

  it("puts every place of a country's own list inside that country", () => {
    const off: string[] = [];
    for (const [, zoom] of zooms) {
      const shape = shapeOf(zoom.atlas)!;
      const lists = ZOOM_PLACES[zoom.id]!;
      const all = [...lists.city, ...lists.building, ...lists.nature];
      expect(new Set(all.map((x) => x[0])).size, zoom.id).toBe(all.length);
      for (const x of all) {
        expect(x[1], x[0]).toBe(zoom.atlas);
        const at = { lat: x[2], lon: x[3] };
        if (!insideCountry(shape, at) && nearestOnCountry(shape, at).km > MAP.freeKm) off.push(`${x[0]}: ${Math.round(nearestOnCountry(shape, at).km)} km outside ${zoom.atlas}`);
      }
    }
    expect(off).toEqual([]);
  });

  it("has enough of each country's own kinds for the longest game, with no place listed twice", () => {
    for (const [, zoom] of zooms) {
      const all = ZOOM_KINDS.flatMap((k) => zoomQuestionsOf(zoom, k));
      expect(new Set(all.map((x) => `${x.kind}:${x.title}`)).size, zoom.id).toBe(all.length);
      expect(all.length, zoom.id).toBeGreaterThanOrEqual(60);
      expect(zoomQuestionsOf(zoom, "city").length, zoom.id).toBeGreaterThanOrEqual(MAP.maxRounds);
      for (const k of ["person", "food", "animal", "flag", "capital"] as const) expect(zoomQuestionsOf(zoom, k)).toEqual([]);
      for (const level of [1, 2, 3]) expect(all.some((x) => x.level === level), `${zoom.id} level ${level}`).toBe(true);
    }
    // The world's places in the country are there too, without the country's name after them.
    const us = ZOOM_COUNTRIES.unitedStates!;
    expect(zoomQuestionsOf(us, "city").find((x) => x.title === "Chicago")).toMatchObject({ answer: "Chicago", level: 1, local: "A city in the United States" });
    expect(zoomQuestionsOf(us, "building").some((x) => x.title === "Statue of Liberty")).toBe(true);
    expect(zoomQuestionsOf(us, "event").some((x) => x.title === "The Boston Tea Party")).toBe(true);
  });

  it("plays on the country's own map and scale, with only places inside it", () => {
    const h = game(THREE, { mapZoom: "canada", mapRounds: 20, mapContinents: ["africa"], mapDeck: "sport" });
    const zoom = ZOOM_COUNTRIES.canada!;
    expect(g(h).view).toEqual(zoom.view);
    expect(g(h).scaleKm).toBe(zoom.scaleKm);
    expect(h.last("a", "mapRound")!.view).toEqual(zoom.view);
    expect(g(h).deck).toHaveLength(20);
    // A preset deck is of the whole world, so a country zoom switches it off.
    expect(h.last("a", "roomUpdate")!.settings).toMatchObject({ mapZoom: "canada", mapDeck: "none" });
    const canada = shapeOf("Canada")!;
    for (const x of g(h).deck) {
      expect(ZOOM_KINDS).toContain(x.kind);
      const inside = x.countries.length > 0 ? x.countries.every((c) => c.startsWith("ca:")) : insideCountry(canada, x) || nearestOnCountry(canada, x).km <= MAP.freeKm;
      expect(inside, x.title).toBe(true);
    }
    expect(g(h).deck.filter((x) => x.kind === "country").length).toBeGreaterThan(0);
  });

  it("asks for a state by name, scores it like a country, and says what it is", () => {
    const h = game(THREE, { mapZoom: "unitedStates", mapKinds: ["country", "flag"], mapPauseSeconds: 0, mapSpeedBonus: false });
    const x = q(h);
    expect(x.kind).toBe("country");
    expect(x.countries[0]).toMatch(/^us:/);
    expect(h.last("a", "mapRound")!.prompt).toEqual({ kind: "country", title: x.title, detail: null, image: null, ask: "Where is this state?", clue: null });
    pin(h, "a", x.lat, x.lon);
    pin(h, "b", 64, -150); // Alaska, or a long way from anywhere else
    pin(h, "c", 20, -156); // Hawaii
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.answer).toMatchObject({ name: x.title, countries: x.countries });
    expect(reveal.guesses.find((y) => y.player === id(h, "a"))).toMatchObject({ km: 0, points: MAP.points });
    expect(reveal.guesses.filter((y) => y.km === 0).length).toBeLessThanOrEqual(2);
  });

  it("uses every kind the country has when the host picked none of them, and plays a continent zoom on that continent", () => {
    const none = dealQuestions(20, { kinds: ["person", "flag"], continents: MAP_CONTINENTS, zoom: "australia" }, createRng(3));
    expect(none).toHaveLength(20);
    expect(new Set(none.map((x) => x.kind)).size).toBeGreaterThan(2);
    const h = game(THREE, { mapZoom: "europe", mapContinents: ["asia"], mapRounds: 10 });
    expect(g(h).view).toEqual(MAP_VIEWS.europe);
    expect(g(h).scaleKm).toBe(MAP.scaleKm.europe);
    expect(g(h).deck.every((x) => x.continents.includes("europe"))).toBe(true);
  });

  it("plays no preset deck zoomed in on a continent: the decks are of the whole world", () => {
    for (const deck of ["ancient", "battles", "science"] as const) {
      const h = game(THREE, { mapZoom: "europe", mapDeck: deck, mapRounds: 10 });
      expect(g(h).view).toEqual(MAP_VIEWS.europe);
      expect(g(h).deck).toHaveLength(10);
      expect(g(h).deck.filter((x) => !x.continents.includes("europe")).map((x) => x.title), deck).toEqual([]);
    }
    const dealt = dealQuestions(20, { kinds: MAP_KINDS, continents: ["africa"], deck: "arts", zoom: "africa" }, createRng(5));
    expect(dealt.filter((x) => !x.continents.includes("africa")).map((x) => x.title)).toEqual([]);
  });

  it("asks, in a game on one continent, only for what is on that continent's map", () => {
    const inView = (box: (typeof MAP_VIEWS)[MapContinent], lat: number, lon: number): boolean => lon >= box.west && lon <= box.east && lat >= box.south && lat <= box.north;
    const off: string[] = [];
    for (const c of MAP_CONTINENTS) {
      const box = MAP_VIEWS[c];
      for (const x of dealQuestions(5000, { kinds: MAP_KINDS, continents: [c] }, createRng(1))) {
        if (x.countries.length === 0) {
          if (!inView(box, x.lat, x.lon)) off.push(`${c}: ${x.title} is off the map`);
          continue;
        }
        // Most of the countries that count are on this continent (all of them, for a flag), and one at least can be seen.
        const here = x.countries.filter((n) => countryOf(n)!.continents.includes(c));
        if (here.length * 2 < x.countries.length || (x.kind === "flag" && here.length < x.countries.length)) off.push(`${c}: ${x.title} is mostly elsewhere (${x.answer})`);
        const seen = here.some((n) => {
          const m = mainBox(shapeOf(n)!);
          return m.west <= box.east && m.east >= box.west && m.south <= box.north && m.north >= box.south;
        });
        if (!seen) off.push(`${c}: none of ${x.answer} is on the map`);
      }
    }
    expect(off).toEqual([]);
    // Past the date line, where the map ends, so not asked for in a game on Oceania alone; on the world they are.
    const oceania = dealQuestions(5000, { kinds: MAP_KINDS, continents: ["oceania"] }, createRng(1));
    const world = dealQuestions(5000, { kinds: MAP_KINDS, continents: MAP_CONTINENTS }, createRng(1));
    for (const far of ["Kiribati", "Samoa", "Tonga"]) {
      expect(oceania.filter((x) => x.answer.includes(far) && x.countries.length <= 1).map((x) => x.title), far).toEqual([]);
      expect(world.some((x) => x.kind === "country" && x.title === far), far).toBe(true);
    }
    // Kava is Fiji's and Vanuatu's as well, which are on the map.
    expect(oceania.some((x) => x.title === "Kava")).toBe(true);
    // A flag two countries fly is, on one's continent, that country's.
    const romania = dealQuestions(5000, { kinds: ["flag"], continents: ["europe"] }, createRng(1)).find((x) => x.countries.includes("Romania"))!;
    expect(romania).toMatchObject({ countries: ["Romania"], answer: "Romania", continents: ["europe"] });
    expect(questionsOf("animal").find((x) => x.title === "Snow leopard")!.continents).toEqual(["asia"]);
  });

  it("gives clues that fit a game inside one country", () => {
    const us = ZOOM_COUNTRIES.unitedStates!;
    const texas = zoomQuestionsOf(us, "country").find((x) => x.title === "Texas")!;
    expect(cluesOf(texas)).toEqual([{ title: "A state of the United States", detail: null, image: null }, { title: "A state of the United States", detail: "Its name starts with T", image: null }, { title: "Texas", detail: null, image: null }]);
    const banff = zoomQuestionsOf(ZOOM_COUNTRIES.canada!, "city").find((x) => x.title === "Banff")!;
    expect(cluesOf(banff).map((c) => [c.title, c.detail])).toEqual([["A city in Canada", null], ["A city in Canada", "Its name starts with B"], ["Banff", null]]);
  });
});

describe("the streets of a city", () => {
  const cities = Object.entries(ZOOM_CITIES) as [MapZoom, NonNullable<(typeof ZOOM_CITIES)[MapZoom]>][];

  it("has enough streets of every difficulty for the longest game, each once, on the city's map", () => {
    expect(cities.map(([z]) => z).sort()).toEqual(["brandon", "winnipeg"]);
    for (const [, city] of cities) {
      const all = streetQuestionsOf(city);
      expect(new Set(all.map((x) => x.title)).size, city.id).toBe(all.length);
      for (const level of [1, 2, 3]) expect(all.filter((x) => x.level === level).length, `${city.id} level ${level}`).toBeGreaterThanOrEqual(MAP.maxRounds);
      for (const x of all) {
        expect(x).toMatchObject({ kind: "street", answer: x.title, countries: [`${city.id}:${x.title}`], local: `A street in ${city.name}` });
        // Its middle is on the street, and on the map the game opens on.
        expect(nearestOnCountry(streetShapeOf(x.countries[0]!)!, x).km, x.title).toBeLessThan(0.01);
        expect(x.lon >= city.view.west - 0.02 && x.lon <= city.view.east + 0.02 && x.lat >= city.view.south - 0.02 && x.lat <= city.view.north + 0.02, x.title).toBe(true);
      }
    }
    const wpg = streetQuestionsOf(ZOOM_CITIES.winnipeg!);
    expect(wpg.find((x) => x.title === "Portage Avenue")?.level).toBe(1);
    expect(streetQuestionsOf(ZOOM_CITIES.brandon!).find((x) => x.title === "18th Street")?.level).toBe(1);
    // Numbered highways aren't street names anyone is asked for.
    expect(wpg.filter((x) => /^(Provincial|Highway|Road \d)/.test(x.title)).map((x) => x.title)).toEqual([]);
  });

  it("plays on the city's own map and scale, asking only for its streets", () => {
    const h = game(THREE, { mapZoom: "winnipeg", mapRounds: 20, mapKinds: ["flag"], mapContinents: ["asia"], mapDeck: "sport", mapBorders: false });
    const city = ZOOM_CITIES.winnipeg!;
    expect(g(h)).toMatchObject({ view: city.view, scaleKm: city.scaleKm, freeKm: city.freeKm });
    expect(g(h).deck).toHaveLength(20);
    expect(g(h).deck.every((x) => x.kind === "street" && x.countries[0]!.startsWith("wpg:"))).toBe(true);
    expect(h.last("a", "roomUpdate")!.settings).toMatchObject({ mapZoom: "winnipeg", mapDeck: "none" });
    expect(h.last("a", "mapRound")!.prompt).toMatchObject({ kind: "street", title: q(h).title, ask: null });
    // Easy is the main roads.
    const easy = game(THREE, { mapZoom: "brandon", mapRounds: 10, mapDifficulty: "easy" });
    expect(g(easy).deck.every((x) => x.level === 1)).toBe(true);
  });

  it("scores a pin by how far it is from the nearest stretch of the street, in metres", () => {
    const h = game(THREE, { mapZoom: "brandon", mapPauseSeconds: 0, mapSpeedBonus: false });
    const x = q(h);
    const street = streetShapeOf(x.countries[0]!)!;
    pin(h, "a", x.lat, x.lon);
    pin(h, "b", x.lat + 0.004, x.lon); // about 450 m north of its middle
    pin(h, "c", x.lat + 0.03, x.lon + 0.03); // a few kilometres off
    const reveal = h.last("a", "mapReveal")!;
    expect(reveal.answer).toMatchObject({ name: x.title, countries: x.countries });
    const of = (n: string) => reveal.guesses.find((y) => y.player === id(h, n))!;
    expect(of("a")).toMatchObject({ km: 0, points: MAP.points });
    const b = nearestOnCountry(street, { lat: x.lat + 0.004, lon: x.lon });
    expect(of("b").km).toBe(b.km <= 0.03 ? 0 : Math.round(b.km * 100) / 100);
    expect(of("b").km).toBeLessThan(0.5);
    // Measured to the street, not to the middle of it.
    expect(nearestOnCountry(street, of("b").to).km).toBeLessThan(0.001);
    expect(of("b").points).toBe(mapPoints(b.km, ZOOM_CITIES.brandon!.scaleKm, 0, 1, 0.03).distance);
    expect(of("c").points).toBeLessThan(of("b").points);
    expect(of("c").km).toBeGreaterThan(1);
  });

  it("gives clues that fit a city's game, and keeps its bots in town", () => {
    const portage = streetQuestionsOf(ZOOM_CITIES.winnipeg!).find((x) => x.title === "Portage Avenue")!;
    expect(cluesOf(portage).map((c) => [c.title, c.detail])).toEqual([["A street in Winnipeg", null], ["A street in Winnipeg", "Its name starts with P"], ["Portage Avenue", null]]);
    const h = game(THREE, { mapZoom: "winnipeg", mapRounds: 10 });
    for (let i = 0; i < 40; i++) {
      const move = mapBotMove(h.state, h.state.players[1]!, createRng(i))!;
      expect(move.type).toBe("mapGuess");
      if (move.type === "mapGuess") expect(distanceKm(move, q(h))).toBeLessThan(6);
    }
  });
});

describe("a pin that was placed but never sent", () => {
  const place = (h: Harness, n: string, lat: number, lon: number): void => h.send(n, { type: "mapPlace", round: g(h).round, lat, lon });

  it("counts when time runs out, where it was last put, with nothing for speed", () => {
    const h = game();
    h.tick(3000);
    place(h, "a", 0, 0);
    place(h, "a", q(h).lat, q(h).lon);
    pin(h, "b", q(h).lat, q(h).lon);
    expect(h.last("b", "mapRound")!.done).toEqual([id(h, "b")]);
    h.runToAlarm();
    expect(h.state.phase).toBe("mapReveal");
    const { guesses } = h.last("b", "mapReveal")!;
    expect(guesses.find((x) => x.player === id(h, "a"))).toMatchObject({ km: 0, points: MAP.points, speed: 0 });
    expect(guesses.find((x) => x.player === id(h, "b"))!.speed).toBeGreaterThan(0);
    expect(guesses.some((x) => x.player === id(h, "c"))).toBe(false);
  });

  it("counts for a player whose phone has gone, and only its owner is told where it is", () => {
    const h = game();
    place(h, "a", 10, 20);
    pin(h, "b", 1, 1);
    expect(h.last("a", "mapRound")!.placed).toEqual({ lat: 10, lon: 20 });
    expect(h.last("c", "mapRound")!.placed).toBeNull();
    h.close("a");
    h.runToAlarm();
    // The first alarm hands the host crown on; the next is the end of the round.
    expect(h.state.hostId).not.toBe(id(h, "a"));
    expect(h.state.phase).toBe("mapGuess");
    h.runToAlarm();
    expect(h.state.phase).toBe("mapReveal");
    expect(g(h).guesses[id(h, "a")]).toMatchObject({ lat: 10, lon: 20 });
  });

  it("keeps a player in at elimination, and doesn't carry over to the next round", () => {
    const h = game(THREE, { mapElimination: true });
    for (const n of ["a", "b"]) place(h, n, q(h).lat, q(h).lon);
    h.runToAlarm();
    expect(g(h).out).toEqual([id(h, "c")]);
    h.send("a", { type: "mapNext" });
    expect(h.last("a", "mapRound")!.placed).toBeNull();
    h.runToAlarm();
    expect(g(h).guesses).toEqual({});
  });

  it("can't change a pin that was sent, and is ignored for a round that is over", () => {
    const h = game();
    pin(h, "a", 5, 5);
    place(h, "a", 50, 50);
    h.send("b", { type: "mapPlace", round: 2, lat: 1, lon: 1 });
    h.runToAlarm();
    expect(g(h).guesses[id(h, "a")]).toMatchObject({ lat: 5, lon: 5 });
    expect(id(h, "b") in g(h).guesses).toBe(false);
  });
});
