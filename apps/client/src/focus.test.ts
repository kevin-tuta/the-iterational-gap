import { describe, expect, it } from "vitest";
import { canFullscreen, enterFullscreen, exitFullscreen, focusOption, isFullscreen, isIPhone, type FullscreenDoc } from "./focus.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";

/** A document with the standard API (Android, computers), the WebKit one (older iPad Safari), or none (iPhone). */
function fakeDoc(kind: "standard" | "webkit" | "none", refuse = false): FullscreenDoc & { calls: string[] } {
  const calls: string[] = [];
  const doc: FullscreenDoc & { calls: string[] } = { calls, documentElement: {} };
  if (kind === "standard") {
    doc.fullscreenEnabled = true;
    doc.fullscreenElement = null;
    doc.documentElement.requestFullscreen = async (opts) => {
      calls.push(`request:${opts?.navigationUI}`);
      if (refuse) throw new Error("denied");
      doc.fullscreenElement = {} as Element;
    };
    doc.exitFullscreen = async () => {
      calls.push("exit");
      doc.fullscreenElement = null;
    };
  } else if (kind === "webkit") {
    doc.webkitFullscreenEnabled = true;
    doc.webkitFullscreenElement = null;
    doc.documentElement.webkitRequestFullscreen = () => {
      calls.push("webkitRequest");
      doc.webkitFullscreenElement = {} as Element;
    };
    doc.webkitExitFullscreen = () => {
      calls.push("webkitExit");
      doc.webkitFullscreenElement = null;
    };
  }
  return doc;
}

describe("focus mode", () => {
  it("picks what each device can do", () => {
    expect(focusOption({ doc: fakeDoc("standard"), standalone: false, userAgent: ANDROID, maxTouchPoints: 5 })).toBe("fullscreen");
    expect(focusOption({ doc: fakeDoc("webkit"), standalone: false, userAgent: IPAD, maxTouchPoints: 5 })).toBe("fullscreen");
    expect(focusOption({ doc: fakeDoc("none"), standalone: false, userAgent: IPHONE, maxTouchPoints: 5 })).toBe("homeScreen");
    expect(focusOption({ doc: fakeDoc("none"), standalone: true, userAgent: IPHONE, maxTouchPoints: 5 })).toBe("standalone");
    expect(focusOption({ doc: fakeDoc("none"), standalone: false, userAgent: ANDROID, maxTouchPoints: 5 })).toBe("none");
  });

  it("tells iPhones from iPads", () => {
    expect(isIPhone(IPHONE)).toBe(true);
    expect(isIPhone(IPAD)).toBe(false);
    expect(isIPhone(ANDROID)).toBe(false);
  });

  it("enters and leaves full screen with the standard API, hiding navigation", async () => {
    const doc = fakeDoc("standard");
    expect(canFullscreen(doc)).toBe(true);
    expect(await enterFullscreen(doc)).toBe(true);
    expect(isFullscreen(doc)).toBe(true);
    await exitFullscreen(doc);
    expect(isFullscreen(doc)).toBe(false);
    expect(doc.calls).toEqual(["request:hide", "exit"]);
  });

  it("uses the WebKit names where that's all there is", async () => {
    const doc = fakeDoc("webkit");
    expect(await enterFullscreen(doc)).toBe(true);
    expect(isFullscreen(doc)).toBe(true);
    await exitFullscreen(doc);
    expect(doc.calls).toEqual(["webkitRequest", "webkitExit"]);
  });

  it("reports a refusal (no tap, or blocked) and never throws", async () => {
    expect(await enterFullscreen(fakeDoc("standard", true))).toBe(false);
    expect(await enterFullscreen(fakeDoc("none"))).toBe(false);
    await exitFullscreen(fakeDoc("none"));
    const notIn = fakeDoc("standard");
    await exitFullscreen(notIn);
    expect(notIn.calls).toEqual([]);
  });
});
