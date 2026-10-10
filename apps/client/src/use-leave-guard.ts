import { useEffect, useRef } from "react";
import { armLeaveGuard, type GuardWindow } from "./leave-guard.js";

/**
 * While `active` (a game is running): back asks first (`onBack`), closing or reloading warns, and the page
 * ignores the touches that most often throw players out of a game by accident (pinch and double-tap zoom,
 * pull-to-refresh, edge-swipe navigation, long-press menus, text selection). See `.guarded` in styles.ts.
 */
export function useLeaveGuard(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    const disarm = armLeaveGuard(window as unknown as GuardWindow, () => onBackRef.current());
    const html = document.documentElement;
    html.classList.add("guarded");
    // iOS Safari ignores user-scalable=no; cancelling its gesture events stops pinch-zoom.
    const noPinch = (e: Event): void => e.preventDefault();
    document.addEventListener("gesturestart", noPinch, { passive: false });
    document.addEventListener("gesturechange", noPinch, { passive: false });
    return () => {
      disarm();
      html.classList.remove("guarded");
      document.removeEventListener("gesturestart", noPinch);
      document.removeEventListener("gesturechange", noPinch);
    };
  }, [active]);
}
