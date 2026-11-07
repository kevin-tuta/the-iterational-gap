import { isWord } from "@dtg/core";
import { accessAllowed } from "./access.js";
import { generateRoomCode, normalizeRoomCode, secureInt } from "./codes.js";
import { passcodeGate } from "./passcode.js";
import { RateLimiter } from "./rate-limit.js";
import type { Env } from "./room-do.js";
import { parseSuggestion } from "./suggestions.js";

export { RoomDO } from "./room-do.js";
export { SuggestionsDO } from "./suggestions-do.js";

/**
 * The Worker: creates rooms and routes WebSocket upgrades to the right room. Nothing about the
 * game lives here.
 *
 *   GET  /api/host/session          is this device signed in to host? → { ok, passcode }
 *   POST /api/host/login            { passcode } → signs this device in to host (sets a cookie)
 *   POST /api/host/rooms            create a room → { code }                     (host only)
 *   GET  /api/host/rooms/:code/ws   WebSocket upgrade for a big screen            (host only)
 *   GET  /api/rooms/:code           does it exist? → { exists }
 *   GET  /api/rooms/:code/ws        WebSocket upgrade for a player
 *   GET  /api/words/:word           is it in the word list? → { word, valid } (for the rule book's "Check a word")
 *   POST /api/suggestions           { kind, text, name?, room? } → { ok } (a game idea, bug or feature, from the lobby)
 *   GET  /api/host/suggestions      every suggestion, newest first → { suggestions } (host only)
 *   DELETE /api/host/suggestions/:id  removes one                   (host only)
 *   GET  /api/health                → { ok: true }
 *
 * "Host only" paths sit behind Cloudflare Access and/or a host passcode (see access.ts, passcode.ts and
 * docs/ACCESS.md); players never need them.
 * Anything else under /api is a 404. The web client's files are static assets served by the platform
 * (see `assets` in wrangler.jsonc), so this Worker never sees those requests.
 */

// Per-IP limits, kept in this isolate's memory. They stop floods from one source; they are not a global quota.
const clock = () => Date.now();
const createLimiter = new RateLimiter({ capacity: 5, refillPerSec: 5 / 60 }, clock); // 5 rooms, then 5 per minute
const lookupLimiter = new RateLimiter({ capacity: 30, refillPerSec: 1 }, clock);
const connectLimiter = new RateLimiter({ capacity: 20, refillPerSec: 20 / 60 }, clock);
const suggestLimiter = new RateLimiter({ capacity: 5, refillPerSec: 1 / 60 }, clock); // 5, then 1 a minute

const MAX_CODE_ATTEMPTS = 8;
const json = (body: unknown, status = 200) => Response.json(body, { status });
const clientIp = (req: Request) => req.headers.get("CF-Connecting-IP") ?? "unknown";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/health") return json({ ok: true });

    if (path.startsWith("/api/host/") && !(await accessAllowed(request, env))) return json({ error: "forbidden" }, 403);

    if (path.startsWith("/api/host/")) {
      const gate = await passcodeGate(request, env);
      if (gate) return gate;
    }

    if (path === "/api/suggestions") {
      if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
      if (!suggestLimiter.take(clientIp(request))) return json({ error: "rateLimited" }, 429);
      const body: unknown = await request.json().catch(() => null);
      const s = parseSuggestion(body);
      if (!s) return json({ error: "badSuggestion" }, 400);
      await suggestionBox(env).add(s);
      return json({ ok: true });
    }

    if (path === "/api/host/suggestions") {
      if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
      return json({ suggestions: await suggestionBox(env).list() });
    }

    const sd = /^\/api\/host\/suggestions\/(\d+)$/.exec(path);
    if (sd) {
      if (request.method !== "DELETE") return json({ error: "method not allowed" }, 405);
      await suggestionBox(env).remove(Number(sd[1]));
      return json({ ok: true });
    }

    if (path === "/api/host/rooms") {
      if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
      if (!createLimiter.take(clientIp(request))) return json({ error: "rateLimited" }, 429);
      return createRoom(env);
    }

    const w = /^\/api\/words\/([^/]+)$/.exec(path);
    if (w) {
      if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
      if (!lookupLimiter.take(clientIp(request))) return json({ error: "rateLimited" }, 429);
      const word = decodeURIComponent(w[1]!).trim().toUpperCase();
      return json({ word, valid: /^[A-Z]{2,15}$/.test(word) && isWord(word) });
    }

    // The room's Durable Object tells the two sockets apart by this path: only the host one may join as a big screen.
    const m = /^\/api\/(host\/)?rooms\/([^/]+)(\/ws)?$/.exec(path);
    if (m && (m[3] || !m[1])) {
      const code = normalizeRoomCode(decodeURIComponent(m[2]!));
      if (!code) return json({ error: "badCode" }, 400);
      const stub = env.ROOM.get(env.ROOM.idFromName(code));

      if (m[3]) {
        if (request.headers.get("Upgrade") !== "websocket") return json({ error: "expected websocket" }, 426);
        // Browsers do not apply CORS to WebSockets, so refuse pages served from other sites.
        const origin = request.headers.get("Origin");
        if (origin && new URL(origin).host !== url.host) return json({ error: "forbidden origin" }, 403);
        if (!connectLimiter.take(clientIp(request))) return json({ error: "rateLimited" }, 429);
        return stub.fetch(request);
      }

      if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
      if (!lookupLimiter.take(clientIp(request))) return json({ error: "rateLimited" }, 429);
      return stub.fetch("https://room/exists");
    }

    return json({ error: "not found" }, 404);
  },
} satisfies ExportedHandler<Env>;

const suggestionBox = (env: Env) => env.SUGGESTIONS.get(env.SUGGESTIONS.idFromName("all"));

/** Picks a free code: each attempt asks that code's room to initialise, and a taken code answers 409. */
async function createRoom(env: Env): Promise<Response> {
  for (let i = 0; i < MAX_CODE_ATTEMPTS; i++) {
    const code = generateRoomCode(secureInt);
    const stub = env.ROOM.get(env.ROOM.idFromName(code));
    const res = await stub.fetch("https://room/init", { method: "POST" });
    if (res.ok) return json({ code });
    if (res.status !== 409) return json({ error: "could not create room" }, 500);
  }
  return json({ error: "no free room code, try again" }, 503);
}
