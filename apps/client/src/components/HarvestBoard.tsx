import { harvestGeometry, harvestPips, type HarvestGeometry, type ServerMessageOf } from "@dtg/protocol";
import type { HarvestTheme } from "../harvest/theme.js";
import { S } from "../strings.js";

type Board = Omit<ServerMessageOf<"harvestBoard">, "v">;

/** What a tap on the board picks: a corner to build on, an edge for a road, or a hex for the robber. */
export type BoardMode = "settlement" | "city" | "road" | "robber";

const MARGIN = 1.15;

const pt = (geo: HarvestGeometry, v: number): string => `${geo.vertices[v]!.x.toFixed(3)},${geo.vertices[v]!.y.toFixed(3)}`;
const corners = (geo: HarvestGeometry, h: number): string => geo.hexes[h]!.corners.map((v) => pt(geo, v)).join(" ");

/** A settlement (a little house) or a city (a house with a tower), centred on (x, y). */
function Building({ x, y, city, fill, edge }: { x: number; y: number; city: boolean; fill: string; edge: string }) {
  const d = city ? "M-0.3 0.2 L-0.3 -0.08 L-0.12 -0.08 L-0.12 -0.24 L0.0 -0.36 L0.12 -0.24 L0.12 -0.08 L0.3 -0.08 L0.3 0.2 Z" : "M-0.19 0.17 L-0.19 -0.05 L0 -0.23 L0.19 -0.05 L0.19 0.17 Z";
  return <path d={d} transform={`translate(${x} ${y})`} fill={fill} stroke={edge} strokeWidth="0.06" strokeLinejoin="round" />;
}

/**
 * The board, drawn from the server's data in the theme's look. With a `mode`, the `spots` for it glow and
 * can be tapped (`onPick`); `picked` is the one chosen so far.
 */
