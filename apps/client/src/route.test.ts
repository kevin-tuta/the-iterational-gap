import { describe, expect, it } from "vitest";
import { cleanCodeInput, parseRoute, playerPath, screenPath } from "./route.js";

describe("routes", () => {
  it("home", () => {
    expect(parseRoute("/")).toEqual({ kind: "home" });
    expect(parseRoute("")).toEqual({ kind: "home" });
  });
  it("a four-letter path is a player page, upper-cased", () => {
    expect(parseRoute("/ABCD")).toEqual({ kind: "player", code: "ABCD" });
    expect(parseRoute("/bcdf/")).toEqual({ kind: "player", code: "BCDF" });
  });
  it("/screen/CODE is the big screen", () => {
    expect(parseRoute("/screen/ABCD")).toEqual({ kind: "screen", code: "ABCD" });
    expect(parseRoute("/screen/abcd/")).toEqual({ kind: "screen", code: "ABCD" });
  });
  it("the old /CODE/screen address moves to the new one", () => {
    expect(parseRoute("/abcd/screen")).toEqual({ kind: "moved", to: "/screen/ABCD" });
  });
  it("/host starts a room", () => {
    expect(parseRoute("/host")).toEqual({ kind: "host" });
    expect(parseRoute("/host/")).toEqual({ kind: "host" });
    expect(parseRoute("/HOST")).toEqual({ kind: "player", code: "HOST" });
  });
  it("anything else is unknown", () => {
    expect(parseRoute("/abc").kind).toBe("unknown");
    expect(parseRoute("/abcde").kind).toBe("unknown");
    expect(parseRoute("/ab1d").kind).toBe("unknown");
    expect(parseRoute("/ABCD/nope").kind).toBe("unknown");
    expect(parseRoute("/ABCD/screen/more").kind).toBe("unknown");
    expect(parseRoute("/screen/ABCD/more").kind).toBe("unknown");
    expect(parseRoute("/screen").kind).toBe("unknown");
    expect(parseRoute("/host/ABCD").kind).toBe("unknown");
  });
  it("builds paths that parse back", () => {
    expect(parseRoute(playerPath("QRST"))).toEqual({ kind: "player", code: "QRST" });
    expect(parseRoute(screenPath("QRST"))).toEqual({ kind: "screen", code: "QRST" });
  });
  it("cleans code input: letters only, upper case, four at most", () => {
    expect(cleanCodeInput("ab-cd")).toBe("ABCD");
    expect(cleanCodeInput("a b c d e f")).toBe("ABCD");
    expect(cleanCodeInput("12x")).toBe("X");
    expect(cleanCodeInput("")).toBe("");
  });
});
