/** The two plain HTTP calls the Worker offers, and the WebSocket address of a room. */

export type CreateResult = { ok: true; code: string } | { ok: false; reason: "rateLimited" | "failed" };
export type LookupResult = "exists" | "missing" | "unreachable";

export async function createRoom(fetchFn: typeof fetch = fetch): Promise<CreateResult> {
  try {
    const res = await fetchFn("/api/rooms", { method: "POST" });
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

/** ws:// or wss:// address of a room's socket, on the same host as the page. */
export function roomSocketUrl(code: string, loc: { protocol: string; host: string }): string {
  const scheme = loc.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${loc.host}/api/rooms/${encodeURIComponent(code)}/ws`;
}
