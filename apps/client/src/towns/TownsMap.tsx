import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { TOWNS_STEP, townsSide, townsTile, townsTurnPoint, type PlayerId, type TownsClaim, type TownsEffects, type TownsPiece, type TownsPlaced, type TownsTheme } from "@dtg/protocol";
import { ICONS, type IconName } from "@dtg/ui";
import { Icon } from "../components/Icon.js";
import { S } from "../strings.js";
import { MEEPLE_PATH, artOf, pieceUrl, themeName, tileUrl } from "./art.js";
import { onMap, tileGeometry } from "./geometry.js";
import { shading } from "./shading.js";

/**
 * The Tile Towns map as SVG. The ground (grass, and the inside of cities) is one texture across the whole map, so
 * it runs on from tile to tile; over it, one image per tile (turned as it lies) with its roads, walls, houses,
 * trees and buildings; over that, everything someone holds shaded in their colour (`claims`); then the pieces,
 * and on a turn the places the drawn tile fits. It zooms to fit the whole map; with `pannable` it can be dragged and pinched
 * (or zoomed with the buttons and the mouse wheel), and a tap on a cell calls `onTap`.
 *
 * On a turn, `controls` puts round buttons just above the new tile (turn it, lay it, undo...). They keep the same
 * size on screen however far the map is zoomed.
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

/** A place on the map to tap to choose where a power goes: a broken wall, a tile to bridge, a city to guard. */
export interface Mark {
  key: string;
  /** Where, in map units. */
  x: number;
  y: number;
  glyph: "repair" | "bridge" | "tower";
  label: string;
  chosen: boolean;
}

