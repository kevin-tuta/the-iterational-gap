/**
 * The suggestion box: game ideas, bugs and features that players send from the lobby. One Durable Object
 * (named "all") keeps every suggestion in SQLite, across rooms and sessions, until the owner deletes it.
 * Sending is open to anyone; reading and deleting are host only (see index.ts).
 */

export const SUGGESTION_KINDS = ["game", "bug", "feature"] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

export const SUGGESTION_LIMITS = { textMin: 3, textMax: 600, nameMax: 24, max: 2000 } as const;

export interface NewSuggestion {
  kind: SuggestionKind;
  text: string;
  name: string | null;
  room: string | null;
}

export interface Suggestion extends NewSuggestion {
  id: number;
  at: number;
}

/** Checks what a phone sent: the suggestion to keep, or null when it isn't one. */
/** Drops control characters (line breaks too, unless `keepLines`). */
const stripControls = (t: string, keepLines: boolean): string =>
  [...t].filter((ch) => {
    const c = ch.codePointAt(0)!;
    return (c >= 32 && c !== 127) || (keepLines && c === 10);
  }).join("");

export function parseSuggestion(body: unknown): NewSuggestion | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  if (typeof b["kind"] !== "string" || !SUGGESTION_KINDS.includes(b["kind"] as SuggestionKind)) return null;
  if (typeof b["text"] !== "string") return null;
  // Control characters out (line breaks are fine), runs of spaces kept short.
  const text = stripControls(b["text"], true).replace(/[ \t]{3,}/g, "  ").trim();
  if (text.length < SUGGESTION_LIMITS.textMin || text.length > SUGGESTION_LIMITS.textMax) return null;
  const name = typeof b["name"] === "string" ? stripControls(b["name"], false).trim().slice(0, SUGGESTION_LIMITS.nameMax) || null : null;
  const room = typeof b["room"] === "string" && /^[A-Za-z]{4}$/.test(b["room"]) ? b["room"].toUpperCase() : null;
  return { kind: b["kind"] as SuggestionKind, text, name, room };
}
