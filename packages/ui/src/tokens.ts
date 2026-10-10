/** Design tokens, taken from the drawing-screen mockups. One dark theme for v1. */
export const color = {
  bg: "#111214",
  bgDeep: "#0B0C0E",
  panel: "#16171A",
  raised: "#1C1D21",
  line: "#26282E",
  control: "#34363D",
  controlBorder: "#4A4D55",
  text: "#F2F2F0",
  textMuted: "#A3A6AE",
  textFaint: "#8E9196",
  accent: "#FF7A45",
  accentHover: "#FF9B70",
  accentSoft: "rgba(255,122,69,0.16)",
  onAccent: "#111214",
  danger: "#F28B82",
  paper: "#FFFFFF",
} as const;

export const radius = { sm: 6, md: 12, lg: 16, sheet: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32 } as const;
export const font = {
  family: "Sora, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  size: { label: 11, small: 13, body: 14, button: 15, title: 20, hero: 28 },
} as const;

/** Breakpoints for the three drawing layouts (phone bottom sheet, tablet rails, PC labelled rails). */
export const layout = { tabletMin: 700, pcMin: 1100 } as const;

/** Every token as CSS custom properties, for plain-DOM pages and the React client alike. */
export function tokensCss(): string {
  const vars: string[] = [];
  for (const [k, v] of Object.entries(color)) vars.push(`--c-${kebab(k)}:${v}`);
  for (const [k, v] of Object.entries(radius)) vars.push(`--r-${k}:${v}px`);
  for (const [k, v] of Object.entries(space)) vars.push(`--s-${k}:${v}px`);
  vars.push(`--font:${font.family}`);
  return `:root{${vars.join(";")}}`;
}

function kebab(s: string): string {
  return s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}
