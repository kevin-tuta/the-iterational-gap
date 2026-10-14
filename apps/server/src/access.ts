/**
 * Cloudflare Access in front of the host-only paths (creating a room, a big screen's socket). Access itself
 * turns away anyone not on its policy; this check makes the Worker refuse a request that did not come through
 * Access at all (the workers.dev address, or a route someone forgot to cover).
 *
 * Off unless both ACCESS_TEAM_DOMAIN and ACCESS_AUD are set, so `pnpm server:dev` works without an account.
 * With only one set, every host-only request is refused: a half-done setup must not leave the door open.
 */

export interface AccessEnv {
  /** The Zero Trust team domain, e.g. "myteam.cloudflareaccess.com" (just "myteam" works too). */
  ACCESS_TEAM_DOMAIN?: string;
  /** The Access application's Audience (AUD) tag. */
  ACCESS_AUD?: string;
}

export type AccessConfig = { teamDomain: string; aud: string };

/** The config to check against, "off" when neither value is set, or "broken" when only one is. */
export function accessConfig(env: AccessEnv): AccessConfig | "off" | "broken" {
  const team = env.ACCESS_TEAM_DOMAIN?.trim() ?? "";
  const aud = env.ACCESS_AUD?.trim() ?? "";
  if (!team && !aud) return "off";
  if (!team || !aud) return "broken";
  const host = team.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return { teamDomain: host.includes(".") ? host : `${host}.cloudflareaccess.com`, aud };
}

/** Access's token for this request: the header Access adds, or its cookie. */
export function accessToken(request: Request): string | null {
  const header = request.headers.get("Cf-Access-Jwt-Assertion");
  if (header) return header;
  const cookie = request.headers.get("Cookie") ?? "";
  const m = /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(cookie);
  return m ? m[1]! : null;
}

// The team's signing keys, kept in this isolate for a while. Access rotates them every few weeks and publishes
// the next one ahead of time, so a key id we have not seen means it is time to fetch again.
const KEYS_TTL_MS = 60 * 60 * 1000;
let keyCache: { team: string; at: number; keys: Map<string, CryptoKey> } | null = null;

async function signingKey(cfg: AccessConfig, kid: string, fetchFn: typeof fetch, now: number): Promise<CryptoKey | null> {
  const fresh = keyCache && keyCache.team === cfg.teamDomain && now - keyCache.at < KEYS_TTL_MS;
  if (fresh && keyCache!.keys.has(kid)) return keyCache!.keys.get(kid)!;
  const res = await fetchFn(`https://${cfg.teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) return null;
  const body = (await res.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of body.keys ?? []) {
    if (!jwk.kid || jwk.kty !== "RSA") continue;
    keys.set(jwk.kid, await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
  }
  keyCache = { team: cfg.teamDomain, at: now, keys };
  return keys.get(kid) ?? null;
}

const b64urlBytes = (s: string): Uint8Array => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const b64urlJson = (s: string): unknown => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

/** Whether the token is one Access issued for this application, and still valid. */
export async function verifyAccessToken(token: string, cfg: AccessConfig, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<boolean> {
  try {
    const [h, p, sig] = token.split(".");
    if (!h || !p || !sig) return false;
    const header = b64urlJson(h) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || !header.kid) return false;
    const key = await signingKey(cfg, header.kid, fetchFn, now);
    if (!key) return false;
    const signed = new TextEncoder().encode(`${h}.${p}`);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(sig), signed))) return false;
    const claims = b64urlJson(p) as { aud?: string | string[]; iss?: string; exp?: number; nbf?: number };
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const secs = now / 1000;
    return (
      auds.includes(cfg.aud) &&
      claims.iss === `https://${cfg.teamDomain}` &&
      typeof claims.exp === "number" &&
      claims.exp > secs &&
      (claims.nbf === undefined || claims.nbf <= secs + 60)
    );
  } catch {
    return false;
  }
}

/** Whether a host-only request may go ahead. */
export async function accessAllowed(request: Request, env: AccessEnv, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<boolean> {
  const cfg = accessConfig(env);
  if (cfg === "off") return true;
  if (cfg === "broken") return false;
  const token = accessToken(request);
  return token !== null && verifyAccessToken(token, cfg, fetchFn, now);
}

/** For tests: forget the cached keys. */
export function resetAccessKeys(): void {
  keyCache = null;
}