/** A round button over the new tile. */
export interface MapControl {
  /** An icon, or "noFollower": a follower crossed out. */
  icon: IconName | "noFollower";
  label: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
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

/** Views kept still across screens, by name (see `keep`). */
const views = new Map<string, Box>();

/** A kept view, if it still shows some of the map (a new game on the same phone starts afresh). */
function kept(name: string, board: readonly TownsPlaced[]): Box | null {
  const box = views.get(name);
  if (!box) return null;
  const shows = board.some((t) => t.x * CELL + CELL / 2 > box.x && t.x * CELL + CELL / 2 < box.x + box.w && t.y * CELL + CELL / 2 > box.y && t.y * CELL + CELL / 2 < box.y + box.h);
  if (!shows) views.delete(name);
  return shows ? box : null;
}

/** A box grown about its middle to at least `cells` tiles across and down. */
function atLeast(box: Box, cells: number): Box {
  const w = Math.max(box.w, cells * CELL);
  const h = Math.max(box.h, cells * CELL);
  return { x: box.x - (w - box.w) / 2, y: box.y - (h - box.h) / 2, w, h };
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
  /** Who holds what, to shade it in their colour. */
  claims?: readonly TownsClaim[];
  /** The last tile each player laid, which glows in their colour. */
  latest?: Readonly<Record<PlayerId, number>>;
  /** What power pieces left on the map. */
  effects?: TownsEffects;
  marks?: readonly Mark[];
  onMark?: (key: string) => void;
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
  /** A second tap on the same cell soon after the first (instead of a second `onTap`). */
  onDoubleTap?: (x: number, y: number) => void;
  /** Buttons above the new tile (`ghost`). */
  controls?: readonly MapControl[];
  /** Clicking the chosen target again calls this (it confirms the piece). */
  onConfirmTarget?: () => void;
  /** On a map of more tiles than this, show only around the newest this many (the fit button still shows all of it). */
  follow?: number;
  /** When this cell changes, zoom in on it if its tile looks too small to tap the piece spots. */
  closeUp?: { x: number; y: number } | null;
  /**
   * Keep the view still under this name: once shown, the map stays where it is as tiles are laid and turns go by
   * (even across screens), and only moves when the player drags, zooms or taps "show the whole map".
   */
  keep?: string;
  className?: string;
}) {
  const { board, pieces, colours } = props;
  const theme = themeName(props.theme);
  const art = artOf(theme);
  // The ground under the tiles: every tile's square, and every city's area, filled with the style's textures.
  const ground = useMemo(() => {
    let squares = "";
    let cities = "";
    for (const t of board) {
      squares += `M${t.x * CELL},${t.y * CELL} h${CELL} v${CELL} h${-CELL} Z `;
      for (const c of tileGeometry(t.kind).cities) cities += `${onMap(t, c.fill)} `;
    }
    return { squares, cities };
  }, [board]);
  const shade = useMemo(() => shading(board, props.claims, colours, art), [board, props.claims, colours, art]);
  const svgRef = useRef<SVGSVGElement>(null);
  const whole = useMemo(() => bounds([...board, ...(props.spots ?? [])], 0.5), [board, props.spots]);
  const following = !props.focus && props.follow !== undefined && board.length > props.follow;
  const fit = useMemo(() => {
    if (props.focus) return bounds([props.focus], 0.7);
    if (following) return atLeast(bounds(board.slice(-props.follow!), 1.5), 8);
    return whole;
  }, [board, whole, props.focus, following, props.follow]);
  // The player's own view once they have dragged or zoomed; null follows the map (all of it, or its newest tiles).
  const [own, setOwnState] = useState<Box | null>(() => (props.keep ? kept(props.keep, board) : null));
  const keepKey = props.keep;
  const setOwn = useCallback(
    (next: Box | null | ((prev: Box | null) => Box | null)): void =>
      setOwnState((prev) => {
        const box = typeof next === "function" ? next(prev) : next;
        if (keepKey) {
          if (box) views.set(keepKey, box);
          else views.delete(keepKey);
        }
        return box;
      }),
    [keepKey],
  );
  const focusKey = props.focus ? `${props.focus.x},${props.focus.y}` : "";
  useEffect(() => {
    // A kept view starts where the map first shows, and stays there.
    if (props.keep) {
      if (!views.has(props.keep)) setOwn(fit);
      return;
    }
    setOwn(null);
  }, [focusKey]);
  const view = own ?? fit;
  // None of the places the tile fits are in view: offer to show them (the view only moves when asked).
  const offscreen =
    !!props.keep &&
    (props.spots?.length ?? 0) > 0 &&
    !props.spots!.some((s) => s.x * CELL + CELL > view.x && s.x * CELL < view.x + view.w && s.y * CELL + CELL > view.y && s.y * CELL < view.y + view.h);

  // The map's size on screen, for the buttons that keep their size however far it's zoomed.
  const [px, setPx] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const read = (): void => {
      const r = svg.getBoundingClientRect();
      setPx((p) => (p.w === r.width && p.h === r.height ? p : { w: r.width, h: r.height }));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);
  const upp = px.w > 0 && px.h > 0 ? Math.max(view.w / px.w, view.h / px.h) : view.w / 320;

  const closeKey = props.closeUp ? `${props.closeUp.x},${props.closeUp.y}` : "";
  useEffect(() => {
    const c = props.closeUp;
    const r = svgRef.current?.getBoundingClientRect();
    if (!c || !r || r.width === 0) return;
    setOwn((prev) => {
      const box = prev ?? fit;
      const now = Math.max(box.w / r.width, box.h / r.height);
      // Big enough to tap a piece spot: about 170 pixels a tile, or as much as the map allows.
      const want = Math.min(now, CELL / Math.min(170, Math.min(r.width, r.height) * 0.6));
      const cx = c.x * CELL + CELL / 2;
      const cy = c.y * CELL + CELL / 2;
      const inside = cx > box.x + CELL / 2 && cx < box.x + box.w - CELL / 2 && cy > box.y + CELL / 2 && cy < box.y + box.h - CELL / 2;
      if (want >= now && inside) return prev;
      const w = box.w * (want / now);
      const h = box.h * (want / now);
      return { x: cx - w / 2, y: cy - h / 2, w, h };
    });
  }, [closeKey]);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; box: Box; startX: number; startY: number; dist: number } | null>(null);
  const lastTap = useRef<{ x: number; y: number; at: number } | null>(null);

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
  // Updates go through the previous view, so a burst of wheel events between renders all count.
  const zoom = (factor: number, about?: [number, number]): void =>
    setOwn((prev) => {
      const box = prev ?? fit;
      const [cx, cy] = about ?? [box.x + box.w / 2, box.y + box.h / 2];
      const most = Math.max(fit.w, fit.h, 6 * CELL) * 1.5;
      const w = Math.min(most, Math.max(1.5 * CELL, box.w * factor));
      const k = w / box.w;
      return { x: cx - (cx - box.x) * k, y: cy - (cy - box.y) * k, w, h: box.h * k };
    });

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
    if (!g || was !== 1 || g.moved >= 8) return;
    const p = toMap(e.clientX, e.clientY);
    if (!p) return;
    const x = Math.floor(p[0] / CELL);
    const y = Math.floor(p[1] / CELL);
    const prev = lastTap.current;
    const now = performance.now();
    if (props.onDoubleTap && prev && prev.x === x && prev.y === y && now - prev.at < 400) {
      lastTap.current = null;
      props.onDoubleTap(x, y);
      return;
    }
    lastTap.current = { x, y, at: now };
    props.onTap?.(x, y);
  };
  // Laptops: a two-finger slide (or the mouse wheel) pans, a pinch zooms. Browsers report a trackpad pinch as a
  // wheel event with Ctrl held (Safari as gesture events). The page itself never zooms: a pinch anywhere on it
  // zooms the map, about the pointer when it's over the map. The listeners live on the window and read the newest
  // view through a ref.
  const live = useRef({ zoom, fit });
  live.current = { zoom, fit };
  useEffect(() => {
    if (!props.pannable) return;
    const over = (x: number, y: number): boolean => {
      const r = svgRef.current?.getBoundingClientRect();
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const about = (x: number, y: number): [number, number] | undefined => (over(x, y) ? (toMap(x, y) ?? undefined) : undefined);
    const onWheel = (e: WheelEvent): void => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        live.current.zoom(Math.exp(Math.max(-30, Math.min(30, e.deltaY)) * 0.01), about(e.clientX, e.clientY));
        return;
      }
      if (!over(e.clientX, e.clientY)) return;
      e.preventDefault();
      const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      setOwn((prev) => {
        const box = prev ?? live.current.fit;
        const k = unitsPerPx(box) * px;
        return { ...box, x: box.x + e.deltaX * k, y: box.y + e.deltaY * k };
      });
    };
    let start = 1;
    let last = { x: 0, y: 0 };
    const onGesture = (e: Event): void => {
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      e.preventDefault();
      if (e.type === "gesturestart") {
        start = 1;
        last = { x: g.clientX, y: g.clientY };
        return;
      }
      const step = start / g.scale;
      start = g.scale;
      live.current.zoom(step, about(last.x, last.y));
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("gesturestart", onGesture, { passive: false });
    window.addEventListener("gesturechange", onGesture, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("gesturestart", onGesture);
      window.removeEventListener("gesturechange", onGesture);
    };
  }, [props.pannable]);

  const last = board.length - 1;
  const tileImage = (t: TownsPlaced, key: string, extra?: Record<string, unknown>) => (
    // A hair bigger than the cell, so no seam shows between tiles.
    <image key={key} href={tileUrl(theme, t.kind, key === "ghost")} x={t.x * CELL - 0.4} y={t.y * CELL - 0.4} width={CELL + 0.8} height={CELL + 0.8} transform={`rotate(${t.rot * 90} ${t.x * CELL + 50} ${t.y * CELL + 50})`} preserveAspectRatio="none" {...extra} />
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
      >
        <defs dangerouslySetInnerHTML={{ __html: art.defs("tt") + shade.defs }} />
        <path d={ground.squares} fill="url(#tt-field)" />
        <path d={ground.cities} fill="url(#tt-city)" />
        {board.map((t, i) => tileImage(t, `t${i}`))}
        {shade.shades.map((s, i) => (
          <g key={`sh${i}`} className="tt-shade">
            <path d={s.fields} fill={s.paint} opacity={0.42} style={{ mixBlendMode: "multiply" }} />
            <path d={s.fences} fill="none" stroke={s.paint} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
            <path d={s.cities} fill={s.paint} opacity={0.5} style={{ mixBlendMode: "multiply" }} />
            {art.roofOutline ? <path d={s.roofs} fill="none" stroke={s.paint} strokeWidth={2.4} strokeLinejoin="round" /> : <path d={s.roofs} fill={s.paint} stroke="#1d1a14" strokeWidth={0.6} />}
            <path d={s.walls} fill="none" stroke={s.paint} strokeWidth={3.4} strokeLinecap="round" />
            <path d={s.roads} fill="none" stroke={s.paint} strokeWidth={art.roadWidth} strokeLinecap="round" strokeLinejoin="round" />
            <path d={s.cloisters} fill="none" stroke={s.paint} strokeWidth={4} strokeLinejoin="round" />
            {s.flags.map(([x, y], k) => (
              <g key={k} transform={`translate(${x} ${y})`}>
                <path d="M0,0 L0,-17" stroke="#2d2418" strokeWidth={1.6} />
                <path d="M0,-17 L12,-13.5 L0,-10 Z" fill={s.paint} stroke="#14110c" strokeWidth={0.8} />
              </g>
            ))}
          </g>
        ))}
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
            aria-label={S.towns.spot(s.x, s.y)}
          />
        ))}
        {ghostAt ? (
          <g className="tt-ghost">
            {tileImage(ghostAt, "ghost", { opacity: props.targets ? 1 : 0.92 })}
            <rect x={ghostAt.x * CELL + 1.5} y={ghostAt.y * CELL + 1.5} width={CELL - 3} height={CELL - 3} fill="none" stroke={art.spot} strokeWidth={3} />
          </g>
        ) : null}
        <EffectsLayer board={board} effects={props.effects} colours={colours} />
        {Object.entries(props.latest ?? {}).map(([player, i]) => {
          const t = board[i];
          if (!t) return null;
          const c = colours[player] ?? "#fff";
          return (
            <g key={`glow-${player}`} className="tt-glow" pointerEvents="none">
              <rect x={t.x * CELL + 3} y={t.y * CELL + 3} width={CELL - 6} height={CELL - 6} rx={6} fill="none" stroke={c} strokeWidth={14} opacity={0.35} />
              <rect x={t.x * CELL + 3} y={t.y * CELL + 3} width={CELL - 6} height={CELL - 6} rx={6} fill="none" stroke={c} strokeWidth={4.5} />
            </g>
          );
        })}
        {props.showLast && !props.latest && last >= 0 && !ghostAt ? (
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
                <g
                  key={`${t.kind}${t.seg}`}
                  className={`tt-target${t.chosen ? " chosen" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={t.label}
                  aria-pressed={t.chosen}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => (t.chosen && props.onConfirmTarget ? props.onConfirmTarget() : props.onTarget?.(t))}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    if (t.chosen && props.onConfirmTarget) props.onConfirmTarget();
                    else props.onTarget?.(t);
                  }}
                >
                  <circle cx={x} cy={y} r={(t.kind === "abbot" ? 12 : 10) + 4} fill="transparent" stroke="none" />
                  <circle cx={x} cy={y} r={t.kind === "abbot" ? 12 : 10} fill={t.chosen ? "transparent" : "rgba(255,255,255,.55)"} stroke={t.kind === "abbot" ? "#1d1a14" : colour} strokeWidth={3} strokeDasharray={t.kind === "abbot" ? "4 3" : undefined} />
                  {t.chosen ? <image href={pieceUrl(theme, t.kind, colour)} x={x - 17} y={y - 17} width={34} height={34} /> : null}
                </g>
              );
            })
          : null}
        {(props.marks ?? []).map((m) => (
          <g
            key={m.key}
            className={`tt-mark${m.chosen ? " chosen" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={m.label}
            aria-pressed={m.chosen}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => props.onMark?.(m.key)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              props.onMark?.(m.key);
            }}
          >
            <circle cx={m.x} cy={m.y} r={17} fill={m.chosen ? art.spot : "rgba(20,21,24,.82)"} stroke={art.spot} strokeWidth={3} />
            <g transform={`translate(${m.x} ${m.y})`}>
              <PowerGlyph kind={m.glyph === "tower" ? "watchtower" : m.glyph} colour={m.chosen ? "#1d1a14" : "#fff"} />
            </g>
          </g>
        ))}
        {ghostAt && props.controls?.length ? <Controls cell={ghostAt} view={view} upp={upp} controls={props.controls} /> : null}
      </svg>
      {offscreen ? (
        <button type="button" className="btn tt-offscreen" onClick={() => setOwn(bounds(props.spots!, 0.8))}>
          {S.towns.spotsOffscreen}
        </button>
      ) : null}
      {props.pannable ? (
        <div className="tt-zoom">
          <button type="button" className="btn" aria-label={S.towns.zoomIn} onClick={() => zoom(1 / 1.4)}>
            <Icon name="plus" size={18} />
          </button>
          <button type="button" className="btn" aria-label={S.towns.zoomOut} onClick={() => zoom(1.4)}>
            <Icon name="minus" size={18} />
          </button>
          <button type="button" className="btn" aria-label={S.towns.fit} disabled={!props.keep && own === null && !following} onClick={() => setOwn(props.keep ? whole : own === null && following ? whole : null)}>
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

/** The round buttons above the new tile (below it when the tile is near the top of the view), a fixed size on screen. */
function Controls({ cell, view, upp, controls }: { cell: { x: number; y: number }; view: Box; upp: number; controls: readonly MapControl[] }) {
  const r = 22 * upp;
  const gap = 12 * upp;
  const cx = cell.x * CELL + CELL / 2;
  const above = cell.y * CELL - r - 8 * upp;
  // Below the tile instead when above would be off the top, or under the corner card (about 130 pixels tall).
  const cy = above - r < view.y + 130 * upp ? (cell.y + 1) * CELL + r + 8 * upp : above;
  const span = controls.length * 2 * r + (controls.length - 1) * gap;
  return (
    <g className="tt-controls">
      {controls.map((c, i) => {
        const x = cx - span / 2 + r + i * (2 * r + gap);
        const act = (): void => {
          if (!c.disabled) c.onClick();
        };
        return (
          <g
            key={c.label}
            className={`tt-control${c.primary ? " primary" : ""}`}
            role="button"
            tabIndex={c.disabled ? -1 : 0}
            aria-label={c.label}
            aria-disabled={c.disabled || undefined}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={act}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              act();
            }}
          >
            <title>{c.label}</title>
            <circle cx={x} cy={cy} r={r} strokeWidth={2 * upp} />
            {c.icon === "noFollower" ? (
              <svg x={x - r * 0.62} y={cy - r * 0.62} width={r * 1.24} height={r * 1.24} viewBox="0 0 24 24" aria-hidden="true">
                <path d={MEEPLE_PATH} transform="translate(12 12.5) scale(0.6)" fill="#fff" stroke="#14110c" strokeWidth={2} />
                <path d="M4,4 L20,20 M20,4 L4,20" stroke="#e5383b" strokeWidth={3.2} strokeLinecap="round" />
              </svg>
            ) : (
              <svg className="icon" x={x - r * 0.55} y={cy - r * 0.55} width={r * 1.1} height={r * 1.1} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[c.icon] }} />
            )}
          </g>
        );
      })}
    </g>
  );
}

