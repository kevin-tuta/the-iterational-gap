/**
 * What a device remembers about its seat in a room, so a player who loses their connection comes back as
 * themselves (same name, avatar and score) instead of joining again as someone new.
 *
 * Two copies are kept:
 *   - this tab's copy, in sessionStorage: a refresh or an app switch goes straight back to the seat, and a
 *     second tab on the same computer can be a different player;
 *   - the device's copy, in localStorage: it survives the tab being closed, the phone's browser clearing the
 *     tab in the background, or the player scanning the QR code again (which opens a new tab).
 * Every write goes to both. A tab without its own seat adopts the device's one, unless another open tab is
 * still using it (see seat-presence.ts); that decision is made in PlayerPage before connecting.
 *
 * The last name used also goes in localStorage to prefill the name field in other rooms.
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

/** A seat the device remembers but this tab has not taken up yet. */
export interface RememberedSeat {
  token: string;
  name: string;
}

export interface DeviceSeat extends Seat {
  /** The device's seat for this room when this tab has none of its own, else null. */
  remembered(): RememberedSeat | null;
  /** Makes the device's seat this tab's seat (the next connection resumes it). */
  adopt(): void;
}

/**
 * This tab's seat, written through to the device's copy. Reads come from the tab only, so a tab never
 * resumes the device's seat without `adopt()`.
 */
export function deviceSeatFor(code: string, tab: KeyValueStore | null, device: KeyValueStore | null): DeviceSeat {
  const t = seatFor(code, tab);
  const d = seatFor(code, device);
  return {
    loadToken: t.loadToken,
    loadName: t.loadName,
    saveToken: (token) => {
      t.saveToken(token);
      d.saveToken(token);
    },
    saveName: (name) => {
      t.saveName(name);
      d.saveName(name);
    },
    clear: () => {
      t.clear();
      d.clear();
    },
    remembered: () => {
      if (t.loadName() !== null) return null;
      const token = d.loadToken();
      const name = d.loadName();
      return token && name ? { token, name } : null;
    },
    adopt: () => {
      const token = d.loadToken();
      const name = d.loadName();
      if (!token || !name) return;
      t.saveToken(token);
      t.saveName(name);
    },
  };
}

/** The seat for this room in this browser: sessionStorage for the tab, localStorage for the device. */
export const roomSeat = (code: string): DeviceSeat =>
  deviceSeatFor(
    code,
    safe(() => window.sessionStorage, null),
    safe(() => window.localStorage, null),
  );

const LAST_NAME_KEY = "dtg:lastName";
export const loadLastName = (): string => safe(() => window.localStorage.getItem(LAST_NAME_KEY) ?? "", "");
export const saveLastName = (name: string): void => safe(() => window.localStorage.setItem(LAST_NAME_KEY, name), undefined);
