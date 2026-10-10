/**
 * The address the QR code and the "join at" line point to.
 *
 * Normally that is the page's own origin. On a development machine the page is open at
 * http://localhost:8787, which a phone can't reach, so the big screen lets you type the computer's
 * network address instead and remembers it.
 */

export function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return h === "localhost" || h.endsWith(".localhost") || h === "::1" || h === "0.0.0.0" || /^127\./.test(h);
}

/**
 * Turns what someone typed ("192.168.1.20:8787", "http://laptop.local:8787/") into a clean origin,
 * or null if it isn't an address a phone could use.
 */
export function normalizeBase(input: string): string | null {
  const text = input.trim();
  if (text === "") return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.hostname === "" || isLoopbackHost(url.hostname)) return null;
  return url.origin;
}

export const joinUrl = (base: string, code: string): string => `${base}/${code}`;

/** "192.168.1.20:8787": the address without the scheme, for reading aloud or typing. */
export const readableBase = (base: string): string => base.replace(/^https?:\/\//, "");

/** "192.168.1.20:8787/ABCD": the full link without the scheme. */
export const readableJoinUrl = (base: string, code: string): string => `${readableBase(base)}/${code}`;
