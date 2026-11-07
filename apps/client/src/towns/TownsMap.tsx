import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { townsTile, townsTurnPoint, type PlayerId, type TownsPiece, type TownsPlaced, type TownsTheme } from "@dtg/protocol";
import { Icon } from "../components/Icon.js";
import { S } from "../strings.js";
import { TOWNS_ART, pieceUrl, tileUrl } from "./art.js";

/**
 * The Tile Towns map as SVG: one image per tile (turned as it lies), the pieces on them, and on a turn the
 * places the drawn tile fits. It zooms to fit the whole map; with `pannable` it can be dragged and pinched
 * (or zoomed with the buttons and the mouse wheel), and a tap on a cell calls `onTap`.
 */

const CELL = 100;

export interface Spot {
  x: number;
  y: number;
  /** It fits as the tile is turned now (otherwise only turned another way). */
  on: boolean;
}

/** A place on the new tile a piece could go, and what goes there. */
export interface Target {
  seg: number;
  kind: "follower" | "abbot";
  label: string;
  chosen: boolean;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where a piece stands on the map, in map units. */
export function pieceAt(tile: TownsPlaced, seg: number): [number, number] {
  const [ax, ay] = townsTurnPoint(townsTile(tile.kind).segments[seg]!.at, tile.rot);
  return [tile.x * CELL + ax, tile.y * CELL + ay];
}

function bounds(cells: readonly { x: number; y: number }[], margin: number): Box {
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const x0 = Math.min(...xs) - margin;
  const y0 = Math.min(...ys) - margin;
  return { x: x0 * CELL, y: y0 * CELL, w: (Math.max(...xs) + 1 + margin - x0) * CELL, h: (Math.max(...ys) + 1 + margin - y0) * CELL };
}

export function TownsMap(props: {
  theme: TownsTheme;
  board: readonly TownsPlaced[];
  pieces: readonly TownsPiece[];
  colours: Record<PlayerId, string>;
  /** Outline the newest tile. */
  showLast?: boolean;
  spots?: readonly Spot[];
  ghost?: TownsPlaced | null;
  targets?: readonly Target[];
  onTarget?: (t: Target) => void;
  /** The colour of the player choosing a target. */
  mine?: string;
  /** Zoom in on one cell (to put a piece on it), instead of the whole map. */
  focus?: { x: number; y: number } | null;
  pannable?: boolean;
  onTap?: (x: number, y: number) => void;
  className?: string;
}) {
  const { theme, board, pieces, colours } = props;
  const art = TOWNS_ART[theme];
  const svgRef = useRef<SVGSVGElement>(null);
  const fit = useMemo(() => {
    if (props.focus) return bounds([props.focus], 0.7);
    return bounds([...board, ...(props.spots ?? [])], 0.5);
  }, [board, props.spots, props.focus]);
  // The player's own view once they have dragged or zoomed; null follows the whole map.
  const [own, setOwn] = useState<Box | null>(null);
  const focusKey = props.focus ? `${props.focus.x},${props.focus.y}` : "";
  useEffect(() => setOwn(null), [focusKey]);
  const view = own ?? fit;

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; box: Box; startX: number; startY: number; dist: number } | null>(null);

