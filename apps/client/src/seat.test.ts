import { describe, expect, it } from "vitest";
import { seatFor, type KeyValueStore } from "./seat.js";

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

describe("seat storage", () => {
  it("remembers the token and name per room", () => {
    const store = memory();
    const a = seatFor("ABCD", store);
    const b = seatFor("BCDF", store);
    a.saveToken("secret-token");
    a.saveName("Ann");
    expect(a.loadToken()).toBe("secret-token");
    expect(a.loadName()).toBe("Ann");
    expect(b.loadToken()).toBeNull();
    expect(b.loadName()).toBeNull();
  });

  it("saving null forgets a value; clear forgets the whole seat", () => {
    const store = memory();
    const seat = seatFor("ABCD", store);
    seat.saveToken("t");
    seat.saveToken(null);
    expect(seat.loadToken()).toBeNull();
    seat.saveToken("t");
    seat.saveName("Ann");
    seat.clear();
    expect(seat.loadToken()).toBeNull();
    expect(seat.loadName()).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it("survives storage that throws (private mode) and storage that is missing", () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    for (const store of [broken, null]) {
      const seat = seatFor("ABCD", store);
      seat.saveToken("t");
      expect(seat.loadToken()).toBeNull();
      seat.clear();
    }
  });
});
