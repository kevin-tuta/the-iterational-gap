import { describe, expect, it } from "vitest";
import { isLoopbackHost, joinUrl, normalizeBase, readableBase, readableJoinUrl } from "./join-url.js";

describe("join address", () => {
  it("spots addresses a phone can't reach", () => {
    for (const h of ["localhost", "LOCALHOST", "foo.localhost", "127.0.0.1", "127.1.2.3", "::1", "[::1]", "0.0.0.0"]) expect(isLoopbackHost(h)).toBe(true);
    for (const h of ["192.168.1.20", "game.example.workers.dev", "10.0.0.5", "laptop.local"]) expect(isLoopbackHost(h)).toBe(false);
  });

  it("normalizes what a person types into an origin", () => {
    expect(normalizeBase("192.168.1.20:8787")).toBe("http://192.168.1.20:8787");
    expect(normalizeBase("  http://192.168.1.20:8787/  ")).toBe("http://192.168.1.20:8787");
    expect(normalizeBase("https://game.example.workers.dev/some/path?x=1")).toBe("https://game.example.workers.dev");
    expect(normalizeBase("laptop.local:8787")).toBe("http://laptop.local:8787");
  });

  it("refuses loopback addresses, other schemes and junk", () => {
    expect(normalizeBase("localhost:8787")).toBeNull();
    expect(normalizeBase("http://127.0.0.1:8787")).toBeNull();
    expect(normalizeBase("ftp://192.168.1.20")).toBeNull();
    expect(normalizeBase("")).toBeNull();
    expect(normalizeBase("   ")).toBeNull();
    expect(normalizeBase("http://")).toBeNull();
    expect(normalizeBase("not a url at all")).toBeNull();
  });

  it("builds the join link and its readable forms", () => {
    expect(joinUrl("http://192.168.1.20:8787", "ABCD")).toBe("http://192.168.1.20:8787/ABCD");
    expect(readableBase("https://game.example.workers.dev")).toBe("game.example.workers.dev");
    expect(readableJoinUrl("http://192.168.1.20:8787", "ABCD")).toBe("192.168.1.20:8787/ABCD");
  });
});
