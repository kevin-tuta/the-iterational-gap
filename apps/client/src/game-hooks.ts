import { useEffect, useRef, useState } from "react";

/** Re-renders every `ms` while mounted (for countdowns). */
export function useTicker(ms = 250): void {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

/** Milliseconds left until a server-time deadline, re-rendering as it counts down. Null when untimed. */
export function useTimeLeft(deadline: number | null, serverNow: () => number): number | null {
  useTicker(deadline === null ? 60_000 : 250);
  return deadline === null ? null : Math.max(0, deadline - serverNow());
}

/**
 * Calls `onExpire` once when the server-time deadline passes (the auto-submit). The server waits a
 * grace period past the deadline, so firing right at it is early enough.
 */
export function useDeadline(deadline: number | null, serverNow: () => number, onExpire: () => void): void {
  const cb = useRef(onExpire);
  cb.current = onExpire;
  useEffect(() => {
    if (deadline === null) return;
    let fired = false;
    const check = (): void => {
      if (!fired && serverNow() >= deadline - 150) {
        fired = true;
        cb.current();
      }
    };
    const t = setInterval(check, 200);
    check();
    return () => clearInterval(t);
  }, [deadline, serverNow]);
}

/** "1:05" from milliseconds. */
export function clock(ms: number): string {
  const sec = Math.ceil(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** Converts a server timestamp to the performance.now() timeline, for starting replays in lockstep. */
export function toPerf(serverTime: number, serverNow: () => number): number {
  return performance.now() + (serverTime - serverNow());
}