export function HarvestBoard(props: { b: Board; theme: HarvestTheme; mode?: BoardMode | null; spots?: readonly number[]; picked?: number | null; onPick?: (n: number) => void; big?: boolean }) {
  const { b, theme } = props;
  const geo = harvestGeometry(b.size);
  const colour = (id: string) => theme.players[b.players.find((p) => p.id === id)?.colour ?? 0] ?? theme.players[0]!;
  const w = geo.width / 2 + MARGIN;
  const h = geo.height / 2 + MARGIN;
  const mode = props.mode ?? null;
  const spots = new Set(props.spots ?? []);
  const pick = props.onPick;
  return (
    <svg className={`hv-board${props.big ? " big" : ""}`} viewBox={`${-w} ${-h} ${2 * w} ${2 * h}`} role="group" aria-label={S.harvest.boardLabel}>
      <rect x={-w} y={-h} width={2 * w} height={2 * h} rx="0.6" fill={theme.sea} />
      {/* Harbours: a token out at sea, with piers to the two corners it serves. */}
      {b.harbours.map((hb) => {
        const e = geo.edges[hb.edge]!;
        const [a, c] = [geo.vertices[e.a]!, geo.vertices[e.b]!];
        const hex = geo.hexes[e.hexes[0]!]!;
        const mx = (a.x + c.x) / 2;
        const my = (a.y + c.y) / 2;
        const len = Math.hypot(mx - hex.x, my - hex.y);
        const x = mx + ((mx - hex.x) / len) * 0.62;
        const y = my + ((my - hex.y) / len) * 0.62;
        const res = hb.kind === "any" ? null : theme.resource[hb.kind];
        return (
          <g key={`hb${hb.edge}`} className="hv-harbour">
            <line x1={a.x} y1={a.y} x2={x} y2={y} stroke={theme.harbour.pier} strokeWidth="0.07" />
            <line x1={c.x} y1={c.y} x2={x} y2={y} stroke={theme.harbour.pier} strokeWidth="0.07" />
            <circle cx={x} cy={y} r="0.33" fill={res ? res.colour : theme.harbour.fill} stroke={theme.harbour.edge} strokeWidth="0.04" />
            {res ? (
              <>
                <text x={x} y={y - 0.04} fontSize="0.24" textAnchor="middle" dominantBaseline="central">
                  {res.glyph}
                </text>
                <text x={x} y={y + 0.2} fontSize="0.15" fontWeight="800" textAnchor="middle" dominantBaseline="central" fill={res.ink}>
                  2:1
                </text>
              </>
            ) : (
              <text x={x} y={y} fontSize="0.22" fontWeight="800" textAnchor="middle" dominantBaseline="central" fill={theme.harbour.text}>
                3:1
              </text>
            )}
          </g>
        );
      })}
      {/* The beach under the land, then each hex. */}
      {geo.hexes.map((_, i) => (
        <polygon key={`beach${i}`} points={corners(geo, i)} fill="#e9dcae" stroke="#e9dcae" strokeWidth="0.32" strokeLinejoin="round" />
      ))}
      {b.hexes.map((hex, i) => {
        const g = geo.hexes[i]!;
        const t = theme.terrain[hex.terrain];
        const hot = hex.number === 6 || hex.number === 8;
        return (
          <g key={`hex${i}`} className="hv-hex">
            <polygon points={corners(geo, i)} fill={t.fill} stroke={t.edge} strokeWidth="0.05" strokeLinejoin="round" />
            <g transform={`translate(${g.x} ${g.y})`}>
              {t.art()}
              {hex.number !== null ? (
                <g className="hv-token">
                  <circle r="0.3" fill={theme.token.fill} stroke={theme.token.edge} strokeWidth="0.03" />
                  <text y="-0.03" fontSize={hot ? 0.27 : 0.24} fontWeight="800" textAnchor="middle" dominantBaseline="central" fill={hot ? theme.token.hot : theme.token.text}>
                    {hex.number}
                  </text>
                  {Array.from({ length: harvestPips(hex.number) }, (_, k) => (
                    <circle key={k} cx={(k - (harvestPips(hex.number!) - 1) / 2) * 0.06} cy="0.18" r="0.022" fill={hot ? theme.token.hot : theme.token.text} />
                  ))}
                </g>
              ) : null}
            </g>
          </g>
        );
      })}
      {/* Roads, then buildings on top. */}
      {b.roads.map((r) => {
        const e = geo.edges[r.edge]!;
        const [a, c] = [geo.vertices[e.a]!, geo.vertices[e.b]!];
        // Short of the corners, so the buildings sit clear.
        const k = 0.16;
        const x1 = a.x + (c.x - a.x) * k;
        const y1 = a.y + (c.y - a.y) * k;
        const x2 = c.x + (a.x - c.x) * k;
        const y2 = c.y + (a.y - c.y) * k;
        const col = colour(r.owner);
        return (
          <g key={`road${r.edge}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col.edge} strokeWidth="0.19" strokeLinecap="round" />
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col.fill} strokeWidth="0.11" strokeLinecap="round" />
          </g>
        );
      })}
      {b.buildings.map((bd) => {
        const v = geo.vertices[bd.vertex]!;
        const col = colour(bd.owner);
        return <Building key={`bd${bd.vertex}`} x={v.x} y={v.y} city={bd.city} fill={col.fill} edge={col.edge} />;
      })}
      {/* The robber, beside the number token. */}
      {(() => {
        const g = geo.hexes[b.robber]!;
        return (
          <g className="hv-robber" transform={`translate(${g.x - 0.5} ${g.y + 0.05})`}>
            <ellipse cx="0" cy="0.24" rx="0.16" ry="0.05" fill={theme.robber.fill} />
            <path d="M-0.12 0.24 Q-0.13 -0.02 -0.05 -0.07 Q-0.14 -0.18 0 -0.28 Q0.14 -0.18 0.05 -0.07 Q0.13 -0.02 0.12 0.24 Z" fill={theme.robber.fill} stroke={theme.robber.edge} strokeWidth="0.025" />
          </g>
        );
      })()}
      {/* What can be tapped now. */}
      {mode === "robber"
        ? b.hexes.map((hex, i) =>
            spots.has(i) ? (
              <polygon
                key={`pick-hex${i}`}
                className={`hv-spot hex${props.picked === i ? " picked" : ""}`}
                points={corners(geo, i)}
                role="button"
                aria-label={S.harvest.hex(i, S.harvest.terrains[hex.terrain])}
                data-hex={i}
                onClick={pick ? () => pick(i) : undefined}
              />
            ) : null,
          )
        : null}
      {mode === "road"
        ? [...spots].map((e) => {
            const edge = geo.edges[e]!;
            const [a, c] = [geo.vertices[edge.a]!, geo.vertices[edge.b]!];
            // A band either side of the edge, short of the corners, to tap.
            const len = Math.hypot(c.x - a.x, c.y - a.y);
            const nx = (-(c.y - a.y) / len) * 0.24;
            const ny = ((c.x - a.x) / len) * 0.24;
            const ix = (c.x - a.x) * 0.2;
            const iy = (c.y - a.y) * 0.2;
            const band = [
              [a.x + ix + nx, a.y + iy + ny],
              [c.x - ix + nx, c.y - iy + ny],
              [c.x - ix - nx, c.y - iy - ny],
              [a.x + ix - nx, a.y + iy - ny],
            ]
              .map(([x, y]) => `${x!.toFixed(3)},${y!.toFixed(3)}`)
              .join(" ");
            return (
              <g key={`pick-edge${e}`} className={`hv-spot edge${props.picked === e ? " picked" : ""}`} role="button" aria-label={S.harvest.edge(e)} data-edge={e} onClick={pick ? () => pick(e) : undefined}>
                <polygon className="hv-hit" points={band} />
                <line className="hv-glow" x1={a.x} y1={a.y} x2={c.x} y2={c.y} />
              </g>
            );
          })
        : null}
      {mode === "settlement" || mode === "city"
        ? [...spots].map((v) => {
            const p = geo.vertices[v]!;
            return (
              <g key={`pick-v${v}`} className={`hv-spot corner${props.picked === v ? " picked" : ""}`} role="button" aria-label={S.harvest.corner(v)} data-vertex={v} onClick={pick ? () => pick(v) : undefined}>
                <circle className="hv-hit" cx={p.x} cy={p.y} r="0.42" />
                <circle className="hv-glow" cx={p.x} cy={p.y} r="0.17" />
              </g>
            );
          })
        : null}
    </svg>
  );
}
