import { useEffect, useState } from "react";

/**
 * Three real pages and a fallback, no router library:
 *   /            home: host, join or big screen
 *   /ABCD        a player's page for room ABCD (name form, then the lobby and game)
 *   /ABCD/screen the big-screen view of room ABCD
 */
export type Route =
  | { kind: "home" }
  | { kind: "player"; code: string }
  | { kind: "screen"; code: string }
  | { kind: "unknown" };

export function parseRoute(pathname: string): Route {
  const parts = pathname.split("/").filter((p) => p !== "");
  if (parts.length === 0) return { kind: "home" };
  const code = parts[0] ?? "";
  if (!/^[A-Za-z]{4}$/.test(code)) return { kind: "unknown" };
  if (parts.length === 1) return { kind: "player", code: code.toUpperCase() };
  if (parts.length === 2 && parts[1] === "screen") return { kind: "screen", code: code.toUpperCase() };
  return { kind: "unknown" };
}

export const playerPath = (code: string): string => `/${code}`;
export const screenPath = (code: string): string => `/${code}/screen`;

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
