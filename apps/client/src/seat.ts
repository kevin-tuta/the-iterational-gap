/**
 * What a device remembers about its seat in a room.
 *
 * The reconnect token and the name live in sessionStorage: a refresh or an app switch keeps them, but a
 * second tab (or another device) is a different seat, so several tabs on one computer can play together.
 * The last name used also goes in localStorage to prefill the name field next time.
 */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Seat {
  loadToken(): string | null;
  saveToken(token: string | null): void;
  loadName(): string | null;
  saveName(name: string | null): void;
  /** Forgets everything for this room. */
  clear(): void;
}

const safe = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback; // storage can throw (private mode, quota, disabled)
  }
};

export function seatFor(code: string, store: KeyValueStore | null): Seat {
  const tokenKey = `dtg:token:${code}`;
  const nameKey = `dtg:name:${code}`;
  const get = (k: string) => (store ? safe(() => store.getItem(k), null) : null);
  const put = (k: string, v: string | null) => {
    if (!store) return;
    safe(() => (v === null ? store.removeItem(k) : store.setItem(k, v)), undefined);
  };
  return {
    loadToken: () => get(tokenKey),
    saveToken: (t) => put(tokenKey, t),
    loadName: () => get(nameKey),
    saveName: (n) => put(nameKey, n),
    clear: () => {
      put(tokenKey, null);
      put(nameKey, null);
    },
  };
}

/** The browser's session storage, or null where it is unavailable. */
export const sessionSeat = (code: string): Seat => seatFor(code, safe(() => window.sessionStorage, null));

const LAST_NAME_KEY = "dtg:lastName";
export const loadLastName = (): string => safe(() => window.localStorage.getItem(LAST_NAME_KEY) ?? "", "");
export const saveLastName = (name: string): void => safe(() => window.localStorage.setItem(LAST_NAME_KEY, name), undefined);
