/**
 * The plain HTTP calls the Worker offers, and the WebSocket address of a room. Paths under /api/host are host
 * only (behind Cloudflare Access and/or the host passcode): creating a room, and a big screen's socket.
 */

/** Whether this device may host: yes, it needs the passcode, it is turned away (Access), or the server can't be reached. */
export type HostSession = "ok" | "passcode" | "forbidden" | "unreachable";

export async function hostSession(fetchFn: typeof fetch = fetch): Promise<HostSession> {
  try {
    const res = await fetchFn("/api/host/session");
    if (res.status === 403) return "forbidden";
    if (!res.ok) return "unreachable";
    const body = (await res.json()) as { ok?: unknown };
    return body.ok === true ? "ok" : "passcode";
  } catch {
    return "unreachable";
  }
}

/** Signs this device in to host with the passcode. */
export async function hostLogin(passcode: string, fetchFn: typeof fetch = fetch): Promise<"ok" | "wrong" | "rateLimited" | "failed"> {
  try {
    const res = await fetchFn("/api/host/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode }) });
    if (res.ok) return "ok";
    if (res.status === 401) return "wrong";
    if (res.status === 429) return "rateLimited";
    return "failed";
  } catch {
    return "failed";
  }
}

export type CreateResult = { ok: true; code: string } | { ok: false; reason: "rateLimited" | "failed" };
export type LookupResult = "exists" | "missing" | "unreachable";

export async function createRoom(fetchFn: typeof fetch = fetch): Promise<CreateResult> {
  try {
    const res = await fetchFn("/api/host/rooms", { method: "POST" });
    if (res.status === 429) return { ok: false, reason: "rateLimited" };
    if (!res.ok) return { ok: false, reason: "failed" };
    const body = (await res.json()) as { code?: unknown };
    return typeof body.code === "string" && body.code.length > 0 ? { ok: true, code: body.code } : { ok: false, reason: "failed" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function lookupRoom(code: string, fetchFn: typeof fetch = fetch): Promise<LookupResult> {
  try {
    const res = await fetchFn(`/api/rooms/${encodeURIComponent(code)}`);
    // 400 means the code isn't even shaped like one (wrong letters); to the player that is the same as "no such room".
    if (res.status === 400 || res.status === 404) return "missing";
    if (!res.ok) return "unreachable";
    const body = (await res.json()) as { exists?: unknown };
    return body.exists === true ? "exists" : "missing";
  } catch {
    return "unreachable";
  }
}

/** Asks the server whether a word is in the word list ("failed" when it can't be reached). */
export async function checkWord(word: string, fetchFn: typeof fetch = fetch): Promise<"valid" | "unknown" | "failed"> {
  try {
    const res = await fetchFn(`/api/words/${encodeURIComponent(word)}`);
    if (!res.ok) return "failed";
    const body = (await res.json()) as { valid?: unknown };
    return body.valid === true ? "valid" : "unknown";
  } catch {
    return "failed";
  }
}

/** ws:// or wss:// address of a room's socket, on the same host as the page: a big screen has its own, host-only one. */
export function roomSocketUrl(code: string, loc: { protocol: string; host: string }, role: "player" | "display" = "player"): string {
  const scheme = loc.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${loc.host}/api/${role === "display" ? "host/" : ""}rooms/${encodeURIComponent(code)}/ws`;
}

export type SuggestionKind = "game" | "bug" | "feature";
export interface Suggestion {
  id: number;
  at: number;
  kind: SuggestionKind;
  text: string;
  name: string | null;
  room: string | null;
}

/** Drops a game idea, bug or feature in the suggestion box, which the owner reads later. */
export async function sendSuggestion(s: { kind: SuggestionKind; text: string; name?: string | null; room?: string | null }, fetchFn: typeof fetch = fetch): Promise<"ok" | "rateLimited" | "failed"> {
  try {
    const res = await fetchFn("/api/suggestions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) });
    if (res.ok) return "ok";
    return res.status === 429 ? "rateLimited" : "failed";
  } catch {
    return "failed";
  }
}

/** Every suggestion, newest first (host only). Null when they can't be fetched. */
export async function listSuggestions(fetchFn: typeof fetch = fetch): Promise<Suggestion[] | null> {
  try {
    const res = await fetchFn("/api/host/suggestions");
    if (!res.ok) return null;
    const body = (await res.json()) as { suggestions?: unknown };
    return Array.isArray(body.suggestions) ? (body.suggestions as Suggestion[]) : null;
  } catch {
    return null;
  }
}

export async function deleteSuggestion(id: number, fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    return (await fetchFn(`/api/host/suggestions/${id}`, { method: "DELETE" })).ok;
  } catch {
    return false;
  }
}
