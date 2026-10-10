import { Room } from "@dtg/core";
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

  it("clear removes every row", () => {
    const rows = memoryRows();
    const store = new ChunkedStore(rows);
    store.save(Room.create({ seed: 5 }).state, null);
    store.clear();
    expect(Object.keys(rows.data)).toHaveLength(0);
  });
});
