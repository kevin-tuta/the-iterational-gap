import { useCallback, useEffect, useState } from "react";
import { browserFocusEnv, enterFullscreen, exitFullscreen, focusOption, isFullscreen, type FocusOption, type FullscreenDoc } from "./focus.js";

export interface FocusMode {
  option: FocusOption;
  /** True while the page is full screen. */
  active: boolean;
  /** Call from a tap. */
  enter(): void;
  exit(): void;
}

/** Full-screen state for the whole page, kept in sync when the player leaves it with back or Esc. */
export function useFocusMode(): FocusMode {
  const [env] = useState(browserFocusEnv);
  const doc = env.doc;
  const [active, setActive] = useState(() => isFullscreen(doc));

  useEffect(() => {
    const update = (): void => setActive(isFullscreen(doc));
    document.addEventListener("fullscreenchange", update);
    document.addEventListener("webkitfullscreenchange", update);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      document.removeEventListener("webkitfullscreenchange", update);
    };
  }, [doc]);

  const enter = useCallback(() => {
    void enterFullscreen(doc).then((ok) => {
      if (ok) lockPortrait();
    });
  }, [doc]);
  const exit = useCallback(() => void exitFullscreen(doc as FullscreenDoc), [doc]);

  return { option: focusOption(env), active, enter, exit };
}

/** Phones only: keep the game upright while full screen (Android; elsewhere this quietly does nothing). */
function lockPortrait(): void {
  try {
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    if (navigator.maxTouchPoints > 0 && typeof orientation?.lock === "function") void orientation.lock("portrait").catch(() => undefined);
  } catch {
    // Not supported.
  }
}
