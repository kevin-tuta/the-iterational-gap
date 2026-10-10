/**
 * Full screen for the game: Android phones and tablets, and computers, support it for any page; iPhones
 * don't (Safari only allows it for videos), so there the button simply doesn't show. Adding the game to
 * the home screen on Android also opens it full screen (see the manifest in build.mjs).
 */
export const fullscreenSupported = (): boolean =>
  typeof document !== "undefined" && document.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === "function";

export const isFullscreen = (): boolean => typeof document !== "undefined" && document.fullscreenElement !== null;

export async function toggleFullscreen(): Promise<void> {
  try {
    if (isFullscreen()) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {
    // Refused (not from a tap, or blocked by the browser): nothing to do.
  }
}

/** Calls `fn` whenever full screen turns on or off. */
export function onFullscreenChange(fn: () => void): () => void {
  document.addEventListener("fullscreenchange", fn);
  return () => document.removeEventListener("fullscreenchange", fn);
}
