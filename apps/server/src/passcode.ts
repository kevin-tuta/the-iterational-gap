/**
 * A host passcode: a free stand-in for Cloudflare Access on the host-only paths, for a game on its workers.dev
 * address (Access can only put a login in front of a whole workers.dev address, players' pages included).
 *
 * The passcode is a Worker secret, HOST_PASSCODE. A host types it once on a device; the Worker answers with a
 * cookie that only works for the host-only paths (/api/host/…) and holds a keyed hash of the passcode, never the
 * passcode itself. A big screen's socket carries the cookie like any other request, so nothing secret goes in a
 * URL. Changing the secret turns every old cookie away.
 *
 * Off when HOST_PASSCODE isn't set, so `pnpm server:dev` works as before. It sits beside the Access check: with
 * both set, a host request needs both.
 */

import { RateLimiter } from "./rate-limit.js";

export interface PasscodeEnv {
  HOST_PASSCODE?: string;
}

export const HOST_COOKIE = "dtg_host";
/** A device stays signed in for a year, or until the passcode changes. */
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

const b64url = (bytes: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** The passcode as set, or null when there is none. */
export const passcodeOf = (env: PasscodeEnv): string | null => {
  const p = env.HOST_PASSCODE?.trim() ?? "";
  return p === "" ? null : p;
};

/** What a signed-in host's cookie holds for this passcode. */
export async function hostToken(passcode: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(passcode), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("game-room-host")));
}

/** Compares two strings without stopping at the first difference, so timing gives nothing away. */
export function sameText(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const cookieValue = (request: Request): string | null => {
  const m = new RegExp(`(?:^|;\\s*)${HOST_COOKIE}=([^;]+)`).exec(request.headers.get("Cookie") ?? "");
  return m ? m[1]! : null;
};

/** Whether a host-only request may go ahead: always without a passcode set, otherwise with the right cookie. */
export async function passcodeAllowed(request: Request, env: PasscodeEnv): Promise<boolean> {
  const passcode = passcodeOf(env);
  if (passcode === null) return true;
  const got = cookieValue(request);
  return got !== null && sameText(got, await hostToken(passcode));
}

/** The Set-Cookie header that signs a device in (or, with no token, out). */
export function hostCookie(token: string | null, secure: boolean): string {
  const parts = [`${HOST_COOKIE}=${token ?? ""}`, "Path=/api/host", "HttpOnly", "SameSite=Strict", `Max-Age=${token === null ? 0 : COOKIE_MAX_AGE}`];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/** Checks a typed passcode: the cookie to set when it is right, or null. */
export async function login(typed: string, env: PasscodeEnv): Promise<string | null> {
  const passcode = passcodeOf(env);
  if (passcode === null) return null;
  return sameText(typed.trim(), passcode) ? hostToken(passcode) : null;
}

// Wrong guesses from one address: five, then one every 30 seconds (kept in this isolate's memory, like the other limits).
const loginLimiter = new RateLimiter({ capacity: 5, refillPerSec: 1 / 30 }, () => Date.now());
const json = (body: unknown, status = 200, headers?: HeadersInit) => Response.json(body, { status, ...(headers ? { headers } : {}) });

/**
 * The passcode's part of a host-only request: answers the two passcode routes, refuses any other host-only
 * request from a device that isn't signed in, and returns null to let the request go on.
 *
 *   GET  /api/host/session   → { ok, passcode }: whether this device may host, and whether a passcode is set at all
 *   POST /api/host/login     { passcode } → signs this device in (sets the cookie), or 401
 */
export async function passcodeGate(request: Request, env: PasscodeEnv, limiter: RateLimiter = loginLimiter): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === "/api/host/session") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
    return json({ ok: await passcodeAllowed(request, env), passcode: passcodeOf(env) !== null });
  }
  if (url.pathname === "/api/host/login") {
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
    if (!limiter.take(request.headers.get("CF-Connecting-IP") ?? "unknown")) return json({ error: "rateLimited" }, 429);
    const body = (await request.json().catch(() => null)) as { passcode?: unknown } | null;
    const token = typeof body?.passcode === "string" && body.passcode.length <= 200 ? await login(body.passcode, env) : null;
    if (token === null) return json({ error: "wrongPasscode" }, 401);
    return json({ ok: true }, 200, { "Set-Cookie": hostCookie(token, url.protocol === "https:") });
  }
  return (await passcodeAllowed(request, env)) ? null : json({ error: "passcode" }, 401);
}
