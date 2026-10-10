import { BLANK_DRAWING } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { loadAvatarFrom, saveAvatarTo } from "./avatar-store.js";
import type { KeyValueStore } from "./seat.js";

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

describe("remembered avatar", () => {
  it("remembers a ready-made or drawn avatar across rooms", () => {
    const store = memory();
    expect(loadAvatarFrom(store)).toBeNull();
    saveAvatarTo(store, { kind: "preset", id: "owl" });
    expect(loadAvatarFrom(store)).toEqual({ kind: "preset", id: "owl" });
    const drawn = { kind: "drawn" as const, drawing: BLANK_DRAWING };
    saveAvatarTo(store, drawn);
    expect(loadAvatarFrom(store)).toEqual(drawn);
  });

  it("forgets on none, and ignores anything invalid (old selfies, junk)", () => {
    const store = memory();
    saveAvatarTo(store, { kind: "preset", id: "cat" });
    saveAvatarTo(store, { kind: "none" });
    expect(store.data.size).toBe(0);
    store.setItem("dtg:avatar", JSON.stringify({ kind: "selfie", dataUrl: "data:image/jpeg;base64,AAAA" }));
    expect(loadAvatarFrom(store)).toBeNull();
    store.setItem("dtg:avatar", "{not json");
    expect(loadAvatarFrom(store)).toBeNull();
    expect(loadAvatarFrom(null)).toBeNull();
  });
});
