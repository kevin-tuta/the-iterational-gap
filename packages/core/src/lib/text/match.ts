/**
 * Decides whether a guess "matches" the text that was drawn, for the clean-handoff bonus.
 * Lenient on purpose: case, punctuation, articles, plurals and small typos are ignored.
 */
const STOP = new Set(["a", "an", "the", "of", "on", "in", "at", "to", "with", "and", "is", "some", "his", "her", "its", "their"]);

export function normalizeText(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem);
}

function stem(w: string): string {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 3 && w.endsWith("es") && /(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

function wordsClose(a: string, b: string): boolean {
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  return longest >= 5 && levenshtein(a, b) <= 1 + Math.floor(longest / 6);
}

export function textsMatch(original: string, guess: string): boolean {
  const a = normalizeText(original);
  const b = normalizeText(guess);
  if (a.length === 0 || b.length === 0) return false;
  if (a.join(" ") === b.join(" ")) return true;
  // Share most of the meaningful words (with typo tolerance), in either direction.
  const hits = a.filter((w) => b.some((x) => wordsClose(w, x))).length;
  const coverage = hits / a.length;
  const precision = b.filter((x) => a.some((w) => wordsClose(w, x))).length / b.length;
  return coverage >= 0.66 && precision >= 0.5;
}
