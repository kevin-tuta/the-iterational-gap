import { afterEach, describe, expect, it } from "vitest";
import { accessAllowed, accessConfig, accessToken, resetAccessKeys, verifyAccessToken } from "./access.js";

const TEAM = "myteam.cloudflareaccess.com";
const AUD = "aud-tag-123";
const NOW = 1_700_000_000_000;

const b64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlJson = (v: unknown): string => b64url(new TextEncoder().encode(JSON.stringify(v)));

/** A signing key pair standing in for the team's, and a fetch that serves its public half as the certs URL does. */
async function team() {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" };
  const fetched: string[] = [];
  const fetchFn = (async (url: string) => {
    fetched.push(url);
    return Response.json({ keys: [jwk] });
  }) as unknown as typeof fetch;
  const sign = async (claims: Record<string, unknown>, kid = "k1"): Promise<string> => {
    const body = `${b64urlJson({ alg: "RS256", kid })}.${b64urlJson(claims)}`;
    const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(body));
    return `${body}.${b64url(new Uint8Array(sig))}`;
  };
  const good = { aud: [AUD], iss: `https://${TEAM}`, exp: NOW / 1000 + 3600, nbf: NOW / 1000 - 10, email: "host@example.com" };
  return { fetchFn, fetched, sign, good };
}

const cfg = { teamDomain: TEAM, aud: AUD };

afterEach(() => resetAccessKeys());

describe("accessConfig", () => {
  it("is off with nothing set, broken with one value, and fills in the team domain", () => {
    expect(accessConfig({})).toBe("off");
    expect(accessConfig({ ACCESS_AUD: AUD })).toBe("broken");
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: "myteam" })).toBe("broken");
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: "myteam", ACCESS_AUD: AUD })).toEqual(cfg);
    expect(accessConfig({ ACCESS_TEAM_DOMAIN: `https://${TEAM}/`, ACCESS_AUD: AUD })).toEqual(cfg);
  });
});

describe("accessToken", () => {
  it("reads the header Access adds, or else its cookie", () => {
    expect(accessToken(new Request("https://x/", { headers: { "Cf-Access-Jwt-Assertion": "h.p.s" } }))).toBe("h.p.s");
    expect(accessToken(new Request("https://x/", { headers: { Cookie: "a=1; CF_Authorization=c.p.s; b=2" } }))).toBe("c.p.s");
    expect(accessToken(new Request("https://x/"))).toBeNull();
  });
});

describe("verifyAccessToken", () => {
  it("accepts a token the team signed for this application", async () => {
    const t = await team();
    expect(await verifyAccessToken(await t.sign(t.good), cfg, t.fetchFn, NOW)).toBe(true);
    expect(t.fetched).toEqual([`https://${TEAM}/cdn-cgi/access/certs`]);
    // The keys are kept: a second check does not fetch them again.
    expect(await verifyAccessToken(await t.sign(t.good), cfg, t.fetchFn, NOW)).toBe(true);
    expect(t.fetched).toHaveLength(1);
  });

  it("refuses another application's token, another team's, an expired one, and a forged signature", async () => {
    const t = await team();
    expect(await verifyAccessToken(await t.sign({ ...t.good, aud: ["other"] }), cfg, t.fetchFn, NOW)).toBe(false);
    expect(await verifyAccessToken(await t.sign({ ...t.good, iss: "https://evil.cloudflareaccess.com" }), cfg, t.fetchFn, NOW)).toBe(false);
    expect(await verifyAccessToken(await t.sign({ ...t.good, exp: NOW / 1000 - 1 }), cfg, t.fetchFn, NOW)).toBe(false);
    expect(await verifyAccessToken(await t.sign(t.good, "unknown-kid"), cfg, t.fetchFn, NOW)).toBe(false);
    const other = await team();
    expect(await verifyAccessToken(await other.sign(t.good), cfg, t.fetchFn, NOW)).toBe(false);
    expect(await verifyAccessToken("not-a-token", cfg, t.fetchFn, NOW)).toBe(false);
  });
});

describe("accessAllowed", () => {
  it("lets everything through when Access is not configured, and nothing when it is half configured", async () => {
    const req = new Request("https://x/api/host/rooms", { method: "POST" });
    expect(await accessAllowed(req, {})).toBe(true);
    expect(await accessAllowed(req, { ACCESS_AUD: AUD })).toBe(false);
  });

  it("needs a valid token once configured", async () => {
    const t = await team();
    const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
    expect(await accessAllowed(new Request("https://x/api/host/rooms"), env, t.fetchFn, NOW)).toBe(false);
    const req = new Request("https://x/api/host/rooms", { headers: { "Cf-Access-Jwt-Assertion": await t.sign(t.good) } });
    expect(await accessAllowed(req, env, t.fetchFn, NOW)).toBe(true);
  });
});
