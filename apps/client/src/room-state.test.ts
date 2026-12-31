import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, serverMsg, type PublicPlayer, type RoomSnapshot, type ServerMessage } from "@dtg/protocol";
import { BLANK_DRAWING } from "@dtg/protocol";
import { botCount, hostOf, initialView, isHost, owesWork, playingPlayers, presentPlayers, roomReducer, type RoomView } from "./room-state.js";

const player = (id: string, name: string, extra: Partial<PublicPlayer> = {}): PublicPlayer => ({
  id,
  name,
  avatar: { kind: "none" },
  connected: true,
  status: "playing",
  ...extra,
});

const snapshot = (players: PublicPlayer[], hostId: string | null): RoomSnapshot => ({
  phase: "lobby",
  game: null,
  players,
  hostId,
  hostScreen: null, pick: "telephone",
  settings: DEFAULT_SETTINGS,
  modeVotes: [],
  round: 0,
  totalRounds: 0,
  deadline: null,
});

const welcome = (you: string | null, players: PublicPlayer[], hostId: string | null): ServerMessage =>
  serverMsg({ type: "welcome", you, screen: null, token: you ? "t".repeat(32) : null, room: snapshot(players, hostId), serverNow: 1000 });

const apply = (state: RoomView, message: ServerMessage): RoomView => roomReducer(state, { type: "message", message });

