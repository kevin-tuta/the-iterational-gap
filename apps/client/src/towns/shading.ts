import { townsTile, type PlayerId, type TownsClaim, type TownsPlaced } from "@dtg/protocol";
import type { TownsArt } from "./art.js";
import { flatten, houseSpots, onMap, onMapPt, tileGeometry, type Pt } from "./geometry.js";

/**
 * The map's colour shading: every road, city, field, monastery and garden someone holds (or built, once it was
 * finished) painted in their colour. Shared ones are striped in the colours of everyone tied. For each colour
 * this gathers the shapes of everything it holds, placed on the map, into a few paths the map draws in one go.
 */

export interface Shade {
  /** A colour, or a striped pattern for a tie. */
  paint: string;
  fields: string;
  fences: string;
  cities: string;
  walls: string;
  roofs: string;
  roads: string;
  cloisters: string;
  /** Where a held city flies a flag. */
  flags: Pt[];
}

export interface Shading {
  shades: Shade[];
  /** Striped patterns for ties, as SVG markup for the map's `<defs>`. */
  defs: string;
}

const EMPTY: Shading = { shades: [], defs: "" };

export function shading(board: readonly TownsPlaced[], claims: readonly TownsClaim[] | undefined, colours: Record<PlayerId, string>, art: TownsArt): Shading {
  if (!claims || claims.length === 0) return EMPTY;
  const byKey = new Map<string, { players: string[]; nodes: number[] }>();
  for (const c of claims) {
    if (c.players.length === 0) continue;
    const players = [...c.players].sort();
    const key = players.join("|");
    const entry = byKey.get(key) ?? byKey.set(key, { players, nodes: [] }).get(key)!;
    entry.nodes.push(...c.nodes);
  }
  let defs = "";
  const shades: Shade[] = [];
  let tie = 0;
  for (const { players, nodes } of byKey.values()) {
    let paint = colours[players[0]!] ?? "#888";
    if (players.length > 1) {
      const id = `tt-tie-${tie++}`;
      const w = 6;
      defs += `<pattern id="${id}" width="${w * players.length}" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">${players.map((p, i) => `<rect x="${i * w}" width="${w}" height="10" fill="${colours[p] ?? "#888"}"/>`).join("")}</pattern>`;
      paint = `url(#${id})`;
    }
    const s: Shade = { paint, fields: "", fences: "", cities: "", walls: "", roofs: "", roads: "", cloisters: "", flags: [] };
    for (const n of new Set(nodes)) {
      const t = board[Math.floor(n / 16)];
      if (!t) continue;
      const seg = n % 16;
      const type = townsTile(t.kind).segments[seg]?.type;
      const geo = tileGeometry(t.kind);
      if (type === "field") {
        const f = geo.fields.find((x) => x.seg === seg);
        if (f) {
          s.fields += `${onMap(t, f.area)} `;
          if (f.fence) s.fences += `${onMap(t, f.fence)} `;
        }
      } else if (type === "road") {
        for (const r of geo.roads) if (r.seg === seg) s.roads += `${onMap(t, r.d)} `;
      } else if (type === "city") {
        for (const c of geo.cities) {
          if (c.seg !== seg) continue;
          s.cities += `${onMap(t, c.fill)} `;
          if (c.wall) {
            s.walls += `${onMap(t, c.wall)} `;
            const line = flatten(c.wall.split(/(?=M)/)[0]!);
            s.flags.push(onMapPt(t, line[Math.floor(line.length / 2)]!));
          }
        }
        for (const h of houseSpots(t.kind, art.houseSpacing)) if (h.seg === seg) s.roofs += `${onMap(t, art.roof(h))} `;
      } else if ((type === "monastery" || type === "garden") && geo.cloister) {
        const b = geo.cloister;
        const pad = 3;
        const corners: Pt[] = [
          [b.x - b.w / 2 - pad, b.y - b.h / 2 - pad],
          [b.x + b.w / 2 + pad, b.y - b.h / 2 - pad],
          [b.x + b.w / 2 + pad, b.y + b.h / 2 + pad],
          [b.x - b.w / 2 - pad, b.y + b.h / 2 + pad],
        ];
        s.cloisters += `M${corners.map((p) => onMapPt(t, p).join(",")).join(" L")} Z `;
      }
    }
    shades.push(s);
  }
  return { shades, defs };
}
