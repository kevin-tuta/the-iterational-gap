/**
 * Colours: defaults, pinned swatches saved on the device, recent colours, and HSV helpers for
 * the full picker.
 *
 * The defaults come from the mockups and are spread across hue and lightness so they stay
 * distinguishable with the common colour-vision deficiencies; every swatch also has a name, so
 * no information is carried by colour alone (screen readers, tooltips).
 */
export interface NamedColor {
  hex: string;
  name: string;
}

export const DEFAULT_PALETTE: readonly NamedColor[] = [
  { hex: "#111214", name: "Black" },
  { hex: "#ffffff", name: "White" },
  { hex: "#d93b3b", name: "Red" },
  { hex: "#f5a524", name: "Amber" },
  { hex: "#f7e14b", name: "Yellow" },
  { hex: "#3fb950", name: "Green" },
  { hex: "#2f81f7", name: "Blue" },
  { hex: "#8957e5", name: "Purple" },
  { hex: "#8b5a2b", name: "Brown" },
  { hex: "#f48fb1", name: "Pink" },
  { hex: "#7cc4fa", name: "Sky blue" },
];

/** Storage that may be missing or throw (private mode, blocked site data). */
export interface KeyValueStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const PINNED_KEY = "dtg.pinnedColours.v1";
const RECENT_KEY = "dtg.recentColours.v1";
const MAX_RECENT = 6;
const MAX_PINNED = 16;

export class ColorStore {
  pinned: string[];
  recent: string[];

  constructor(private readonly store: KeyValueStore | null) {
    this.pinned = this.read(PINNED_KEY) ?? DEFAULT_PALETTE.map((c) => c.hex);
    this.recent = this.read(RECENT_KEY) ?? [];
  }

  private read(key: string): string[] | null {
    try {
      const raw = this.store?.getItem(key);
      if (!raw) return null;
      const v: unknown = JSON.parse(raw);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x)) : null;
    } catch {
      return null;
    }
  }

  private write(key: string, v: string[]): void {
    try {
      this.store?.setItem(key, JSON.stringify(v));
    } catch {
      /* storage unavailable: keep in memory */
    }
  }

  /** Records a colour the player used that is not pinned. */
  use(hex: string): void {
    hex = hex.toLowerCase();
    if (this.pinned.includes(hex)) return;
    this.recent = [hex, ...this.recent.filter((c) => c !== hex)].slice(0, MAX_RECENT);
    this.write(RECENT_KEY, this.recent);
  }

  pin(hex: string): void {
    hex = hex.toLowerCase();
    if (this.pinned.includes(hex)) return;
    this.pinned = [...this.pinned, hex].slice(-MAX_PINNED);
    this.recent = this.recent.filter((c) => c !== hex);
    this.write(PINNED_KEY, this.pinned);
    this.write(RECENT_KEY, this.recent);
  }

  unpin(hex: string): void {
    this.pinned = this.pinned.filter((c) => c !== hex.toLowerCase());
    this.write(PINNED_KEY, this.pinned);
  }

  resetPinned(): void {
    this.pinned = DEFAULT_PALETTE.map((c) => c.hex);
    this.write(PINNED_KEY, this.pinned);
  }
}

export function colorName(hex: string): string {
  const d = DEFAULT_PALETTE.find((c) => c.hex === hex.toLowerCase());
  if (d) return d.name;
  const { h, s, v } = hexToHsv(hex);
  if (v < 0.15) return "Near black";
  if (s < 0.12) return v > 0.85 ? "Near white" : "Grey";
  const names = ["Red", "Orange", "Yellow", "Lime", "Green", "Teal", "Cyan", "Sky", "Blue", "Violet", "Magenta", "Rose"];
  const tone = v < 0.45 ? "Dark " : s < 0.45 ? "Pale " : "";
  return tone + names[Math.round(h / 30) % 12]!;
}

export interface Hsv {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export function hexToHsv(hex: string): Hsv {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (u: number) => Math.round((u + m) * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function normalizeHex(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s.startsWith("#")) s = `#${s}`;
  if (/^#[0-9a-f]{3}$/.test(s)) s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return /^#[0-9a-f]{6}$/.test(s) ? s : null;
}
