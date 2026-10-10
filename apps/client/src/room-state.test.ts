import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, serverMsg, type PublicPlayer, type RoomSnapshot, type ServerMessage } from "@dtg/protocol";
import { hostOf, initialView, isHost, playingPlayers, presentPlayers, roomReducer, type RoomView } from "./room-state.js";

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
  players,
  hostId,
  settings: DEFAULT_SETTINGS,
  round: 0,
  totalRounds: 0,
  deadline: null,
});

const welcome = (you: string | null, players: PublicPlayer[], hostId: string | null): ServerMessage =>
  serverMsg({ type: "welcome", you, token: you ? "t".repeat(32) : null, room: snapshot(players, hostId), serverNow: 1000 });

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
        settings: { ...DEFAULT_SETTINGS, familyMode: true },
      }),
    );
    expect(v.players.map((p) => p.name)).toEqual(["Ann", "Ben", "Cy"]);
    expect(v.settings.familyMode).toBe(true);
    expect(isHost(v)).toBe(false);
  });

  it("host hand-off moves the crown", () => {
    let v = apply(initialView(), welcome("p2", [player("p1", "Ann"), player("p2", "Ben")], "p1"));
    v = apply(v, serverMsg({ type: "roomUpdate", players: v.players, hostId: "p2", settings: v.settings }));
    expect(isHost(v)).toBe(true);
  });

  it("phase changes carry the round and clear progress", () => {
    let v = apply(initialView(), welcome("p1", [player("p1", "Ann")], "p1"));
    v = apply(v, serverMsg({ type: "progress", done: 1, total: 3 }));
    expect(v.progress).toEqual({ done: 1, total: 3 });
    v = apply(v, serverMsg({ type: "phase", phase: "draw", round: 1, totalRounds: 4, deadline: 5000, task: { kind: "wait", reason: "sittingOut" } }));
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
});
