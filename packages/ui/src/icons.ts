/**
 * Icon path data (24×24, stroke 1.8, round caps), from the mockups.
 * Render with `iconSvg(name)` or wrap in a React component.
 */
export const ICONS = {
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z M14 7l3 3"/>',
  marker: '<path d="M6 21h6 M8 17l-2 4 M8 17l9-9-3-3-9 9z"/>',
  highlighter: '<path d="M5 21h14 M8 17l-1 2h4l1-2 M8 17l9-9-4-4-9 9z"/>',
  brush: '<path d="M18 3l3 3-9 9-3-3z M9 12c-3 0-5 2-5 5 0 2-1 3-2 3 4 1 9 0 9-5z"/>',
  fill: '<path d="M4 11l7-7 7 7-7 7z M19 15c1 2 2 3 2 4a2 2 0 0 1-4 0c0-1 1-2 2-4z"/>',
  eraser: '<path d="M8 20h12 M4 16l9-9 6 6-7 7H8z"/>',
  shapes: '<circle cx="8" cy="8" r="4"/><rect x="12" y="12" width="8" height="8" rx="1"/>',
  undo: '<path d="M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3"/>',
  trash: '<path d="M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13"/>',
  fit: '<path d="M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5"/>',
  plus: '<path d="M12 5v14 M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  chevronUp: '<path d="M6 15l6-6 6 6"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  eyedropper: '<path d="M15 4l5 5-2 2-5-5z M13 6l-9 9v5h5l9-9"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  pause: '<path d="M8 4v16 M16 4v16"/>',
  close: '<path d="M6 6l12 12 M18 6L6 18"/>',
  download: '<path d="M12 4v11 M7 10l5 5 5-5 M5 20h14"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2z M18 14h2 M14 18h2 M18 18h2v2"/>',
  crown: '<path d="M4 18h16 M5 18L4 8l5 4 3-6 3 6 5-4-1 10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  leave: '<path d="M10 4H5v16h5 M15 8l4 4-4 4 M19 12H9"/>',
  share: '<path d="M12 15V4 M8 8l4-4 4 4 M5 13v7h14v-7"/>',
  fullscreen: '<path d="M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5"/>',
  fullscreenExit: '<path d="M9 4v5H4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  frames: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14 M16 5v14"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  musicOff: '<path d="M9 18V9 M9 5l11-2v9"/><circle cx="6.5" cy="18" r="2.5"/><path d="M3 3l18 18"/>',
  thumbUp: '<path d="M7 11v9H4v-9z M7 11l4-7c1.5 0 2.5 1 2 3l-1 4h6a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 21H7"/>',
  thumbDown: '<path d="M7 13V4H4v9z M7 13l4 7c1.5 0 2.5-1 2-3l-1-4h6a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 16.8 3H7"/>',
  sliders: '<path d="M4 7h10 M18 7h2 M4 17h4 M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  bot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4 M9 13h.01 M15 13h.01"/>',
} as const;

export type IconName = keyof typeof ICONS;

export function iconSvg(name: IconName, size = 20, extraStyle = ""): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" style="fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;${extraStyle}">${ICONS[name]}</svg>`;
}

/** Countdown ring (52×52 viewBox) as in the phone mockup. `fraction` is time remaining, 0..1. */
export function timerRingSvg(fraction: number, size = 52): string {
  const c = 2 * Math.PI * 22;
  const on = Math.max(0, Math.min(1, fraction)) * c;
  return `<svg viewBox="0 0 52 52" width="${size}" height="${size}" aria-hidden="true"><circle cx="26" cy="26" r="22" fill="none" stroke="#26282E" stroke-width="4"/><circle cx="26" cy="26" r="22" fill="none" stroke="#FF7A45" stroke-width="4" stroke-linecap="round" stroke-dasharray="${on.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 26 26)"/></svg>`;
}