  const unitsPerPx = (box: Box): number => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return 1;
    return Math.max(box.w / r.width, box.h / r.height);
  };
  const toMap = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  };
  const zoom = (factor: number, about?: [number, number]): void => {
    const box = own ?? fit;
    const [cx, cy] = about ?? [box.x + box.w / 2, box.y + box.h / 2];
    const most = Math.max(fit.w, fit.h, 6 * CELL) * 1.5;
    const w = Math.min(most, Math.max(1.5 * CELL, box.w * factor));
    const k = w / box.w;
    setOwn({ x: cx - (cx - box.x) * k, y: cy - (cy - box.y) * k, w, h: box.h * k });
  };

  const down = (e: ReactPointerEvent<SVGSVGElement>): void => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const dist = pts.length > 1 ? Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) : 0;
    gesture.current = { moved: gesture.current?.moved ?? 0, box: view, startX: e.clientX, startY: e.clientY, dist };
    if (pts.length === 1) gesture.current.moved = 0;
    if (props.pannable) e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: ReactPointerEvent<SVGSVGElement>): void => {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 1) {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      g.moved = Math.max(g.moved, Math.hypot(dx, dy));
      if (!props.pannable || g.moved < 6) return;
      const k = unitsPerPx(g.box);
      setOwn({ ...g.box, x: g.box.x - dx * k, y: g.box.y - dy * k });
    } else if (props.pannable && pts.length === 2 && g.dist > 0) {
      g.moved = 99;
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      const mid = toMap((pts[0]!.x + pts[1]!.x) / 2, (pts[0]!.y + pts[1]!.y) / 2);
      const k = g.dist / dist;
      const w = Math.min(Math.max(fit.w, fit.h, 6 * CELL) * 1.5, Math.max(1.5 * CELL, g.box.w * k));
      const f = w / g.box.w;
      const [cx, cy] = mid ?? [g.box.x + g.box.w / 2, g.box.y + g.box.h / 2];
      setOwn({ x: cx - (cx - g.box.x) * f, y: cy - (cy - g.box.y) * f, w, h: g.box.h * f });
    }
  };
  const up = (e: ReactPointerEvent<SVGSVGElement>): void => {
    const g = gesture.current;
    const was = pointers.current.size;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) {
      // One finger of a pinch lifted: carry on dragging with the other from here.
      const [rest] = [...pointers.current.values()];
      gesture.current = { moved: 99, box: own ?? fit, startX: rest!.x, startY: rest!.y, dist: 0 };
      return;
    }
    gesture.current = null;
    if (!g || was !== 1 || g.moved >= 8 || !props.onTap) return;
    const p = toMap(e.clientX, e.clientY);
    if (p) props.onTap(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL));
  };
  const wheel = (e: ReactWheelEvent<SVGSVGElement>): void => {
    if (!props.pannable) return;
    zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, toMap(e.clientX, e.clientY) ?? undefined);
  };

  const last = board.length - 1;
  const tileImage = (t: TownsPlaced, key: string, extra?: Record<string, unknown>) => (
    // A hair bigger than the cell, so no seam shows between tiles.
    <image key={key} href={tileUrl(theme, t.kind)} x={t.x * CELL - 0.4} y={t.y * CELL - 0.4} width={CELL + 0.8} height={CELL + 0.8} transform={`rotate(${t.rot * 90} ${t.x * CELL + 50} ${t.y * CELL + 50})`} preserveAspectRatio="none" {...extra} />
  );
  const ghostAt = props.ghost;

  return (
    <div className={`tt-map${props.pannable ? " pannable" : ""}${props.className ? ` ${props.className}` : ""}`} style={{ background: art.table }}>
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        role="img"
        aria-label={S.towns.mapLabel}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={wheel}
      >
        {board.map((t, i) => tileImage(t, `t${i}`))}
        {(props.spots ?? []).map((s) => (
          <rect
            key={`s${s.x},${s.y}`}
            className={`tt-spot${s.on ? " on" : ""}`}
            x={s.x * CELL + 4}
            y={s.y * CELL + 4}
            width={CELL - 8}
            height={CELL - 8}
            rx={8}
            style={{ stroke: art.spot }}
            role="button"
            aria-label={S.towns.spot(s.x, s.y, s.on)}
          />
        ))}
        {ghostAt ? (
          <g className="tt-ghost">
            {tileImage(ghostAt, "ghost", { opacity: props.targets ? 1 : 0.92 })}
            <rect x={ghostAt.x * CELL + 1.5} y={ghostAt.y * CELL + 1.5} width={CELL - 3} height={CELL - 3} fill="none" stroke={art.spot} strokeWidth={3} />
          </g>
        ) : null}
        {props.showLast && last >= 0 && !ghostAt ? (
          <rect className="tt-last" x={board[last]!.x * CELL + 2} y={board[last]!.y * CELL + 2} width={CELL - 4} height={CELL - 4} fill="none" stroke={art.last} strokeWidth={4} />
        ) : null}
        {pieces.map((p, i) => {
          const t = board[p.tile];
          if (!t) return null;
          const [x, y] = pieceAt(t, p.seg);
          const lying = townsTile(t.kind).segments[p.seg]?.type === "field";
          const size = p.kind === "abbot" ? 34 : 30;
          return <image key={`p${i}`} href={pieceUrl(theme, p.kind, colours[p.player] ?? "#888")} x={x - size / 2} y={y - size / 2} width={size} height={size} transform={lying ? `rotate(-90 ${x} ${y})` : undefined} />;
        })}
        {ghostAt && props.targets
          ? props.targets.map((t) => {
              const [x, y] = pieceAt(ghostAt, t.seg);
              const colour = props.mine ?? "#fff";
              return (
                <g key={`${t.kind}${t.seg}`} className={`tt-target${t.chosen ? " chosen" : ""}`} role="button" aria-label={t.label} aria-pressed={t.chosen} onClick={() => props.onTarget?.(t)}>
                  <circle cx={x} cy={y} r={t.kind === "abbot" ? 12 : 10} fill={t.chosen ? "transparent" : "rgba(255,255,255,.55)"} stroke={t.kind === "abbot" ? "#1d1a14" : colour} strokeWidth={3} strokeDasharray={t.kind === "abbot" ? "4 3" : undefined} />
                  {t.chosen ? <image href={pieceUrl(theme, t.kind, colour)} x={x - 17} y={y - 17} width={34} height={34} /> : null}
                </g>
              );
            })
          : null}
      </svg>
      {props.pannable ? (
        <div className="tt-zoom">
          <button type="button" className="btn" aria-label={S.towns.zoomIn} onClick={() => zoom(1 / 1.4)}>
            <Icon name="plus" size={18} />
          </button>
          <button type="button" className="btn" aria-label={S.towns.zoomOut} onClick={() => zoom(1.4)}>
            <Icon name="minus" size={18} />
          </button>
          <button type="button" className="btn" aria-label={S.towns.fit} disabled={own === null} onClick={() => setOwn(null)}>
            <Icon name="fit" size={18} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** One tile on its own, turned, as an image. */
export function TileCard({ theme, kind, rot, size, label }: { theme: TownsTheme; kind: TownsPlaced["kind"]; rot: number; size: number; label: string }) {
  return (
    <span className="tt-card" style={{ width: size, height: size }} role={label ? "img" : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
      <img src={tileUrl(theme, kind)} alt="" width={size} height={size} style={{ transform: `rotate(${rot * 90}deg)` }} />
    </span>
  );
}
