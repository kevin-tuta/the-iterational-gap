import { describe, expect, it } from "vitest";
import { ServerClock, sampleFromRoundTrip } from "./clock.js";

describe("clock sync", () => {
  it("estimates the offset assuming a symmetric trip", () => {
    // Client 1000 ahead of nothing: server is 500 ms ahead, 100 ms round trip.
    const s = sampleFromRoundTrip(10_000, 10_550, 10_100);
    expect(s.rtt).toBe(100);
    expect(s.offset).toBe(500);
  });

  it("keeps the lowest-latency sample", () => {
    let t = 0;
    const clock = new ServerClock(() => t);
    clock.add({ offset: 900, rtt: 400 });
    clock.add({ offset: 500, rtt: 40 });
    clock.add({ offset: 700, rtt: 120 });
    expect(clock.offset).toBe(500);
    expect(clock.rtt).toBe(40);
    t = 1000;
    expect(clock.serverNow()).toBe(1500);
    expect(clock.msUntil(2000)).toBe(500);
    expect(clock.msUntil(1200)).toBe(0);
    expect(clock.toLocal(2000)).toBe(1500);
  });

  it("uses the welcome time until a real sample arrives, then prefers the real one", () => {
    const clock = new ServerClock(() => 1000);
    clock.seed(5000);
    expect(clock.synced).toBe(false);
    expect(clock.serverNow()).toBe(5000);
    clock.add({ offset: 4000, rtt: 80 });
    expect(clock.synced).toBe(true);
    expect(clock.offset).toBe(4000);
    clock.seed(9999); // ignored once synced
    expect(clock.offset).toBe(4000);
  });

  it("resets", () => {
    const clock = new ServerClock(() => 0);
    clock.add({ offset: 1, rtt: 1 });
    clock.reset();
    expect(clock.synced).toBe(false);
    expect(clock.offset).toBe(0);
  });
});
