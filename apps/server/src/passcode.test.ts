import { describe, expect, it } from "vitest";
import { HOST_COOKIE, hostCookie, hostToken, login, passcodeAllowed, passcodeGate, sameText, type PasscodeEnv } from "./passcode.js";

const PASS = "lantern otter maple seven";
const env = (passcode?: string): PasscodeEnv => (passcode === undefined ? {} : { HOST_PASSCODE: passcode });
const withCookie = (value: string, url = "https://game.example/api/host/rooms"): Request => new Request(url, { method: "POST", headers: { Cookie: `other=1; ${HOST_COOKIE}=${value}` } });
/** What the Worker answers for a host-only request: the passcode's own answer, or 200 when it lets the request go on. */
const call = async (req: Request, e: PasscodeEnv): Promise<Response> => (await passcodeGate(req, e)) ?? new Response("let through");
const loginReq = (passcode: unknown, ip = "1.2.3.4"): Request =>
  new Request("https://game.example/api/host/login", { method: "POST", body: JSON.stringify({ passcode }), headers: { "CF-Connecting-IP": ip } });

describe("the host passcode", () => {
  it("is off without a secret set, so nothing changes", async () => {
    expect(await passcodeAllowed(new Request("https://game.example/api/host/rooms"), env())).toBe(true);
    expect(await passcodeAllowed(new Request("https://game.example/api/host/rooms"), env("   "))).toBe(true);
    expect(await login(PASS, env())).toBeNull();
  });

  it("lets in a device with the cookie for this passcode, and nothing else", async () => {
    const token = await hostToken(PASS);
    expect(token).not.toContain(PASS.split(" ")[0]);
    expect(await passcodeAllowed(withCookie(token), env(PASS))).toBe(true);
    expect(await passcodeAllowed(withCookie(token), env("a different passcode"))).toBe(false);
    expect(await passcodeAllowed(withCookie("nonsense"), env(PASS))).toBe(false);
    expect(await passcodeAllowed(new Request("https://game.example/api/host/rooms"), env(PASS))).toBe(false);
  });

  it("checks a typed passcode, forgiving spaces around it but not a wrong letter", async () => {
    expect(await login(`  ${PASS} `, env(PASS))).toBe(await hostToken(PASS));
    expect(await login(PASS.toUpperCase(), env(PASS))).toBeNull();
    expect(await login("", env(PASS))).toBeNull();
    expect(sameText("abc", "abc")).toBe(true);
    expect(sameText("abc", "abd")).toBe(false);
    expect(sameText("abc", "abcd")).toBe(false);
  });

  it("sets a cookie only for the host-only paths, not readable by the page, secure on https", () => {
    const c = hostCookie("tok", true);
    expect(c).toContain(`${HOST_COOKIE}=tok`);
    expect(c).toContain("Path=/api/host");
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Strict");
    expect(c).toContain("Secure");
    expect(hostCookie("tok", false)).not.toContain("Secure");
  });
});

describe("host-only requests with a passcode", () => {
  it("refuses host-only requests without it, and says a passcode is needed", async () => {
    const res = await call(new Request("https://game.example/api/host/rooms", { method: "POST" }), env(PASS));
    expect(res.status).toBe(401);
    const session = await (await call(new Request("https://game.example/api/host/session"), env(PASS))).json();
    expect(session).toEqual({ ok: false, passcode: true });
  });

  it("signs a device in with the right passcode, and then lets it host", async () => {
    const wrong = await call(loginReq("wrong", "5.5.5.5"), env(PASS));
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get("Set-Cookie")).toBeNull();
    const right = await call(loginReq(PASS, "5.5.5.6"), env(PASS));
    expect(right.status).toBe(200);
    const cookie = right.headers.get("Set-Cookie")!;
    expect(cookie).toContain(`${HOST_COOKIE}=${await hostToken(PASS)}`);
    const token = cookie.split(";")[0]!.split("=")[1]!;
    const session = await (await call(new Request("https://game.example/api/host/session", { headers: { Cookie: `${HOST_COOKIE}=${token}` } }), env(PASS))).json();
    expect(session).toEqual({ ok: true, passcode: true });
  });

  it("slows down guessing: after five wrong tries from one address, it stops checking", async () => {
    for (let i = 0; i < 5; i++) expect((await call(loginReq(`guess ${i}`, "9.9.9.9"), env(PASS))).status).toBe(401);
    expect((await call(loginReq(PASS, "9.9.9.9"), env(PASS))).status).toBe(429);
  });

  it("lets every host-only request through when no passcode is set", async () => {
    expect(await (await call(new Request("https://game.example/api/host/rooms", { method: "POST" }), env())).text()).toBe("let through");
    const session = await (await call(new Request("https://game.example/api/host/session"), env())).json();
    expect(session).toEqual({ ok: true, passcode: false });
  });
});
