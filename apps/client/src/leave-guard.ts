/**
 * Stops a player falling out of a game by accident: the back button or back-swipe asks first, and closing
 * or reloading the tab gets the browser's "Leave site?" warning. Pure wiring around a window-like object
 * so it can be tested; `use-leave-guard.ts` connects it to React.
 */

export interface GuardWindow {
  history: { state: unknown; pushState(data: unknown, unused: string, url?: string | null): void };
  location: { href: string };
  addEventListener(type: "popstate" | "beforeunload", fn: (ev: { preventDefault(): void; returnValue?: unknown }) => void): void;
  removeEventListener(type: "popstate" | "beforeunload", fn: (ev: { preventDefault(): void; returnValue?: unknown }) => void): void;
}

const MARK = "dtg:guard";

const isGuardEntry = (state: unknown): boolean => typeof state === "object" && state !== null && (state as Record<string, unknown>)[MARK] === true;

/**
 * Arms the guard. A spare history entry for the same page is added, so the first "back" lands on the page
 * itself (nothing visible changes) and `onBack` runs instead of leaving. The entry is put back each time.
 * Returns a function that disarms it.
 */
export function armLeaveGuard(win: GuardWindow, onBack: () => void): () => void {
  if (!isGuardEntry(win.history.state)) win.history.pushState({ [MARK]: true }, "", win.location.href);

  const onPop = (): void => {
    if (isGuardEntry(win.history.state)) return; // moved forward onto our entry again
    win.history.pushState({ [MARK]: true }, "", win.location.href);
    onBack();
  };
  const onUnload = (ev: { preventDefault(): void; returnValue?: unknown }): void => {
    ev.preventDefault();
    ev.returnValue = ""; // older browsers need this to show the warning
  };
  win.addEventListener("popstate", onPop);
  win.addEventListener("beforeunload", onUnload);
  return () => {
    win.removeEventListener("popstate", onPop);
    win.removeEventListener("beforeunload", onUnload);
  };
}
