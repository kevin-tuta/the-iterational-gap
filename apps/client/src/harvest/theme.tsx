import { PALETTE, shade } from "../components/Avatar.js";
import type { ReactNode } from "react";
import type { HarvestResource, HarvestTerrain } from "@dtg/protocol";

/**
 * Hex Harvest's look. The board itself is data (from the server and `harvestGeometry`); everything about
 * how it is drawn lives here, in a theme, so another theme can be added beside the classic one without
 * touching the screens. Art is drawn in a hex's own units: corner radius 1, centred on (0, 0).
 */
export interface HarvestTheme {
  id: string;
  sea: string;
  seaEdge: string;
  /** Each terrain's ground, its outline, and the little picture on it. */
  terrain: Record<HarvestTerrain, { fill: string; edge: string; art: () => ReactNode }>;
  /** Each resource's colour and glyph, for cards, harbours and costs. */
  resource: Record<HarvestResource, { colour: string; ink: string; glyph: string }>;
  /** The six seats' colours: the piece, its outline, and text on it. */
  players: readonly { fill: string; edge: string; text: string }[];
  token: { fill: string; edge: string; text: string; hot: string };
  robber: { fill: string; edge: string };
  harbour: { fill: string; edge: string; text: string; pier: string };
  highlight: string;
}

const tree = (x: number, y: number, s = 1): ReactNode => (
  <g key={`t${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 -0.22 L0.14 0.06 L0.07 0.06 L0.17 0.22 L-0.17 0.22 L-0.07 0.06 L-0.14 0.06 Z" fill="#1f5a2c" />
    <rect x="-0.025" y="0.22" width="0.05" height="0.06" fill="#5b3a1e" />
  </g>
);

const bricks = (x: number, y: number): ReactNode => (
  <g key={`b${x}${y}`} transform={`translate(${x} ${y})`} fill="#8e3b22" stroke="#e8b08a" strokeWidth="0.02">
    <rect x="-0.2" y="-0.1" width="0.19" height="0.09" />
    <rect x="0.01" y="-0.1" width="0.19" height="0.09" />
    <rect x="-0.1" y="0" width="0.19" height="0.09" />
  </g>
);

const sheep = (x: number, y: number): ReactNode => (
  <g key={`s${x}${y}`} transform={`translate(${x} ${y})`}>
    <ellipse cx="0" cy="0" rx="0.13" ry="0.085" fill="#fbfbf4" stroke="#7a8a5a" strokeWidth="0.015" />
    <circle cx="0.13" cy="-0.03" r="0.045" fill="#3b3b3b" />
    <rect x="-0.08" y="0.07" width="0.025" height="0.06" fill="#3b3b3b" />
    <rect x="0.05" y="0.07" width="0.025" height="0.06" fill="#3b3b3b" />
  </g>
);

const wheat = (x: number, y: number): ReactNode => (
  <g key={`w${x}${y}`} transform={`translate(${x} ${y})`} stroke="#9a6b12" strokeWidth="0.025" strokeLinecap="round" fill="#d9a521">
    <line x1="0" y1="0.2" x2="0" y2="-0.12" />
    <ellipse cx="0" cy="-0.16" rx="0.035" ry="0.07" />
    <ellipse cx="-0.06" cy="-0.06" rx="0.03" ry="0.06" transform="rotate(-30 -0.06 -0.06)" />
    <ellipse cx="0.06" cy="-0.06" rx="0.03" ry="0.06" transform="rotate(30 0.06 -0.06)" />
  </g>
);

const peak = (x: number, y: number, s = 1): ReactNode => (
  <g key={`p${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-0.26 0.16 L0 -0.2 L0.26 0.16 Z" fill="#5d6470" />
    <path d="M-0.08 -0.09 L0 -0.2 L0.08 -0.09 L0.03 -0.06 L0 -0.1 L-0.03 -0.06 Z" fill="#f2f4f7" />
  </g>
);

const dune = (x: number, y: number): ReactNode => <path key={`d${x}${y}`} d={`M${x - 0.25} ${y} q0.12 -0.12 0.25 0 t0.25 0`} fill="none" stroke="#b88f4a" strokeWidth="0.035" strokeLinecap="round" />;

/** The classic look: a blue sea, the land in its usual colours, and pieces in six bright colours. */
export const CLASSIC: HarvestTheme = {
  id: "classic",
  sea: "#3f86c6",
  seaEdge: "#2b6aa3",
  terrain: {
    forest: { fill: "#3f8f45", edge: "#2c6a31", art: () => [tree(-0.32, -0.55, 0.9), tree(0.02, -0.66), tree(0.34, -0.52, 0.85), tree(-0.18, 0.55, 0.8), tree(0.2, 0.58, 0.8)] },
    hills: { fill: "#c8693f", edge: "#9c4b29", art: () => [bricks(-0.25, -0.55), bricks(0.22, -0.55), bricks(0, 0.58)] },
    pasture: { fill: "#9ccc5a", edge: "#77a43c", art: () => [sheep(-0.25, -0.55), sheep(0.25, -0.58), sheep(0, 0.6)] },
    fields: { fill: "#eac54f", edge: "#c9a12e", art: () => [wheat(-0.3, -0.52), wheat(0, -0.6), wheat(0.3, -0.52), wheat(-0.15, 0.58), wheat(0.15, 0.58)] },
    mountains: { fill: "#9aa3ae", edge: "#717b87", art: () => [peak(-0.2, -0.55, 0.85), peak(0.18, -0.6), peak(0, 0.6, 0.75)] },
    desert: { fill: "#e7d29b", edge: "#c8b06f", art: () => [dune(-0.1, -0.5), dune(0.15, -0.3), dune(-0.05, 0.45)] },
  },
  resource: {
    wood: { colour: "#3f8f45", ink: "#fff", glyph: "🌲" },
    brick: { colour: "#c8693f", ink: "#fff", glyph: "🧱" },
    wool: { colour: "#9ccc5a", ink: "#1d2a10", glyph: "🐑" },
    grain: { colour: "#eac54f", ink: "#3a2c05", glyph: "🌾" },
    ore: { colour: "#8e98a4", ink: "#fff", glyph: "⛰️" },
  },
  players: [
    { fill: "#d63b3b", edge: "#7d1515", text: "#fff" },
    { fill: "#2f6fd6", edge: "#173a7a", text: "#fff" },
    { fill: "#f4f1e8", edge: "#5a564c", text: "#222" },
    { fill: "#f08a24", edge: "#8a4608", text: "#222" },
    { fill: "#2f9e57", edge: "#14512a", text: "#fff" },
    { fill: "#8a4fc9", edge: "#47206f", text: "#fff" },
  ],
  token: { fill: "#f6ecd2", edge: "#8c7a52", text: "#2a2418", hot: "#c62828" },
  robber: { fill: "#2b2b2f", edge: "#c9c9c9" },
  harbour: { fill: "#f6ecd2", edge: "#6d5a34", text: "#2a2418", pier: "#7b5a33" },
  highlight: "#ffffff",
};

export const HARVEST_THEMES: Record<string, HarvestTheme> = { classic: CLASSIC };

/** A player's pieces in their colour from the lobby (an index into PLAYER_COLOURS): the colour, a darker outline, and text that reads on it. */
export function seatColour(colour: number): { fill: string; edge: string; text: string } {
  const sw = PALETTE[colour] ?? PALETTE[0]!;
  return { fill: sw.bg, edge: shade(sw.bg, 0.45), text: sw.fg };
}

