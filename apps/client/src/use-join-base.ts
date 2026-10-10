import { useCallback, useState } from "react";
import { isLoopbackHost, normalizeBase } from "./join-url.js";

const KEY = "dtg:joinBase";

const read = (): string | null => {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export interface JoinBase {
  /** Origin that phones should open, e.g. https://game.example.workers.dev. */
  base: string;
  /** True when the page is on localhost and nothing has been entered: the QR code would be useless to a phone. */
  needsAddress: boolean;
  /** True when an address was typed in instead of using the page's own. */
  overridden: boolean;
  /** Returns false if the text isn't an address phones can use. Pass "" to go back to the page's own address. */
  setAddress(text: string): boolean;
}

export function useJoinBase(): JoinBase {
  const own = window.location.origin;
  const [override, setOverride] = useState<string | null>(() => {
    const stored = read();
    return stored ? normalizeBase(stored) : null;
  });

  const setAddress = useCallback((text: string): boolean => {
    if (text.trim() === "") {
      try {
        window.localStorage.removeItem(KEY);
      } catch {
        // ignore
      }
      setOverride(null);
      return true;
    }
    const base = normalizeBase(text);
    if (!base) return false;
    try {
      window.localStorage.setItem(KEY, base);
    } catch {
      // ignore: it still applies until the page is reloaded
    }
    setOverride(base);
    return true;
  }, []);

  return {
    base: override ?? own,
    needsAddress: override === null && isLoopbackHost(window.location.hostname),
    overridden: override !== null,
    setAddress,
  };
}
