import { AvatarSchema, type Avatar } from "@dtg/protocol";
import type { KeyValueStore } from "./seat.js";

/**
 * The avatar this device last used, offered again in every new room so players don't recreate it.
 * Only drawn or ready-made avatars exist (no photos), and it stays in this browser's storage.
 */
const KEY = "dtg:avatar";

export function loadAvatarFrom(store: KeyValueStore | null): Avatar | null {
  if (!store) return null;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    const parsed = AvatarSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.kind !== "none" ? parsed.data : null;
  } catch {
    return null; // unreadable or from an older version: start fresh
  }
}

export function saveAvatarTo(store: KeyValueStore | null, avatar: Avatar | null): void {
  if (!store) return;
  try {
    if (avatar && avatar.kind !== "none") store.setItem(KEY, JSON.stringify(avatar));
    else store.removeItem(KEY);
  } catch {
    // Storage full or blocked: the avatar still works for this room.
  }
}

const local = (): KeyValueStore | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
export const loadAvatar = (): Avatar | null => loadAvatarFrom(local());
export const saveAvatar = (avatar: Avatar | null): void => saveAvatarTo(local(), avatar);
