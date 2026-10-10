import { familyFilter } from "./filter.js";

/** Collapses whitespace, strips control characters and trims to `max` characters. */
export function cleanText(s: string, max: number): string {
  return s
    // eslint-disable-next-line no-control-regex, no-irregular-whitespace
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Cleans user text and applies the family filter when it is on. */
export function prepareText(s: string, max: number, family: boolean): string {
  const t = cleanText(s, max);
  return family ? familyFilter(t) : t;
}

/** Makes a display name unique within the room ("Sam", "Sam 2", …). */
export function uniqueName(name: string, taken: readonly string[]): string {
  const lower = new Set(taken.map((t) => t.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const candidate = `${name.slice(0, 21)} ${i}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
}
