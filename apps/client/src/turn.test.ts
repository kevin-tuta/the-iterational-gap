import { describe, expect, it } from "vitest";
import type { Phase } from "@dtg/protocol";
import { initialView, type RoomView } from "./room-state.js";
import { myTurnKey, turnOf } from "./turn.js";

/** A view in this phase with just the parts of a game that say whose turn it is. */
const view = (phase: Phase, parts: Record<string, unknown>, you: string | null = null): RoomView => ({ ...initialView(), phase, you, ...parts }) as RoomView;

describe("whose turn it is", () => {
  it("nobody's in the lobby, or while everyone works at once", () => {
    expect(turnOf(view("lobby", {}))).toBeNull();
    expect(turnOf(view("draw", {}))).toBeNull();
  });

  it("Letter Probe: the asker, then whoever must choose a card, then the asker again", () => {
    const st = { turn: "p1", pending: null };
    const asking = view("probe", { probe: { state: st } }, "p1");
    const choosing = view("probe", { probe: { state: { ...st, pending: { asker: "p1", target: "p2", letter: "E" } } } }, "p1");
    expect(turnOf(asking)).toMatchObject({ players: ["p1"], spotlight: true });
    expect(myTurnKey(asking)).not.toBeNull();
    expect(turnOf(choosing)!.players).toEqual(["p2"]);
    expect(myTurnKey(choosing)).toBeNull();
    expect(myTurnKey({ ...choosing, you: "p2" })).not.toBeNull();
  });

  it("Hex Harvest: rolling and building are one turn; a 7 asks everyone who owes cards", () => {
    const board = { turnNo: 4, turn: "p1", special: null, stage: "roll", players: [{ id: "p1", discard: 0 }, { id: "p2", discard: 4 }, { id: "p3", discard: 5 }] };
    const at = (stage: string, more = {}) => view("harvest", { harvest: { board: { ...board, stage, ...more } } }, "p1");
    expect(myTurnKey(at("roll"))).toBe(myTurnKey(at("main")));
    expect(turnOf(at("discard"))!.players).toEqual(["p2", "p3"]);
    expect(myTurnKey(at("discard"))).toBeNull();
    expect(turnOf(at("special", { special: "p3" }))!.players).toEqual(["p3"]);
    expect(turnOf(at("over"))).toBeNull();
  });

  it("Cover Names: the spymaster for a clue, then the rest of the team, and nobody once it's over", () => {
    const board = { turn: "red", stage: "clue", turns: [], over: null, spymasters: { red: "p1", blue: "p2" }, teams: [{ player: "p1", team: "red" }, { player: "p2", team: "blue" }, { player: "p3", team: "red" }, { player: "p4", team: "blue" }] };
    const at = (more: object) => turnOf(view("codes", { codes: { board: { ...board, ...more } } }));
    expect(at({})).toMatchObject({ players: ["p1"], team: "red" });
    expect(at({ stage: "guess" })!.players).toEqual(["p3"]);
    expect(at({ over: { winner: "red", reason: "found" } })).toBeNull();
  });

  it("On the Dial: the reader is in the spotlight; the guessers are only told on their phones, until they are done", () => {
    const round = { round: 0, reader: "p1", players: ["p2", "p3"], done: ["p3"] };
    expect(turnOf(view("dialClue", { dial: { round } }))).toMatchObject({ players: ["p1"], spotlight: true });
    const guess = view("dialGuess", { dial: { round } }, "p2");
    expect(turnOf(guess)!.spotlight).toBe(false);
    expect(myTurnKey(guess)).not.toBeNull();
    expect(myTurnKey({ ...guess, you: "p3" })).toBeNull();
    expect(myTurnKey({ ...guess, you: "p1" })).toBeNull();
  });

  it("a big screen never has a turn of its own", () => {
    expect(myTurnKey(view("probe", { probe: { state: { turn: "p1", pending: null } } }))).toBeNull();
  });
});