describe("room view reducer", () => {
  it("starts empty and not welcomed", () => {
    const v = initialView();
    expect(v.welcomed).toBe(false);
    expect(v.players).toEqual([]);
    expect(v.fatal).toBeNull();
  });

  it("welcome fills in the room and who this device is", () => {
    const ann = player("p1", "Ann");
    const v = apply(initialView(), welcome("p1", [ann], "p1"));
    expect(v.welcomed).toBe(true);
    expect(v.you).toBe("p1");
    expect(v.players).toEqual([ann]);
    expect(isHost(v)).toBe(true);
    expect(hostOf(v)?.name).toBe("Ann");
  });

  it("a big screen has no player id and is never the host", () => {
    const v = apply(initialView(), welcome(null, [player("p1", "Ann")], "p1"));
    expect(v.you).toBeNull();
    expect(isHost(v)).toBe(false);
  });

  it("roomUpdate replaces the players, host and settings (people appear live)", () => {
    let v = apply(initialView(), welcome("p2", [player("p1", "Ann"), player("p2", "Ben")], "p1"));
    v = apply(
      v,
      serverMsg({
        type: "roomUpdate",
        players: [player("p1", "Ann"), player("p2", "Ben"), player("p3", "Cy")],
        hostId: "p1",
        hostScreen: null, pick: "telephone",
        settings: { ...DEFAULT_SETTINGS, familyMode: true },
        modeVotes: [],
      }),
    );
    expect(v.players.map((p) => p.name)).toEqual(["Ann", "Ben", "Cy"]);
    expect(v.settings.familyMode).toBe(true);
    expect(isHost(v)).toBe(false);
  });

  it("host hand-off moves the crown", () => {
    let v = apply(initialView(), welcome("p2", [player("p1", "Ann"), player("p2", "Ben")], "p1"));
    v = apply(v, serverMsg({ type: "roomUpdate", players: v.players, hostId: "p2", hostScreen: null, pick: "telephone", settings: v.settings, modeVotes: [] }));
    expect(isHost(v)).toBe(true);
  });

  it("phase changes carry the round and clear progress", () => {
    let v = apply(initialView(), welcome("p1", [player("p1", "Ann")], "p1"));
    v = apply(v, serverMsg({ type: "progress", done: 1, total: 3 }));
    expect(v.progress).toEqual({ done: 1, total: 3 });
    v = apply(v, serverMsg({ type: "phase", phase: "draw", game: "telephone", round: 1, totalRounds: 4, deadline: 5000, task: { kind: "wait", reason: "sittingOut" } }));
    expect(v.phase).toBe("draw");
    expect(v.round).toBe(1);
    expect(v.totalRounds).toBe(4);
    expect(v.deadline).toBe(5000);
    expect(v.progress).toBeNull();
    expect(v.task).toEqual({ kind: "wait", reason: "sittingOut" });
  });

  it("a refused request becomes a notice; repeats get a new id", () => {
    let v = apply(initialView(), serverMsg({ type: "error", code: "notHost", message: "Only the host can start" }));
    expect(v.notice?.message).toBe("Only the host can start");
    const first = v.notice?.id;
    v = roomReducer(v, { type: "dismissNotice" });
    expect(v.notice).toBeNull();
    v = apply(v, serverMsg({ type: "error", code: "notHost", message: "Only the host can start" }));
    expect(v.notice?.id).not.toBe(first);
  });

  it("a fatal end sticks and later messages are ignored", () => {
    let v = apply(initialView(), welcome("p1", [player("p1", "Ann")], "p1"));
    v = roomReducer(v, { type: "fatal", fatal: { code: "kicked", message: "removed" } });
    v = apply(v, serverMsg({ type: "error", code: "kicked", message: "removed" }));
    expect(v.fatal?.code).toBe("kicked");
    expect(v.notice).toBeNull();
  });

  it("keeps the last known room while reconnecting", () => {
    let v = apply(initialView(), welcome("p1", [player("p1", "Ann")], "p1"));
    v = roomReducer(v, { type: "status", status: "reconnecting" });
    expect(v.status).toBe("reconnecting");
    expect(v.welcomed).toBe(true);
    expect(v.players).toHaveLength(1);
  });

  it("selectors: playing vs present", () => {
    const v = apply(
      initialView(),
      welcome("p1", [player("p1", "Ann"), player("p2", "Ben", { status: "waiting" }), player("p3", "Cy", { status: "left" })], "p1"),
    );
    expect(playingPlayers(v).map((p) => p.name)).toEqual(["Ann"]);
    expect(presentPlayers(v).map((p) => p.name)).toEqual(["Ann", "Ben"]);
  });

  it("settings changed by the host replace the old ones (the lobby summary follows)", () => {
    let v = apply(initialView(), welcome("p2", [player("p1", "Ann"), player("p2", "Ben")], "p1"));
    v = apply(v, serverMsg({ type: "roomUpdate", players: v.players, hostId: "p1", hostScreen: null, pick: "telephone", settings: { ...DEFAULT_SETTINGS, drawSeconds: 60, voting: "none" }, modeVotes: [] }));
    expect(v.settings.drawSeconds).toBe(60);
    expect(v.settings.voting).toBe("none");
  });

  it("counts bots", () => {
    const v = apply(initialView(), welcome("p1", [player("p1", "Ann"), player("p2", "Robo Rita", { bot: true }), player("p3", "Old bot", { bot: true, status: "left" })], "p1"));
    expect(botCount(v)).toBe(1);
  });
});

