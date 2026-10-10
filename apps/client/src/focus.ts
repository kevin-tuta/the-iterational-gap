/**
 * Focus mode: keeping players inside the game instead of the browser around it.
 *
 * What browsers allow:
 *   - Android, iPad and computers have a real full-screen mode (the Fullscreen API). A page may only enter
 *     it from a tap, and the player leaves it with the system back gesture or Esc.
 *   - iPhone Safari has no full-screen mode for pages. The only browser-free view is the game added to the
 *     Home Screen, which opens like an app (see the web app manifest written by build.mjs).
 * These helpers take the document, window and navigator as arguments so they can be tested without a browser.
 */

/** The slice of Document the full-screen helpers use (standard and the older WebKit names, for iPad Safari). */
export interface FullscreenDoc {
  fullscreenEnabled?: boolean;
  fullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  exitFullscreen?: () => Promise<void>;
  webkitExitFullscreen?: () => void;
  documentElement: {
    requestFullscreen?: (options?: FullscreenOptions) => Promise<void>;
    webkitRequestFullscreen?: () => void;
  };
}

export type FocusOption =
  /** Full screen is available: offer a button. */
  | "fullscreen"
  /** Already running from the Home Screen with no browser bars: nothing to offer. */
  | "standalone"
  /** iPhone in Safari: the only way is Add to Home Screen. */
  | "homeScreen"
  /** Nothing can be done (old or locked-down browser). */
  | "none";

export interface FocusEnv {
  doc: FullscreenDoc;
  /** True when opened from the Home Screen (display-mode: standalone/fullscreen, or iOS navigator.standalone). */
  standalone: boolean;
  userAgent: string;
  maxTouchPoints: number;
}

export function canFullscreen(doc: FullscreenDoc): boolean {
  const el = doc.documentElement;
  return (doc.fullscreenEnabled === true && typeof el.requestFullscreen === "function") || (doc.webkitFullscreenEnabled === true && typeof el.webkitRequestFullscreen === "function");
}

export function isFullscreen(doc: FullscreenDoc): boolean {
  return (doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null) !== null;
}

/** iPhone or iPod (not iPad: iPads report a Mac user agent with touch, and do support full screen). */
export function isIPhone(userAgent: string): boolean {
  return /\b(iPhone|iPod)\b/.test(userAgent);
}

export function focusOption(env: FocusEnv): FocusOption {
  if (env.standalone) return "standalone";
  if (canFullscreen(env.doc)) return "fullscreen";
  if (isIPhone(env.userAgent)) return "homeScreen";
  return "none";
}

/** Asks for full screen. Must be called from a tap or click. Resolves false if the browser refused. */
export async function enterFullscreen(doc: FullscreenDoc): Promise<boolean> {
  const el = doc.documentElement;
  try {
    if (typeof el.requestFullscreen === "function") await el.requestFullscreen({ navigationUI: "hide" });
    else if (typeof el.webkitRequestFullscreen === "function") el.webkitRequestFullscreen();
    else return false;
  } catch {
    return false;
  }
  return true;
}

export async function exitFullscreen(doc: FullscreenDoc): Promise<void> {
  if (!isFullscreen(doc)) return;
  try {
    if (typeof doc.exitFullscreen === "function") await doc.exitFullscreen();
    else doc.webkitExitFullscreen?.();
  } catch {
    // Already leaving.
  }
}

/** The browser's own environment. */
export function browserFocusEnv(): FocusEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  const media = (q: string): boolean => {
    try {
      return window.matchMedia(q).matches;
    } catch {
      return false;
    }
  };
  return {
    doc: document as unknown as FullscreenDoc,
    standalone: nav.standalone === true || media("(display-mode: standalone)") || media("(display-mode: fullscreen)"),
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
  };
}
