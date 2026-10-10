import { create } from "qrcode";

/** A square grid of modules; `get(row, col)` is true for a dark one. */
export interface QrMatrix {
  size: number;
  get(row: number, col: number): boolean;
}

interface ModulesLike {
  size: number;
  get(row: number, col: number): unknown;
}

/** Encodes text as a QR code (error correction M: survives a smudge, stays easy to scan from across a room). */
export function qrMatrix(text: string): QrMatrix {
  const modules = create(text, { errorCorrectionLevel: "M" }).modules as unknown as ModulesLike;
  return { size: modules.size, get: (r, c) => Boolean(modules.get(r, c)) };
}

/**
 * SVG path data for the dark modules, one rectangle per horizontal run so the markup stays small
 * (a 29×29 code is a few hundred characters). Coordinates are in module units.
 */
export function matrixPath(m: QrMatrix): string {
  const parts: string[] = [];
  for (let r = 0; r < m.size; r++) {
    let c = 0;
    while (c < m.size) {
      if (!m.get(r, c)) {
        c++;
        continue;
      }
      const start = c;
      while (c < m.size && m.get(r, c)) c++;
      parts.push(`M${start} ${r}h${c - start}v1h-${c - start}z`);
    }
  }
  return parts.join("");
}

/** Blank border around the code, in modules. Scanners need at least 4. */
export const QUIET_ZONE = 4;
