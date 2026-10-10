import type { PresetAvatar } from "@dtg/protocol";

/**
 * The ready-made avatars: original doodle-style characters drawn as SVG on a 64×64 box. Only the id
 * travels over the network; every device draws the picture from here. Constant markup, never user input.
 */

const INK = "#111214";
const o = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
const eye = (x: number, y: number, r = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/>`;
const shine = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="0.9" fill="#fff"/>`;
const bigEye = (x: number, y: number, r = 6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${o}/>${eye(x + 0.8, y + 0.6, r * 0.45)}${shine(x - 0.4, y - 0.9)}`;
const cheeks = (y: number, dx = 13, c = "#f48fb1") => `<ellipse cx="${32 - dx}" cy="${y}" rx="3.2" ry="2" fill="${c}" opacity=".8"/><ellipse cx="${32 + dx}" cy="${y}" rx="3.2" ry="2" fill="${c}" opacity=".8"/>`;

export const PRESET_LABELS: Record<PresetAvatar, string> = {
  cat: "Cat",
  dog: "Dog",
  bear: "Bear",
  frog: "Frog",
  owl: "Owl",
  fox: "Fox",
  panda: "Panda",
  bunny: "Bunny",
  robot: "Robot",
  alien: "Alien",
  ghost: "Ghost",
  monster: "Monster",
  pumpkin: "Pumpkin",
  octopus: "Octopus",
  penguin: "Penguin",
  sun: "Sun",
};

export const PRESET_BG: Record<PresetAvatar, string> = {
  cat: "#7cc4fa",
  dog: "#f7e14b",
  bear: "#3fb950",
  frog: "#f48fb1",
  owl: "#b49cf0",
  fox: "#7cc4fa",
  panda: "#f5a524",
  bunny: "#8fd19e",
  robot: "#f7e14b",
  alien: "#b49cf0",
  ghost: "#2f81f7",
  monster: "#f7e14b",
  pumpkin: "#b49cf0",
  octopus: "#7cc4fa",
  penguin: "#f48fb1",
  sun: "#2f81f7",
};

const ART: Record<PresetAvatar, string> = {
  cat: `<path d="M15 26 L17 9 L28 19 Z M49 26 L47 9 L36 19 Z" fill="#f5a524" ${o}/><path d="M18 15 l2 7 M46 15 l-2 7" stroke="#f48fb1" stroke-width="2.4" stroke-linecap="round"/>
    <ellipse cx="32" cy="35" rx="19" ry="17" fill="#f5a524" ${o}/>${eye(25, 33)}${eye(39, 33)}${shine(24.3, 32.2)}${shine(38.3, 32.2)}
    <path d="M30 39 h4 l-2 2.4 z" fill="#f48fb1" ${o} stroke-width="1.4"/><path d="M32 41.5 q-2.5 3 -5 1 M32 41.5 q2.5 3 5 1" fill="none" ${o} stroke-width="1.8"/>
    <path d="M9 37 h9 M10 42 l8 -2 M55 37 h-9 M54 42 l-8 -2" ${o} stroke-width="1.6"/>`,
  dog: `<ellipse cx="32" cy="35" rx="17" ry="17" fill="#c98a4b" ${o}/><path d="M16 22 q-8 4 -6 18 q5 2 9 -6 z M48 22 q8 4 6 18 q-5 2 -9 -6 z" fill="#6b4226" ${o}/>
    <ellipse cx="32" cy="42" rx="9" ry="7" fill="#f2d3a8" ${o} stroke-width="1.8"/>${eye(25, 31)}${eye(39, 31)}${shine(24.3, 30.2)}${shine(38.3, 30.2)}
    <ellipse cx="32" cy="38.5" rx="3.6" ry="2.6" fill="${INK}"/><path d="M29 44 q3 2 6 0" fill="none" ${o} stroke-width="1.6"/><path d="M30.5 45 q1.5 5 3 0" fill="#f48fb1" ${o} stroke-width="1.4"/>`,
  bear: `<circle cx="17" cy="19" r="7" fill="#8b5a2b" ${o}/><circle cx="47" cy="19" r="7" fill="#8b5a2b" ${o}/><circle cx="17" cy="19" r="3" fill="#d9b38c"/><circle cx="47" cy="19" r="3" fill="#d9b38c"/>
    <circle cx="32" cy="35" r="18" fill="#8b5a2b" ${o}/><ellipse cx="32" cy="41" rx="8.5" ry="6.5" fill="#d9b38c" ${o} stroke-width="1.8"/>
    ${eye(25, 31)}${eye(39, 31)}${shine(24.3, 30.2)}${shine(38.3, 30.2)}<ellipse cx="32" cy="38.5" rx="3" ry="2.2" fill="${INK}"/><path d="M32 40.5 v2.5 M29 44 q3 2 6 0" fill="none" ${o} stroke-width="1.6"/>`,
  frog: `<circle cx="21" cy="21" r="8" fill="#3fb950" ${o}/><circle cx="43" cy="21" r="8" fill="#3fb950" ${o}/>
    <ellipse cx="32" cy="37" rx="22" ry="15" fill="#3fb950" ${o}/>${bigEye(21, 21, 5)}${bigEye(43, 21, 5)}
    <path d="M17 38 q15 12 30 0" fill="#d93b3b" ${o} stroke-width="2"/>${cheeks(36, 15)}`,
  owl: `<path d="M14 18 L20 26 L24 17 Z M50 18 L44 26 L40 17 Z" fill="#a0764b" ${o}/><ellipse cx="32" cy="36" rx="19" ry="20" fill="#a0764b" ${o}/>
    <ellipse cx="32" cy="45" rx="11" ry="9" fill="#e7cfa4" ${o} stroke-width="1.6"/><path d="M27 43 q2 2 4 0 M33 43 q2 2 4 0 M30 48 q2 2 4 0" fill="none" ${o} stroke-width="1.4"/>
    ${bigEye(24, 30, 7)}${bigEye(40, 30, 7)}<path d="M29.5 35 L34.5 35 L32 40 Z" fill="#f5a524" ${o} stroke-width="1.6"/>`,
  fox: `<path d="M13 30 L16 10 L27 21 Z M51 30 L48 10 L37 21 Z" fill="#e8742a" ${o}/><path d="M17 15 l2 7 M47 15 l-2 7" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M12 28 Q32 14 52 28 Q50 44 32 54 Q14 44 12 28 Z" fill="#e8742a" ${o}/><path d="M14 32 Q24 36 32 52 Q40 36 50 32 Q46 46 32 54 Q18 46 14 32 Z" fill="#fff" ${o} stroke-width="1.8"/>
    ${eye(24, 31)}${eye(40, 31)}${shine(23.3, 30.2)}${shine(39.3, 30.2)}<ellipse cx="32" cy="45" rx="3" ry="2.3" fill="${INK}"/>`,
  panda: `<circle cx="17" cy="19" r="7" fill="${INK}"/><circle cx="47" cy="19" r="7" fill="${INK}"/><circle cx="32" cy="35" r="18" fill="#fff" ${o}/>
    <ellipse cx="24.5" cy="33" rx="5" ry="6.5" transform="rotate(25 24.5 33)" fill="${INK}"/><ellipse cx="39.5" cy="33" rx="5" ry="6.5" transform="rotate(-25 39.5 33)" fill="${INK}"/>
    <circle cx="25" cy="32.5" r="1.8" fill="#fff"/><circle cx="39" cy="32.5" r="1.8" fill="#fff"/><ellipse cx="32" cy="40" rx="3" ry="2.2" fill="${INK}"/><path d="M29 44 q3 2.5 6 0" fill="none" ${o} stroke-width="1.6"/>${cheeks(41, 12)}`,
  bunny: `<ellipse cx="24" cy="15" rx="5.5" ry="13" fill="#fff" ${o}/><ellipse cx="40" cy="15" rx="5.5" ry="13" fill="#fff" ${o}/><ellipse cx="24" cy="15" rx="2.4" ry="8.5" fill="#f48fb1"/><ellipse cx="40" cy="15" rx="2.4" ry="8.5" fill="#f48fb1"/>
    <ellipse cx="32" cy="39" rx="17" ry="15" fill="#fff" ${o}/>${eye(25, 36)}${eye(39, 36)}${shine(24.3, 35.2)}${shine(38.3, 35.2)}
    <path d="M30 41 h4 l-2 2.2 z" fill="#f48fb1" ${o} stroke-width="1.3"/><path d="M29.5 46 h5 v3.5 h-5 z" fill="#fff" ${o} stroke-width="1.4"/><path d="M32 46 v3.5" ${o} stroke-width="1.2"/>${cheeks(42, 12)}`,
  robot: `<path d="M32 8 v8" ${o}/><circle cx="32" cy="8" r="3" fill="#d93b3b" ${o} stroke-width="1.8"/><rect x="9" y="27" width="5" height="12" rx="2" fill="#9aa4b2" ${o} stroke-width="1.8"/><rect x="50" y="27" width="5" height="12" rx="2" fill="#9aa4b2" ${o} stroke-width="1.8"/>
    <rect x="13" y="16" width="38" height="36" rx="8" fill="#c5ccd6" ${o}/><rect x="19" y="24" width="10" height="9" rx="2" fill="#7cc4fa" ${o} stroke-width="1.8"/><rect x="35" y="24" width="10" height="9" rx="2" fill="#7cc4fa" ${o} stroke-width="1.8"/>
    <rect x="22" y="40" width="20" height="6" rx="1.5" fill="#fff" ${o} stroke-width="1.8"/><path d="M27 40 v6 M32 40 v6 M37 40 v6" ${o} stroke-width="1.4"/>`,
  alien: `<path d="M32 9 C52 9 55 30 46 43 C41 50 36 55 32 55 C28 55 23 50 18 43 C9 30 12 9 32 9 Z" fill="#8fd19e" ${o}/>
    <ellipse cx="23" cy="32" rx="7" ry="4.5" transform="rotate(30 23 32)" fill="${INK}"/><ellipse cx="41" cy="32" rx="7" ry="4.5" transform="rotate(-30 41 32)" fill="${INK}"/>
    <circle cx="21.5" cy="30.5" r="1.3" fill="#fff"/><circle cx="39.5" cy="30.5" r="1.3" fill="#fff"/><path d="M28.5 45 q3.5 2.5 7 0" fill="none" ${o} stroke-width="1.8"/>`,
  ghost: `<path d="M14 54 V30 C14 18 22 10 32 10 C42 10 50 18 50 30 V54 L44 49 L38 54 L32 49 L26 54 L20 49 Z" fill="#fff" ${o}/>
    <ellipse cx="25" cy="30" rx="3.3" ry="4.5" fill="${INK}"/><ellipse cx="39" cy="30" rx="3.3" ry="4.5" fill="${INK}"/><ellipse cx="32" cy="40" rx="3.5" ry="4.5" fill="${INK}"/>${cheeks(36, 13)}`,
  monster: `<path d="M12 52 C9 42 10 30 14 22 L12 13 L20 18 C26 13 38 13 44 18 L52 13 L50 22 C54 30 55 42 52 52 Z" fill="#8957e5" ${o}/>
    ${bigEye(32, 29, 9)}<path d="M19 42 Q32 52 45 42 Q32 46 19 42 Z" fill="${INK}" ${o} stroke-width="1.8"/><path d="M24 44 l2 3 l2 -2.2 M36 45.5 l2 -3 l1.6 2.6" fill="#fff" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>`,
  pumpkin: `<path d="M32 15 q1 -6 6 -8" fill="none" stroke="#3fb950" stroke-width="3.2" stroke-linecap="round"/><path d="M32 16 C18 14 9 24 10 36 C11 48 21 55 32 54 C43 55 53 48 54 36 C55 24 46 14 32 16 Z" fill="#f08a24" ${o}/>
    <path d="M32 16 C26 22 26 48 32 54 M32 16 C38 22 38 48 32 54" fill="none" stroke="#c96a12" stroke-width="1.8"/>
    <path d="M19 30 l5 -5 l5 5 Z M35 30 l5 -5 l5 5 Z" fill="${INK}" ${o} stroke-width="1.4"/><path d="M18 39 l4 4 l4 -3 l3 4 l3 -4 l3 4 l3 -4 l4 3 l4 -4 q-14 12 -28 0 Z" fill="${INK}" ${o} stroke-width="1.4"/>`,
  octopus: `<path d="M16 38 q-6 8 -9 14 q6 1 10 -6 M24 42 q-3 8 -4 13 q6 -1 8 -9 M40 42 q3 8 4 13 q-6 -1 -8 -9 M48 38 q6 8 9 14 q-6 1 -10 -6" fill="#e95f78" ${o} stroke-width="2"/>
    <path d="M13 38 C11 20 20 10 32 10 C44 10 53 20 51 38 C46 44 18 44 13 38 Z" fill="#e95f78" ${o}/>
    ${bigEye(25, 27, 5)}${bigEye(39, 27, 5)}<path d="M29 35 q3 3 6 0" fill="none" ${o} stroke-width="1.8"/><circle cx="18" cy="20" r="1.6" fill="#fff" opacity=".7"/><circle cx="45" cy="17" r="2" fill="#fff" opacity=".7"/>`,
  penguin: `<path d="M32 9 C46 9 52 22 52 36 C52 48 44 56 32 56 C20 56 12 48 12 36 C12 22 18 9 32 9 Z" fill="#2b2f36" ${o}/>
    <path d="M32 22 C24 16 17 24 18 34 C19 46 25 53 32 53 C39 53 45 46 46 34 C47 24 40 16 32 22 Z" fill="#fff"/>
    ${eye(26, 30)}${eye(38, 30)}${shine(25.3, 29.2)}${shine(37.3, 29.2)}<path d="M27.5 36 L36.5 36 L32 41.5 Z" fill="#f5a524" ${o} stroke-width="1.6"/>${cheeks(38, 11)}`,
  sun: `<g stroke="#f5a524" stroke-width="4" stroke-linecap="round"><path d="M32 4 v7 M32 53 v7 M4 32 h7 M53 32 h7 M12.2 12.2 l5 5 M46.8 46.8 l5 5 M51.8 12.2 l-5 5 M17.2 46.8 l-5 5"/></g>
    <circle cx="32" cy="32" r="17" fill="#f7e14b" ${o}/>${eye(26, 29)}${eye(38, 29)}${shine(25.3, 28.2)}${shine(37.3, 28.2)}<path d="M25 37 q7 7 14 0" fill="none" ${o} stroke-width="2"/>${cheeks(35, 11, "#f5a524")}`,
};

/** Full SVG markup for a preset, including its background. */
export function presetSvg(id: PresetAvatar): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${PRESET_BG[id]}"/>${ART[id]}</svg>`;
}
