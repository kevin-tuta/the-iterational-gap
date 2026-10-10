/**
 * Family-mode profanity filter for prompts, guesses, names and comments.
 * Matches whole words after undoing common character swaps (0→o, 1→i, $→s, @→a …) and
 * collapsing repeated letters, then masks the word with asterisks.
 * The list is deliberately short and mild-to-strong English; extend it as playtests demand.
 */
const BLOCKED = [
  "ass", "asshole", "bastard", "bitch", "bollocks", "bullshit", "cock", "crap", "cunt", "damn", "dick",
  "dickhead", "dildo", "douche", "fag", "faggot", "fuck", "fucker", "fucking", "goddamn", "jackass",
  "jerkoff", "motherfucker", "nazi", "nigga", "nigger", "penis", "piss", "porn", "prick", "pussy",
  "rape", "retard", "shit", "shitty", "slut", "tits", "twat", "vagina", "wank", "wanker", "whore",
];

const SWAPS: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "|": "i" };

function normalize(word: string): string {
  let out = "";
  for (const ch of word.toLowerCase()) out += SWAPS[ch] ?? ch;
  return out.replace(/[^a-z]/g, "").replace(/(.)\1+/g, "$1");
}

const blockedNormalized = new Set(BLOCKED.map(normalize));
/** Stems that are blocked as prefixes too (fuckwit, shithead …). */
const STEMS = ["fuck", "shit", "cunt", "nigg", "fag", "bitch", "whore", "slut", "wank"].map(normalize);

export function isBlockedWord(word: string): boolean {
  const n = normalize(word);
  if (!n) return false;
  if (blockedNormalized.has(n)) return true;
  if (n.endsWith("s") && blockedNormalized.has(n.slice(0, -1))) return true;
  return STEMS.some((s) => n.startsWith(s));
}

/** Masks blocked words. Returns the text unchanged when nothing matched. */
export function familyFilter(text: string): string {
  return text.replace(/[\p{L}\p{N}@$!|]+/gu, (w) => (isBlockedWord(w) ? "*".repeat(w.length) : w));
}

export function containsBlocked(text: string): boolean {
  return familyFilter(text) !== text;
}