describe("game data", () => {
  const start = (): RoomView => apply(initialView(), welcome("p1", [player("p1", "Ann"), player("p2", "Ben"), player("p3", "Cy")], "p1"));
  const phase = (p: "prompts" | "draw" | "guess" | "reveal" | "unmask" | "favourite" | "results" | "lobby", round: number, task: RoomView["task"] = null, deadline: number | null = 5000) =>
    serverMsg({ type: "phase", phase: p, game: p === "lobby" ? null : "telephone", round, totalRounds: 3, deadline, task });

  it("remembers handing in for the round, even if the phase is sent again (reconnect)", () => {
    let v = apply(start(), phase("draw", 1, { kind: "draw", text: "a cat" }));
    expect(owesWork(v)).toBe(true);
    v = roomReducer(v, { type: "submitted", round: 1 });
    expect(owesWork(v)).toBe(false);
    v = apply(v, phase("draw", 1, { kind: "draw", text: "a cat" }));
    expect(owesWork(v)).toBe(false);
    v = apply(v, phase("guess", 2, { kind: "guess", drawing: BLANK_DRAWING }));
    expect(owesWork(v)).toBe(true);
  });

  it("keeps progress when the same phase is re-sent, clears it on a new round", () => {
    let v = apply(start(), phase("draw", 1, { kind: "draw", text: "a cat" }));
    v = apply(v, serverMsg({ type: "progress", done: 1, total: 3 }));
    v = apply(v, phase("draw", 1, { kind: "draw", text: "a cat" }, 9000));
    expect(v.progress).toEqual({ done: 1, total: 3 });
    expect(v.deadline).toBe(9000);
    v = apply(v, phase("guess", 2, { kind: "guess", drawing: BLANK_DRAWING }));
    expect(v.progress).toBeNull();
  });

  it("builds the story step by step, then the unmask, and keeps every step for the favourite vote", () => {
    let v = apply(start(), phase("reveal", 2, null, null));
    v = apply(v, serverMsg({ type: "story", index: 0, total: 2, steps: [{ id: "s1", kind: "prompt", text: "a cat" }, { id: "s2", kind: "drawing", drawing: BLANK_DRAWING }, { id: "s3", kind: "guess", text: "a dog" }], startAt: 100, canAdvance: true }));
    expect(v.story?.stepAts).toEqual([100]);
    v = apply(v, serverMsg({ type: "revealStep", story: 0, step: 1, at: 200 }));
    v = apply(v, serverMsg({ type: "revealStep", story: 0, step: 2, at: 300 }));
    expect(v.story?.stepAts).toEqual([100, 200, 300]);
    // A step for another story is ignored.
    v = apply(v, serverMsg({ type: "revealStep", story: 1, step: 1, at: 400 }));
    expect(v.story?.stepAts).toHaveLength(3);
    v = apply(v, serverMsg({ type: "unmask", story: 0, at: 450, authors: [{ step: "s1", player: "p1" }, { step: "s2", player: "p2" }, { step: "s3", player: "p3" }], points: [{ player: "p2", points: 10 }], reactions: [{ step: "s2", up: 1, down: 0, match: 0, matched: false }] }));
    expect(v.unmask?.authors.s2).toBe("p2");
    expect(v.unmask?.reactions.s2).toEqual({ up: 1, down: 0, match: 0, matched: false });
    // The next story replaces the current one but every step and author is kept.
    v = apply(v, serverMsg({ type: "story", index: 1, total: 2, steps: [{ id: "s4", kind: "prompt", text: "a hat" }], startAt: 500, canAdvance: false }));
    expect(v.unmask).toBeNull();
    expect(Object.keys(v.seenSteps).sort()).toEqual(["s1", "s2", "s3", "s4"]);
    expect(v.authors.s3).toBe("p3");
  });

  it("a reconnect mid-story catches up to the current step", () => {
    let v = apply(start(), serverMsg({ type: "story", index: 0, total: 1, steps: [{ id: "a", kind: "prompt", text: "x" }, { id: "b", kind: "guess", text: "y" }, { id: "c", kind: "guess", text: "z" }], startAt: 100, canAdvance: false }));
    v = apply(v, serverMsg({ type: "revealStep", story: 0, step: 2, at: 900 }));
    expect(v.story?.stepAts).toEqual([100, 900, 900]);
  });

  it("forgets the last game when a new one starts", () => {
    let v = apply(start(), serverMsg({ type: "story", index: 0, total: 1, steps: [{ id: "a", kind: "prompt", text: "x" }], startAt: 1, canAdvance: false }));
    v = apply(v, serverMsg({ type: "results", scores: [{ player: "p1", points: 3 }], awards: [], favourites: [] }));
    expect(v.results?.scores).toHaveLength(1);
    v = apply(v, phase("lobby", 0, null, null));
    expect(v.results).toBeNull();
    expect(v.seenSteps).toEqual({});
  });

  it("emoji bursts get a fresh id each time", () => {
    let v = apply(start(), serverMsg({ type: "reactionsPosted", counts: { laugh: 2 } }));
    const first = v.emoji!.id;
    v = apply(v, serverMsg({ type: "reactionsPosted", counts: { laugh: 2 } }));
    expect(v.emoji!.id).toBe(first + 1);
  });
});

