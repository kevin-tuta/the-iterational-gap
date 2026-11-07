import { useEffect, useState } from "react";

/**
 * Four real pages and a fallback, no router library:
 *   /             home: join a room
 *   /ABCD         a player's page for room ABCD (name form, then the lobby and game)
 *   /host         start a room: host on this device, be the big screen, or try a game with bots   (host only)
 *   /screen/ABCD  the big-screen view of room ABCD                                                 (host only)
 *   /suggestions  the suggestion box: every game idea, feature and bug sent from lobbies           (host only)
 *
 * "Host only" pages sit behind Cloudflare Access (docs/ACCESS.md), which signs people in on a full page load.
 * So reach them with `goToHostOnly`, never `navigate`, from a page that is open to everyone.
 * The big screen used to live at /ABCD/screen; that address moves to the new one.
 */
export type Route =
  | { kind: "home" }
  | { kind: "host" }
  | { kind: "suggestions" }
  | { kind: "player"; code: string }
  | { kind: "screen"; code: string }
  | { kind: "moved"; to: string }
  | { kind: "unknown" };

const CODE = /^[A-Za-z]{4}$/;

export function parseRoute(pathname: string): Route {
  const parts = pathname.split("/").filter((p) => p !== "");
  if (parts.length === 0) return { kind: "home" };
  const first = parts[0] ?? "";
  // "HOST" can't be a room code: codes have no vowels.
  if (parts.length === 1 && first === "host") return { kind: "host" };
  if (parts.length === 1 && first === "suggestions") return { kind: "suggestions" };
  if (parts.length === 2 && first === "screen" && CODE.test(parts[1]!)) return { kind: "screen", code: parts[1]!.toUpperCase() };
  if (!CODE.test(first)) return { kind: "unknown" };
  if (parts.length === 1) return { kind: "player", code: first.toUpperCase() };
  if (parts.length === 2 && parts[1] === "screen") return { kind: "moved", to: screenPath(first.toUpperCase()) };
  return { kind: "unknown" };
}

export const playerPath = (code: string): string => `/${code}`;
export const screenPath = (code: string): string => `/screen/${code}`;
export const HOST_PATH = "/host";

/** Opens a host-only page with a full page load, so Cloudflare Access can ask who is there. */
export function goToHostOnly(path: string, opts: { replace?: boolean } = {}): void {
  if (opts.replace) window.location.replace(path);
  else window.location.assign(path);
}

const NAV_EVENT = "dtg:navigate";

/** Moves to another page without a reload. */
export function navigate(path: string, opts: { replace?: boolean } = {}): void {
  if (opts.replace) window.history.replaceState(null, "", path);
  else window.history.pushState(null, "", path);
  window.dispatchEvent(new Event(NAV_EVENT));
  window.scrollTo(0, 0);
}

export function useRoute(): Route {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener("popstate", update);
    window.addEventListener(NAV_EVENT, update);
    return () => {
      window.removeEventListener("popstate", update);
      window.removeEventListener(NAV_EVENT, update);
    };
  }, []);
  return parseRoute(path);
}

/** Typing help for the room-code field: letters only, upper case, at most four. */
export function cleanCodeInput(raw: string): string {
  return raw.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 4);
}
