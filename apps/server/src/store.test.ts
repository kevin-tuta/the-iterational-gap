import { Room } from "@dtg/core";
import { PROTOCOL_VERSION } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { memoryRows } from "./memory-rows.js";
import { ChunkedStore } from "./store.js";

describe("ChunkedStore", () => {
  it("returns null when nothing is saved", () => {
    expect(new ChunkedStore(memoryRows()).load()).toBeNull();
  });

  it("round-trips a room state and idleSince", () => {
    const rows = memoryRows();
    const state = Room.create({ seed: 5 }).state;
    new ChunkedStore(rows).save(state, 1234);
    const loaded = new ChunkedStore(rows).load();
    expect(loaded?.state).toEqual(state);
    expect(loaded?.idleSince).toBe(1234);
  });

  it("does not rewrite rows that did not change", () => {
    const rows = memoryRows();
    const store = new ChunkedStore(rows);
    const state = Room.create({ seed: 5 }).state;
    store.save(state, null);
    const after = rows.writes;
    store.save(state, null);
    expect(rows.writes).toBe(after);
    store.save(state, 99);
    expect(rows.writes).toBe(after + 1); // only the meta row changed
  });

  it("returns null for a damaged save instead of throwing", () => {
    const rows = memoryRows();
    new ChunkedStore(rows).save(Room.create({ seed: 5 }).state, null);
    rows.data["core"] = "{not json";
    expect(new ChunkedStore(rows).load()).toBeNull();
  });

  it("keeps each drawn Patchwork square in its own row", () => {
    const room = Room.create({ seed: 5 });
    const send = (conn: string, body: object): void => void room.handle({ type: "message", conn, data: JSON.stringify({ v: PROTOCOL_VERSION, ...body }) }, 1000);
    for (const n of ["a", "b"]) send(n, { type: "join", role: "player", name: n, avatar: { kind: "none" } });
    for (const n of ["a", "b"]) send(n, { type: "voteGame", game: "patch" });
    send("a", { type: "startGame" });
    send("a", { type: "beginGame" });
    for (const n of ["a", "b"]) send(n, { type: "patchPrompt", text: `${n}'s prompt` });
    const drawing = { fv: 1, bg: "#ffffff", dur: 10, ops: [{ k: "stroke", id: 0, tool: "pen", color: "#111214", size: 0.01, opacity: 1, pts: [[0.1, 0.1, 0.5, 0]] }] };
    send("a", { type: "patchDrawing", turn: 0, drawing });
    const rows = memoryRows();
    const store = new ChunkedStore(rows);
    store.save(room.state, null);
    expect(Object.keys(rows.data).filter((k) => k.startsWith("patch:"))).toHaveLength(1);
    expect(rows.data["core"]).not.toContain("stroke");
    expect(new ChunkedStore(rows).load()?.state).toEqual(room.state);
    // The next square adds a row and leaves the first alone.
    const before = rows.writes;
    send("b", { type: "patchDrawing", turn: 0, drawing });
    store.save(room.state, null);
    expect(rows.writes).toBe(before + 2); // core and the new square
    expect(new ChunkedStore(rows).load()?.state).toEqual(room.state);
  });

  it("clear removes every row", () => {
    const rows = memoryRows();
    const store = new ChunkedStore(rows);
    store.save(Room.create({ seed: 5 }).state, null);
    store.clear();
    expect(Object.keys(rows.data)).toHaveLength(0);
  });
});
