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

/**
 * The seat this device last had in a room, kept in localStorage so it survives closing the tab and even
 * pressing Leave: coming back to the room (QR code or code) offers "Return to game". Forgotten after a
 * while, or when the player is removed.
 */
export interface RememberedSeat {
  token: string;
  name: string;
}
const REMEMBER_MS = 12 * 60 * 60 * 1000;
const rememberKey = (code: string): string => `dtg:seat:${code}`;
const localStore = (): Storage | null => safe(() => window.localStorage, null);

export function rememberSeat(code: string, seat: RememberedSeat, store: KeyValueStore | null = localStore(), now = Date.now()): void {
  safe(() => store?.setItem(rememberKey(code), JSON.stringify({ ...seat, at: now })), undefined);
}

export function recallSeat(code: string, store: KeyValueStore | null = localStore(), now = Date.now()): RememberedSeat | null {
  const raw = store ? safe(() => store.getItem(rememberKey(code)), null) : null;
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<RememberedSeat & { at: number }>;
    if (typeof v.token !== "string" || typeof v.name !== "string" || typeof v.at !== "number" || now - v.at > REMEMBER_MS) return null;
    return { token: v.token, name: v.name };
  } catch {
    return null;
  }
}

export function forgetSeat(code: string, store: KeyValueStore | null = localStore()): void {
  safe(() => store?.removeItem(rememberKey(code)), undefined);
}
