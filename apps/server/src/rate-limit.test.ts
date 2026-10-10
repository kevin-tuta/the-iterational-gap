import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit.js";

describe("RateLimiter", () => {
  it("allows a burst up to capacity, then refuses", () => {
    const t = 0;
    const l = new RateLimiter({ capacity: 3, refillPerSec: 1 }, () => t);
    expect([l.take("a"), l.take("a"), l.take("a"), l.take("a")]).toEqual([true, true, true, false]);
  });

  it("refills over time, up to capacity", () => {
    let t = 0;
    const l = new RateLimiter({ capacity: 2, refillPerSec: 1 }, () => t);
    l.take("a");
    l.take("a");
    expect(l.take("a")).toBe(false);
    t += 1000;
    expect(l.take("a")).toBe(true);
    expect(l.take("a")).toBe(false);
    t += 60_000;
    expect([l.take("a"), l.take("a"), l.take("a")]).toEqual([true, true, false]);
  });

  it("keeps keys independent and can forget one", () => {
    const t = 0;
    const l = new RateLimiter({ capacity: 1, refillPerSec: 0.001 }, () => t);
    expect(l.take("a")).toBe(true);
    expect(l.take("b")).toBe(true);
    expect(l.take("a")).toBe(false);
    l.forget("a");
    expect(l.take("a")).toBe(true);
  });
});