/** A small picture of a power, about 20 across, centred on (0, 0). */
export function PowerGlyph({ kind, colour }: { kind: "mason" | "repair" | "bridge" | "saboteur" | "watchtower"; colour: string }) {
  const c = { fill: "none", stroke: colour, strokeWidth: 2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  if (kind === "bridge") return <path d="M-10,4 L10,4 M-10,4 Q0,-10 10,4 M-5,4 L-5,-1 M0,4 L0,-3 M5,4 L5,-1" {...c} />;
  if (kind === "watchtower") return <path d="M-6,10 L-6,-4 L6,-4 L6,10 Z M-8,-4 L-8,-9 L-4,-9 L-4,-6 L0,-6 L0,-9 L4,-9 L4,-6 L8,-6 L8,-9 M-2,10 L-2,4 L2,4 L2,10" {...c} />;
  if (kind === "saboteur") return <path d="M-9,-8 L-3,-2 L-6,2 L0,8 M3,-9 L1,-3 L6,0 L3,9 M-10,8 L10,8" {...c} />;
  // A mason (or a mason mending a wall): bricks.
  return <path d={`M-9,-7 L9,-7 L9,7 L-9,7 Z M-9,0 L9,0 M-2,-7 L-2,0 M4,0 L4,7 M-6,0 L-6,7${kind === "repair" ? " M6,-12 L6,-4 M2,-8 L10,-8" : ""}`} {...c} />;
}

/**
 * What power pieces left on the map: a fresh wall or road end where a side that didn't match was laid (by a
 * mason), a broken wall with rubble where a saboteur breached a city, bridges, and watchtowers.
 */
function EffectsLayer({ board, effects, colours }: { board: readonly TownsPlaced[]; effects?: TownsEffects; colours: Record<PlayerId, string> }) {
  const seams = useMemo(() => {
    const at = new Map(board.map((t, i) => [`${t.x},${t.y}`, i]));
    const breached = new Set((effects?.breaches ?? []).map((b) => `${b.tile}:${b.side}`));
    let walls = "";
    let ends = "";
    board.forEach((t, i) => {
      for (let side = 0; side < 4; side++) {
        const [dx, dy] = TOWNS_STEP[side]!;
        const n = at.get(`${t.x + dx!},${t.y + dy!}`);
        if (n === undefined) continue;
        const o = board[n]!;
        const mine = townsSide(t.kind, t.rot, side);
        const theirs = townsSide(o.kind, o.rot, (side + 2) % 4);
        if (mine === theirs || breached.has(`${i}:${side}`)) continue;
        const [a, b] = sideLine(t, side, 4);
        if (mine === "city") walls += `M${a[0]},${a[1]} L${b[0]},${b[1]} `;
        if (mine === "road") {
          const [mx, my] = sideMid(t, side, 7);
          ends += `M${mx - 4},${my} a4,4 0 1 0 8,0 a4,4 0 1 0 -8,0 `;
        }
      }
    });
    return { walls, ends };
  }, [board, effects?.breaches]);
  if (!effects && !seams.walls && !seams.ends) return null;
  return (
    <g className="tt-effects" pointerEvents="none">
      {seams.walls ? (
        <>
          <path d={seams.walls} fill="none" stroke="#4f4a42" strokeWidth={7} strokeLinecap="round" />
          <path d={seams.walls} fill="none" stroke="#d9d2c2" strokeWidth={4} strokeLinecap="round" strokeDasharray="5 2" />
        </>
      ) : null}
      {seams.ends ? <path d={seams.ends} fill="#bdb6a6" stroke="#4f4a42" strokeWidth={1.5} /> : null}
      {(effects?.bridges ?? []).map((b, i) => {
        const t = board[b.tile];
        if (!t) return null;
        const [a, z] = [sideMid(t, b.axis, -2), sideMid(t, b.axis + 2, -2)];
        const d = `M${a[0]},${a[1]} L${z[0]},${z[1]}`;
        return (
          <g key={`b${i}`}>
            <path d={d} stroke="#2d2418" strokeWidth={17} />
            <path d={d} stroke="#b48a5a" strokeWidth={13} />
            <path d={d} stroke={colours[b.player] ?? "#888"} strokeWidth={13} strokeDasharray="2 6" />
            <path d={d} stroke="#e6d3b0" strokeWidth={3} />
          </g>
        );
      })}
      {(effects?.breaches ?? []).map((b, i) => {
        const t = board[b.tile];
        if (!t) return null;
        const [mx, my] = sideMid(t, b.side, 6);
        const [a, z] = sideLine(t, b.side, 4);
        return (
          <g key={`r${i}`}>
            <path d={`M${a[0]},${a[1]} L${z[0]},${z[1]}`} stroke="#d0342c" strokeWidth={3} strokeDasharray="7 5" />
            {[
              [-9, 0, 5],
              [-2, 3, 6],
              [6, -1, 4.5],
              [12, 3, 3.5],
              [-14, 3, 3],
            ].map(([ox, oy, r], k) => (
              <circle key={k} cx={mx + ox!} cy={my + oy!} r={r} fill={k % 2 ? "#8b8476" : "#a59e8f"} stroke="#3b362f" strokeWidth={1} />
            ))}
            <path d={`M${mx - 6},${my - 10} L${mx - 2},${my - 4} L${mx - 5},${my} L${mx + 1},${my + 6}`} stroke="#3b362f" strokeWidth={1.6} fill="none" />
          </g>
        );
      })}
      {(effects?.towers ?? []).map((w, i) => {
        const t = board[w.tile];
        if (!t) return null;
        const seg = townsTile(t.kind).segments[w.seg];
        if (!seg) return null;
        const [px, py] = townsTurnPoint(seg.at, t.rot);
        const x = t.x * CELL + px + 13;
        const y = t.y * CELL + py - 12;
        const c = colours[w.player] ?? "#888";
        return (
          <g key={`w${i}`} transform={`translate(${x} ${y})`}>
            <ellipse cx={2} cy={11} rx={9} ry={3} fill="#000" opacity={0.3} />
            <path d="M-7,11 L-7,-6 L7,-6 L7,11 Z" fill="#b9b2a3" stroke="#3b362f" strokeWidth={1.4} />
            <path d="M-9,-6 L-9,-11 L-5,-11 L-5,-8 L-1,-8 L-1,-11 L3,-11 L3,-8 L5,-8 L5,-11 L9,-11 L9,-6 Z" fill="#b9b2a3" stroke="#3b362f" strokeWidth={1.4} />
            <path d="M0,-11 L0,-20" stroke="#3b362f" strokeWidth={1.4} />
            <path d="M0,-20 L9,-17 L0,-14 Z" fill={c} stroke="#14110c" strokeWidth={0.8} />
            <rect x={-2.5} y={2} width={5} height={9} fill="#3b362f" />
          </g>
        );
      })}
    </g>
  );
}

/** The middle of one side of a tile on the map, `inset` units in from the edge. */
function sideMid(t: TownsPlaced, side: number, inset: number): [number, number] {
  const s = ((side % 4) + 4) % 4;
  const [dx, dy] = TOWNS_STEP[s]!;
  return [t.x * CELL + 50 + dx! * (50 - inset), t.y * CELL + 50 + dy! * (50 - inset)];
}

/** One side of a tile on the map as a line, `inset` units in from the edge. */
function sideLine(t: TownsPlaced, side: number, inset: number): [[number, number], [number, number]] {
  const [mx, my] = sideMid(t, side, inset);
  const [dx, dy] = TOWNS_STEP[side]!;
  // Along the side: turn the outward direction a quarter turn.
  const ax = -dy!;
  const ay = dx!;
  return [
    [mx - ax * 50, my - ay * 50],
    [mx + ax * 50, my + ay * 50],
  ];
}

