import { describe, expect, it } from "vitest";
import { deviceSeatFor, seatFor, type KeyValueStore } from "./seat.js";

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

describe("device seat (tab copy written through to the device copy)", () => {
  it("writes go to both copies, reads come from the tab only", () => {
    const tab = memory();
    const device = memory();
    const seat = deviceSeatFor("ABCD", tab, device);
    seat.saveToken("t1");
    seat.saveName("Ann");
    expect(seat.loadToken()).toBe("t1");
    expect(seatFor("ABCD", device).loadToken()).toBe("t1");
    expect(seatFor("ABCD", device).loadName()).toBe("Ann");
    // A tab that already has its own seat reports nothing to adopt.
    expect(seat.remembered()).toBeNull();
  });

  it("a new tab (or a reopened browser) sees the device's seat and can adopt it", () => {
    const device = memory();
    deviceSeatFor("ABCD", memory(), device).saveToken("t1");
    deviceSeatFor("ABCD", memory(), device).saveName("Ann");

    const fresh = deviceSeatFor("ABCD", memory(), device);
    expect(fresh.loadToken()).toBeNull(); // not resumed until adopted
    expect(fresh.remembered()).toEqual({ token: "t1", name: "Ann" });
    fresh.adopt();
    expect(fresh.loadToken()).toBe("t1");
    expect(fresh.loadName()).toBe("Ann");
    expect(fresh.remembered()).toBeNull();
  });

  it("remembers nothing for another room, and nothing half-saved", () => {
    const device = memory();
    deviceSeatFor("ABCD", memory(), device).saveName("Ann"); // name but no token yet
    expect(deviceSeatFor("ABCD", memory(), device).remembered()).toBeNull();
    expect(deviceSeatFor("BCDF", memory(), device).remembered()).toBeNull();
  });

  it("clear forgets the seat on the tab and the device (leaving the room)", () => {
    const tab = memory();
    const device = memory();
    const seat = deviceSeatFor("ABCD", tab, device);
    seat.saveToken("t1");
    seat.saveName("Ann");
    seat.clear();
    expect(tab.data.size).toBe(0);
    expect(device.data.size).toBe(0);
    expect(deviceSeatFor("ABCD", memory(), device).remembered()).toBeNull();
  });

  it("works when either storage is unavailable", () => {
    const seat = deviceSeatFor("ABCD", null, memory());
    seat.saveToken("t1");
    seat.saveName("Ann");
    expect(seat.loadToken()).toBeNull();
    expect(seat.remembered()).toEqual({ token: "t1", name: "Ann" });
    const noDevice = deviceSeatFor("ABCD", memory(), null);
    noDevice.saveToken("t1");
    expect(noDevice.loadToken()).toBe("t1");
    expect(noDevice.remembered()).toBeNull();
  });
});
