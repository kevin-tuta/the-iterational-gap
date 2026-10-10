/**
 * Room codes: four consonants, easy to read aloud and to type on a phone. No vowels, so a code
 * never spells a word; no digits and no L or Y, so nothing is mistaken for 1, 0 or a vowel.
 */
export const CODE_ALPHABET = "BCDFGHJKMNPQRSTVWXZ";
export const CODE_LENGTH = 4;

/** `randomInt(n)` must return a uniform integer in [0, n). */
export function generateRoomCode(randomInt: (n: number) => number): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]!;
  return code;
}

/** Uppercases and strips spaces and dashes, so "abcd", "AB CD" and "ab-cd" all work. Null if not a valid code. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null;
  return code;
}

/** Uniform random integer from the platform's secure random source (works in Workers and Node 22). */
export function secureInt(n: number): number {
  // Rejection sampling avoids modulo bias.
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0]! < limit) return buf[0]! % n;
  }
}
