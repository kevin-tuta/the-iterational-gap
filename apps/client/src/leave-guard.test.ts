import { describe, expect, it } from "vitest";
import { armLeaveGuard, type GuardWindow } from "./leave-guard.js";

/** A window with a real-ish history stack: back() pops and fires popstate. */
function fakeWindow(url = "http://x/ABCD") {
  const entries: { state: unknown; url: string }[] = [{ state: null, url }];
  let index = 0;
  const listeners = new Map<string, Set<(ev: { preventDefault(): void; returnValue?: unknown }) => void>>();
  const win: GuardWindow & { back(): void; unload(): { prevented: boolean; returnValue: unknown }; entries: typeof entries; listeners: typeof listeners } = {
    entries,
    listeners,
    history: {
      get state() {
        return entries[index]!.state;
      },
      pushState(data, _unused, u) {
        entries.splice(index + 1);
        entries.push({ state: data, url: u ?? entries[index]!.url });
        index++;
      },
    },
    location: {
      get href() {
        return entries[index]!.url;
      },
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    back() {
      if (index === 0) return;
      index--;
      for (const fn of listeners.get("popstate") ?? []) fn({ preventDefault() {} });
    },
    unload() {
      const ev = { prevented: false, returnValue: undefined as unknown, preventDefault() { this.prevented = true; } };
      for (const fn of listeners.get("beforeunload") ?? []) fn(ev);
      return ev;
    },
  };
  return win;
}

describe("leave guard", () => {
  it("back asks instead of leaving, every time", () => {
    const win = fakeWindow();
    let asked = 0;
    const disarm = armLeaveGuard(win, () => asked++);
    win.back();
    expect(asked).toBe(1);
    expect(win.location.href).toBe("http://x/ABCD");
    win.back();
    expect(asked).toBe(2);
    expect(win.location.href).toBe("http://x/ABCD");
    disarm();
  });

  it("closing or reloading the tab triggers the browser's warning", () => {
    const win = fakeWindow();
    const disarm = armLeaveGuard(win, () => undefined);
    const ev = win.unload();
    expect(ev.prevented).toBe(true);
    expect(ev.returnValue).toBe("");
    disarm();
    expect(win.unload().prevented).toBe(false);
  });

  it("re-arming does not pile up history entries", () => {
    const win = fakeWindow();
    armLeaveGuard(win, () => undefined)();
    armLeaveGuard(win, () => undefined)();
    expect(win.entries).toHaveLength(2);
  });

  it("disarmed, back leaves normally", () => {
    const win = fakeWindow();
    let asked = 0;
    armLeaveGuard(win, () => asked++)();
    win.back();
    win.back();
    expect(asked).toBe(0);
    expect(win.listeners.get("popstate")?.size ?? 0).toBe(0);
  });
});
