import { useCallback, useState } from "react";

/** Looks for the tile board. A choice is kept on the device. */
export const TILE_THEMES = ["classic", "wood", "quartz", "marble", "lava"] as const;
export type TileTheme = (typeof TILE_THEMES)[number];

const KEY = "dtg:tiles-theme";

export function loadTileTheme(storage: Pick<Storage, "getItem"> | null = safeStorage()): TileTheme {
  try {
    const saved = storage?.getItem(KEY);
    return TILE_THEMES.find((t) => t === saved) ?? "classic";
  } catch {
    return "classic";
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useTileTheme(): [TileTheme, (t: TileTheme) => void] {
  const [theme, setTheme] = useState<TileTheme>(() => loadTileTheme());
  const pick = useCallback((t: TileTheme) => {
    setTheme(t);
    try {
      safeStorage()?.setItem(KEY, t);
    } catch {
      // Private browsing: the choice lasts for this visit.
    }
  }, []);
  return [theme, pick];
}
