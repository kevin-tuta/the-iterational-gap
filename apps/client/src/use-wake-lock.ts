import { useEffect } from "react";

/** Keeps the screen on while `active` (the big screen shouldn't dim in the middle of a lobby). Quietly does nothing where unsupported or on plain http. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    const request = async (): Promise<void> => {
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) void next.release();
        else lock = next;
      } catch {
        // Refused (low battery, no secure context, hidden tab): nothing to do.
      }
    };
    // The lock is released whenever the tab is hidden, so ask again when it returns.
    const onVisible = (): void => {
      if (document.visibilityState === "visible") void request();
    };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [active]);
}
