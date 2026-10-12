import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { TILES, TILE_VALUES, premiumAt, type PlayerId, type Premium, type Tile, type TileCell } from "@dtg/protocol";
import { useDeadline } from "../game-hooks.js";
import { hostOf, isHost, playerName, screenHosts, type RoomView, type TilesView } from "../room-state.js";
import { S } from "../strings.js";
import { boardWindow, bounds, gridFromLayout, isCrossed, lineAt, tilesIn, keepHeld, layoutFromGrid, liftTile, liftTiles, ownTiles, placeTile, shiftTiles, tileAt, tilesInWords, unknownWords, wordAt, type BoardWindow, type Layout } from "../tiles/layout.js";
import { TILE_THEMES, useTileTheme, type TileTheme } from "../tiles/theme.js";
import { backspace, cancelTyping, clearGroup, fillPhantoms, phantomsIn, prunePhantoms, shiftGroup, squareKey, startTyping, turn, typeLetter, type Board, type Cursor, type Group, type Phantoms, type Typing } from "../tiles/typing.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { FullscreenButton } from "./FullscreenButton.js";
import { Countdown, GameHeader } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/** Square sizes the board can be shown at (px). */
const CELL_SIZES = [26, 36, 46] as const;
/** A press that moves further than this is a drag, not a tap (px). */
const DRAG_START = 8;
/** How long after a move the layout is saved to the room, and how long a "peeled" note or a new tile's glow lasts (ms). */
const SAVE_AFTER_MS = 250;
const NOTE_MS = 4000;

const TOTAL_MS = TILES.maxSeconds * 1000;
const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));
const leaveLabel = (
  <>
    <Icon name="leave" size={16} /> {S.lobby.leave}
  </>
);

/** A player's screen for the word tile game: their board and tiles, or the standings if they are only watching. */
export function TilesScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const t = room.view.tiles;
  const [theme, setTheme] = useTileTheme();
  if (t && t.hand.length > 0) return <TilesBoard room={room} tiles={t} theme={theme} onTheme={setTheme} />;
  return <TilesWatch room={room} onLeave={onLeave} />;
}

/** The board's look, as a small tile on its board. */
function Swatch({ theme }: { theme: TileTheme }) {
  return (
    <span className="wt-swatch" data-wt-theme={theme} aria-hidden="true">
      <span className="wt-swatch-tile">A</span>
    </span>
  );
}

/** Picks how the board and tiles look on this device. */
function ThemeMenu({ theme, onTheme }: { theme: TileTheme; onTheme: (t: TileTheme) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="wt-theme">
      <button type="button" className="icon-btn fs-btn" aria-label={S.tiles.theme} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Swatch theme={theme} />
      </button>
      {open ? (
        <div className="wt-theme-menu" role="radiogroup" aria-label={S.tiles.theme}>
          {TILE_THEMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={theme === name}
              onClick={() => {
                onTheme(name);
                setOpen(false);
              }}
            >
              <Swatch theme={name} />
              {S.tiles.themes[name]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ playing */

/** Every premium square on the board, worked out once. */
const PREMIUMS: readonly { x: number; y: number; kind: Premium }[] = Array.from({ length: TILES.board * TILES.board }, (_, i) => {
  const x = i % TILES.board;
  const y = Math.floor(i / TILES.board);
  return { x, y, kind: premiumAt(x, y) };
}).filter((p): p is { x: number; y: number; kind: Premium } => p.kind !== null);

const squareXY = (key: string): { x: number; y: number } => {
  const [x, y] = key.split(",").map(Number) as [number, number];
  return { x, y };
};

/** Squares ahead of the cursor that are tinted to show which way the word will run. */
const TRAIL = 5;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** How many changes Undo can walk back. */
const UNDO_STEPS = 100;

function TilesBoard({ room, tiles: t, theme, onTheme }: { room: UseRoom; tiles: TilesView; theme: TileTheme; onTheme: (t: TileTheme) => void }) {
  const { view } = room;
  // The layout lives here while playing; it starts from what the room saved (a refresh puts the board back).
  const [layout, setLayout] = useState<Layout>(() => layoutFromGrid(t.grid));
  const [phantoms, setPhantoms] = useState<Phantoms>({});
  const [typing, setTyping] = useState<Typing | null>(null);
  // A red line for the player: a letter typed without a tile for it, or a word dropped where it doesn't fit.
  const [warn, setWarn] = useState<string | null>(null);
  // Whether a tap on the board brings up the keyboard: on by default where there is a real one.
  const [keys, setKeys] = useState(() => (typeof window.matchMedia === "function" ? window.matchMedia("(pointer: fine)").matches : true));
  const [selected, setSelected] = useState<number | null>(null);
  // A group picked by dragging a box over the board: its tiles and red letters go back, or move, as one.
  const [sel, setSel] = useState<Group | null>(null);
  // "Move" is on: the arrows (or a tap on a square) move the group.
  const [moving, setMoving] = useState(false);
  // "Select" is on: a drag anywhere on the board draws the box, even from a tile or with a finger (which otherwise scrolls).
  const [selectMode, setSelectMode] = useState(false);
  const [marquee, setMarquee] = useState<{ from: { x: number; y: number }; to: { x: number; y: number } } | null>(null);
  const lasso = useRef<{ from: { x: number; y: number }; px: number; py: number; active: boolean; tile: number | null } | null>(null);
  const skipClick = useRef(false);
  const [ghost, setGhost] = useState<{ id: number; x: number; y: number; group: number[] } | null>(null);
  const [zoom, setZoom] = useState(1);
  // The board as it was before each change, newest last, for Undo.
  const [history, setHistory] = useState<readonly { layout: Layout; phantoms: Phantoms; typing: Typing | null }[]>([]);
  const [refusal, setRefusal] = useState<TilesView["refused"]>(null);
  const [fresh, setFresh] = useState<ReadonlySet<number>>(new Set());
  const [peelNote, setPeelNote] = useState<string | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean; group: number[] } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const rack = useRef<HTMLDivElement>(null);
  const keyInput = useRef<HTMLInputElement>(null);
  const cell = CELL_SIZES[zoom]!;
  const scrabble = view.settings.tilesScrabble;
  // Scrabble mode's premiums sit on a board with edges; the plain game's board goes on as far as anyone can build.
  const size = scrabble ? TILES.board : TILES.openBoard;

  const hand = t.hand;
  const grid = useMemo(() => gridFromLayout(layout, hand), [layout, hand]);
  const loose = hand.filter((x) => !(x.id in layout));
  const letterOf = useMemo(() => new Map(hand.map((x) => [x.id, x.letter])), [hand]);
  // Runs the room doesn't know as words, from its answer to the last save: marked as soon as it arrives.
  const unknown = useMemo(() => unknownWords(grid, hand, t.badWords), [grid, hand, t.badWords]);
  const typed = useMemo(() => new Set(typing?.run.flatMap((e) => (e.kind === "tile" ? [e.id] : [])) ?? []), [typing]);
  // The picked group as it stands now: what has since left the board (an undo, a dump, a red letter filled) is no longer in it.
  const group = useMemo<Group | null>(() => {
    if (!sel) return null;
    const ids = sel.ids.filter((id) => id in layout);
    const keys = sel.keys.filter((k) => k in phantoms);
    return ids.length + keys.length > 0 ? { ids, keys } : null;
  }, [sel, layout, phantoms]);
  const dropGroup = (): void => {
    setSel(null);
    setMoving(false);
  };
  const goingOut = t.bunch < t.players.length;

  /** Every change the player makes to the board goes through here: it also clears the last refusal. */
  const setBoard = (next: Board): void => {
    if (next.layout !== layout || next.phantoms !== phantoms) setHistory((h) => [...h.slice(-(UNDO_STEPS - 1)), { layout, phantoms, typing }]);
    // A letter that was missing is filled as soon as a tile for it comes free.
    const filled = fillPhantoms({ layout: next.layout, phantoms: prunePhantoms(next.phantoms, next.layout) }, hand);
    setLayout(filled.layout);
    setPhantoms(filled.phantoms);
    setRefusal(null);
    setWarn(null);
  };
  const move = (next: Layout): void => setBoard({ layout: next, phantoms });
  /** Slides the picked group; says so when there is no room. */
  const moveGroup = (dx: number, dy: number): void => {
    if (!group) return;
    const r = shiftGroup({ layout, phantoms }, group, dx, dy, size);
    if (!r) {
      setWarn(S.tiles.noRoom);
      return;
    }
    setBoard(r.board);
    setSel(r.group);
  };
  /** Puts the board back as it was before the last change (a dumped tile stays dumped). */
  const undo = (): void => {
    const last = history.at(-1);
    if (!last) return;
    setHistory(history.slice(0, -1));
    setLayout(keepHeld(last.layout, hand));
    setPhantoms(last.phantoms);
    setTyping(last.typing);
    setSelected(null);
    setRefusal(null);
    setWarn(null);
  };

  // A dumped tile leaves the board with it, and a newly drawn one goes straight to a square waiting for its letter.
  useEffect(() => {
    const filled = fillPhantoms({ layout: keepHeld(layout, hand), phantoms }, hand);
    setLayout(filled.layout);
    setPhantoms(filled.phantoms);
    setSelected((s) => (s !== null && !hand.some((x) => x.id === s) ? null : s));
    // Only a change of tiles: the board's own changes are filled as they are made.
  }, [hand]);

  // Newly drawn tiles glow for a moment.
  useEffect(() => {
    if (t.drew.length === 0) return;
    setFresh(new Set(t.drew));
    const timer = setTimeout(() => setFresh(new Set()), NOTE_MS);
    return () => clearTimeout(timer);
  }, [t.deal, t.drew]);

  useEffect(() => setRefusal(t.refused), [t.refused]);

  const peelAt = t.peel?.at ?? null;
  const peeler = t.peel?.player ?? null;
  useEffect(() => {
    if (peelAt === null) return;
    setPeelNote(peeler === view.you ? S.tiles.youPeeled : S.tiles.peeled(playerName(view, peeler)));
    const timer = setTimeout(() => setPeelNote(null), NOTE_MS);
    return () => clearTimeout(timer);
    // Only a new peel restarts the note; the roster changing must not.
  }, [peelAt, peeler]);

  // Save the layout to the room a moment after each change, and whatever is there when time runs out.
  const saved = useRef(layout);
  useEffect(() => {
    if (saved.current === layout) return;
    const timer = setTimeout(() => {
      saved.current = layout;
      room.tilesGrid(grid);
    }, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [layout, grid, room]);
  useDeadline(view.deadline, room.serverNow, () => room.tilesGrid(grid));
  // Coming back to a board (a refresh): ask the room once which of its words it doesn't know.
  useEffect(() => {
    if (grid.length > 0) room.tilesGrid(grid);
    // Once, with the board as restored.
  }, []);

  // The part of the board that is drawn: everything on it and the cursor, with room all round. It grows as the
  // grid does and never shrinks, so there is always more board to build on and nothing jumps about.
  const cursor = typing?.cursor ?? null;
  const cursorShown = cursor !== null && cursor.x < size && cursor.y < size;
  const winRef = useRef<BoardWindow | null>(null);
  const win = useMemo(() => {
    const squares = [...Object.values(layout), ...Object.keys(phantoms).map(squareXY), ...(cursor && cursorShown ? [cursor] : [])];
    return (winRef.current = boardWindow(winRef.current, squares, size));
  }, [layout, phantoms, cursor, cursorShown, size]);
  // When the board grows to the left or upwards, scroll by as much so what was in view stays put.
  const origin = useRef({ x: win.x, y: win.y });
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) {
      el.scrollLeft += (origin.current.x - win.x) * cell;
      el.scrollTop += (origin.current.y - win.y) * cell;
    }
    origin.current = { x: win.x, y: win.y };
    // The square size changing re-centres the board below; only the board growing is made up for here.
  }, [win.x, win.y]);

  // Start with the grid (or the middle of an empty board) in view, and keep it there when the squares change size.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const b = bounds(grid) ?? { x: win.x + win.w / 2, y: win.y + win.h / 2, w: 0, h: 0 };
    el.scrollLeft = (b.x + b.w / 2 - win.x) * cell - el.clientWidth / 2;
    el.scrollTop = (b.y + b.h / 2 - win.y) * cell - el.clientHeight / 2;
    // Only a change of square size re-centres; moving tiles must not scroll the board.
  }, [cell]);

  // Keep the typing cursor in view as the word grows.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !cursor) return;
    const left = (cursor.x - win.x) * cell;
    const top = (cursor.y - win.y) * cell;
    if (left < el.scrollLeft) el.scrollLeft = left - cell;
    else if (left + cell > el.scrollLeft + el.clientWidth) el.scrollLeft = left + 2 * cell - el.clientWidth;
    if (top < el.scrollTop) el.scrollTop = top - cell;
    else if (top + cell > el.scrollTop + el.clientHeight) el.scrollTop = top + 2 * cell - el.clientHeight;
  }, [cursor, cell, win.x, win.y]);

  // With the cursor resting on a tile and nothing typed yet, the word through it (the cursor's way) is picked.
  const cursorDown = cursor?.dir === "down";
  const word = useMemo(
    () => (typing && typing.run.length === 0 ? wordAt(layout, typing.cursor.x, typing.cursor.y, typing.cursor.dir === "down") : []),
    [typing, layout],
  );
  /** The tiles that move or go back with the picked word: its own, not the letters other words share. */
  const wordOwn = useMemo(() => ownTiles(layout, word, cursorDown), [layout, word, cursorDown]);

  /** Points the typing cursor at a square; pointing at the square it is on turns the word instead. */
  const pointAt = (x: number, y: number): void => {
    setWarn(null);
    dropGroup();
    setTyping((cur) => {
      if (cur && cur.cursor.x === x && cur.cursor.y === y) return turn(cur);
      if (tileAt(layout, x, y) === null) return startTyping(x, y, cur?.cursor.dir ?? "across");
      // On a tile of a word, start along the word, so typing writes over it. A second tap (or Tab) turns to build off it.
      const inAcross = wordAt(layout, x, y, false).length >= 2;
      const inDown = wordAt(layout, x, y, true).length >= 2;
      return startTyping(x, y, inDown && !inAcross ? "down" : "across");
    });
    if (keys) keyInput.current?.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };

  /** Sends the picked group, or the picked word (leaving the letters other words share), back to the player's tiles. */
  const toBank = (): void => {
    if (group) {
      setBoard(clearGroup({ layout, phantoms }, group));
      dropGroup();
      return;
    }
    if (word.length === 0) return;
    move(liftTiles(layout, wordOwn));
    setTyping(null);
    setSelected(null);
  };

  /** A key while a word is being typed. Returns whether the key was used. */
  const press = (key: string): boolean => {
    const arrow = ARROWS[key];
    if (group) {
      if (key === "Backspace" || key === "Delete") {
        toBank();
        return true;
      }
      if (key === "Escape" || key === "Enter") {
        dropGroup();
        return true;
      }
      if (arrow && moving) {
        moveGroup(arrow[0], arrow[1]);
        return true;
      }
      // Anything else lets go of the group and does what it usually does.
      dropGroup();
    }
    if (arrow) {
      // Arrows walk the cursor over the board. With no cursor, it picks up where the last one was, or
      // (the first time) starts in the middle of what's showing.
      const el = scroller.current;
      const from = typing?.cursor ?? lastCursor.current ?? {
        x: win.x + Math.floor(((el?.scrollLeft ?? 0) + (el?.clientWidth ?? 0) / 2) / cell) - arrow[0],
        y: win.y + Math.floor(((el?.scrollTop ?? 0) + (el?.clientHeight ?? 0) / 2) / cell) - arrow[1],
        dir: "across" as const,
      };
      const x = Math.max(0, Math.min(size - 1, from.x + arrow[0]));
      const y = Math.max(0, Math.min(size - 1, from.y + arrow[1]));
      setTyping(startTyping(x, y, from.dir));
      setSelected(tileAt(layout, x, y));
      setWarn(null);
      return true;
    }
    if (!typing) return false;
    const now: Board = { layout, phantoms };
    if (key === "Escape") {
      setBoard(cancelTyping(now, typing));
      setTyping(null);
      setSelected(null);
    } else if (key === "Enter") {
      setTyping(null);
      setWarn(null);
    } else if (key === "Delete" && word.length > 0) {
      toBank();
    } else if (key === "Tab") {
      setTyping(turn(typing));
    } else if (key === "Backspace" && typing.run.length === 0) {
      // Nothing typed yet: Backspace takes the line through the cursor apart from its far end, red letters
      // included. A letter another word shares stays, and so does a lone tile that is part of a word the other way.
      const { x, y, dir } = typing.cursor;
      const down = dir === "down";
      const line = lineAt(layout, phantoms, x, y, down);
      const removable = (sq: (typeof line)[number]): boolean => sq.id === null || (line.length >= 2 ? !isCrossed(layout, sq.id, down) : wordAt(layout, x, y, !down).length < 2);
      const last = line.findLast(removable);
      if (last) {
        if (last.id !== null) move(liftTile(layout, last.id));
        else setBoard({ layout, phantoms: Object.fromEntries(Object.entries(phantoms).filter(([k]) => k !== squareKey(last.x, last.y))) });
        // When the square under the cursor goes, the cursor steps back onto what is left of the word, so Backspace can carry on.
        const back = down ? { x, y: y - 1 } : { x: x - 1, y };
        if (last.x === x && last.y === y && back.x >= 0 && back.y >= 0) setTyping(startTyping(back.x, back.y, dir));
      }
    } else if (key === "Backspace") {
      const r = backspace(now, typing);
      setBoard(r.board);
      setTyping(r.typing);
    } else if (/^[a-zA-Z]$/.test(key)) {
      const letter = key.toUpperCase();
      const r = typeLetter(now, typing, hand, letter, size);
      setBoard(r.board);
      setTyping(r.typing);
      setWarn(r.missing ? S.tiles.missing(letter) : null);
      setSelected(null);
    } else return false;
    return true;
  };
  const lastCursor = useRef<Cursor | null>(null);
  if (typing) lastCursor.current = typing.cursor;
  const pressRef = useRef(press);
  pressRef.current = press;
  const undoRef = useRef(undo);
  undoRef.current = undo;
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target && target !== keyInput.current && target.closest("input,textarea,select")) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoRef.current();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (pressRef.current(e.key)) e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  const inside = (el: HTMLElement | null, x: number, y: number): boolean => {
    const r = el?.getBoundingClientRect();
    return !!r && x >= r.left && x < r.right && y >= r.top && y < r.bottom;
  };
  /** The board square under a point on the screen, or null when the point isn't on the visible board. */
  const squareAt = (x: number, y: number): { x: number; y: number } | null => {
    const r = board.current?.getBoundingClientRect();
    if (!r || !inside(scroller.current, x, y)) return null;
    const cx = Math.floor((x - r.left) / cell);
    const cy = Math.floor((y - r.top) / cell);
    return cx < 0 || cy < 0 || cx >= win.w || cy >= win.h ? null : { x: win.x + cx, y: win.y + cy };
  };

  /** A drag that draws a box over the board. Starts from an empty square with a mouse; from anywhere when Select is on. */
  const lassoStart = (e: PointerEvent<HTMLElement>, tile: number | null): void => {
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // As for a tile drag: without capture the box still follows the pointer while it is over the board.
    }
    lasso.current = { from: sq, px: e.clientX, py: e.clientY, active: false, tile };
  };
  const lassoMove = (e: PointerEvent<HTMLElement>): void => {
    const l = lasso.current;
    if (!l) return;
    if (!l.active && Math.hypot(e.clientX - l.px, e.clientY - l.py) < DRAG_START) return;
    l.active = true;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq) setMarquee({ from: l.from, to: sq });
  };
  /** Ends the drag: everything inside the box is picked. A press that never became a drag is left to be a tap. */
  const lassoEnd = (e: PointerEvent<HTMLElement>): void => {
    const l = lasso.current;
    lasso.current = null;
    if (!l) return;
    if (!l.active) {
      if (l.tile !== null) tapTile(l.tile);
      return;
    }
    const to = squareAt(e.clientX, e.clientY) ?? marquee?.to ?? l.from;
    const picked = { ids: tilesIn(layout, l.from, to), keys: phantomsIn(phantoms, l.from, to) };
    setMarquee(null);
    setSel(picked.ids.length + picked.keys.length > 0 ? picked : null);
    setMoving(false);
    setTyping(null);
    setSelected(null);
    setWarn(null);
    // The click that follows this release must not move the cursor there.
    skipClick.current = true;
    setTimeout(() => (skipClick.current = false), 0);
  };
  const lassoCancel = (): void => {
    lasso.current = null;
    setMarquee(null);
  };
  const onBoardDown = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 || (e.target instanceof HTMLElement && e.target.closest("button"))) return;
    if (selectMode || e.pointerType === "mouse") lassoStart(e, null);
  };

  /** A tap on a tile: one in the rack is picked up (or put down); one on the board also takes the typing cursor. */
  const tapTile = (id: number): void => {
    const at = layout[id];
    if (!at) {
      setSelected((s) => (s === id ? null : id));
      return;
    }
    setSelected(id);
    pointAt(at.x, at.y);
  };

  const onDown = (e: PointerEvent<HTMLButtonElement>, id: number): void => {
    if (e.button !== 0) return;
    if (selectMode && id in layout) {
      lassoStart(e, id);
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some browsers refuse capture for a pointer that has already lifted; the drag still works while over the tile.
    }
    // A tile of the picked group or word takes the rest along (a word, only its own tiles); any other tile moves alone.
    const along = group?.ids.includes(id) ? [...group.ids] : wordOwn.length > 1 && wordOwn.includes(id) ? wordOwn : [id];
    drag.current = { id, x: e.clientX, y: e.clientY, moved: false, group: along };
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>): void => {
    if (lasso.current) return lassoMove(e);
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_START) return;
    d.moved = true;
    setGhost({ id: d.id, x: e.clientX, y: e.clientY, group: d.group });
  };
  const onUp = (e: PointerEvent<HTMLButtonElement>): void => {
    if (lasso.current) return lassoEnd(e);
    const d = drag.current;
    drag.current = null;
    setGhost(null);
    if (!d) return;
    if (!d.moved) {
      tapTile(d.id);
      return;
    }
    const sq = squareAt(e.clientX, e.clientY);
    const from = layout[d.id];
    if (group?.ids.includes(d.id) && from) {
      // The picked group goes as one, red letters and all, and stays picked.
      if (sq) moveGroup(sq.x - from.x, sq.y - from.y);
      else if (inside(rack.current, e.clientX, e.clientY)) toBank();
    } else if (d.group.length > 1 && from) {
      if (sq) {
        const next = shiftTiles(layout, d.group, sq.x - from.x, sq.y - from.y, size);
        if (next) move(next);
        else setWarn(S.tiles.noRoom);
      } else if (inside(rack.current, e.clientX, e.clientY)) move(liftTiles(layout, d.group));
      setTyping(null);
    } else if (sq) move(placeTile(layout, d.id, sq.x, sq.y));
    else if (inside(rack.current, e.clientX, e.clientY)) move(liftTile(layout, d.id));
    setSelected(null);
  };
  const onCancel = (): void => {
    drag.current = null;
    setGhost(null);
    lassoCancel();
  };
  /** A keyboard "click" (no pointer) taps too; pointer taps are handled on release. */
  const onTileClick = (e: MouseEvent, id: number): void => {
    e.stopPropagation();
    if (e.detail === 0) tapTile(id);
  };

  /** A tap on an empty square: a tile picked up from the rack goes there; otherwise the typing cursor does. */
  const onBoardClick = (e: MouseEvent): void => {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq) return;
    if (group && moving) {
      // The group's top-left corner goes to the square tapped.
      const at = [...group.ids.map((id) => layout[id]!), ...group.keys.map(squareXY)];
      moveGroup(sq.x - Math.min(...at.map((a) => a.x)), sq.y - Math.min(...at.map((a) => a.y)));
      return;
    }
    if (selected !== null && !(selected in layout)) {
      move(placeTile(layout, selected, sq.x, sq.y));
      setSelected(null);
      return;
    }
    const key = squareKey(sq.x, sq.y);
    if (key in phantoms) setPhantoms(Object.fromEntries(Object.entries(phantoms).filter(([k]) => k !== key)));
    setSelected(null);
    pointAt(sq.x, sq.y);
  };
  const onRackClick = (): void => {
    if (selected === null || !(selected in layout)) return;
    move(liftTile(layout, selected));
    setSelected(null);
  };

  const tileButton = (tile: Tile, style?: CSSProperties) => (
    <button
      key={tile.id}
      type="button"
      className={`wt-tile${selected === tile.id ? " selected" : ""}${ghost?.group.includes(tile.id) ? " dragging" : ""}${fresh.has(tile.id) ? " fresh" : ""}${word.includes(tile.id) || group?.ids.includes(tile.id) ? " in-word" : ""}${typed.has(tile.id) ? " typed" : ""}${style && unknown.tiles.has(tile.id) ? " unknown" : ""}`}
      style={style}
      aria-label={style && unknown.tiles.has(tile.id) ? S.tiles.unknown(tile.letter) : S.tiles.tile(tile.letter)}
      aria-pressed={selected === tile.id}
      onPointerDown={(e) => onDown(e, tile.id)}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onClick={(e) => onTileClick(e, tile.id)}
    >
      {tile.letter}
      {scrabble ? (
        <span className="wt-val" aria-hidden="true">
          {TILE_VALUES[tile.letter]}
        </span>
      ) : null}
      {style && unknown.flags.has(tile.id) ? (
        <span className="wt-q" aria-hidden="true">
          ?
        </span>
      ) : null}
    </button>
  );

  const selectedLetter = selected === null ? null : (letterOf.get(selected) ?? null);
  const canDump = selectedLetter !== null && t.bunch >= TILES.dumpDraw;
  const warning = warn !== null || refusal !== null;
  const note =
    warn !== null
      ? warn
      : refusal
        ? refusal.reason === "words"
          ? `${S.tiles.refused.words} ${refusal.words.join(", ")}`
          : S.tiles.refused[refusal.reason]
        : group
          ? moving
            ? S.tiles.movingHint
            : S.tiles.groupHint(group.ids.length + group.keys.length)
          : selectMode
            ? S.tiles.selectHint
            : typing
          ? word.length > 1
            ? S.tiles.wordHint
            : word.length === 1
              ? S.tiles.tileHint
              : S.tiles.typingHint
          : (peelNote ?? (goingOut ? S.tiles.lastTiles : loose.length > 0 ? S.tiles.rackHint : S.tiles.rackEmpty));
  const across = cursor?.dir === "across";

  return (
    <main className="wt" data-wt-theme={theme} style={{ "--cell": `${cell}px` } as CSSProperties}>
      <header className="game-head wt-head">
        <div className="game-head-text">
          <div className="lbl">{S.games.names.tiles}</div>
          <div className="wt-bunch">
            {S.tiles.bunch(t.bunch)}
            {scrabble && t.score !== null ? <span className="wt-score"> · {S.tiles.yourScore(t.score)}</span> : null}
          </div>
        </div>
        <ThemeMenu theme={theme} onTheme={onTheme} />
        <FullscreenButton />
        <Countdown deadline={view.deadline} totalMs={TOTAL_MS} serverNow={room.serverNow} />
      </header>

      <Rivals view={view} tiles={t} />

      <p className={`wt-note${warning ? " refused" : ""}`} role="status" aria-live="polite">
        {note}
      </p>

      <div className="wt-stage">
      <div ref={scroller} className="wt-scroller" aria-label={S.tiles.board}>
        <div
          ref={board}
          className={`wt-board${selectMode ? " selecting" : ""}`}
          // The board's texture is pinned to the squares, not to the corner of the part that is drawn.
          style={{ width: win.w * cell, height: win.h * cell, backgroundPosition: `${-win.x * cell}px ${-win.y * cell}px` }}
          onClick={onBoardClick}
          onPointerDown={onBoardDown}
          onPointerMove={lassoMove}
          onPointerUp={lassoEnd}
          onPointerCancel={lassoCancel}
        >
          {marquee ? (
            <span
              className="wt-marquee"
              aria-hidden="true"
              style={{
                left: (Math.min(marquee.from.x, marquee.to.x) - win.x) * cell,
                top: (Math.min(marquee.from.y, marquee.to.y) - win.y) * cell,
                width: (Math.abs(marquee.to.x - marquee.from.x) + 1) * cell,
                height: (Math.abs(marquee.to.y - marquee.from.y) + 1) * cell,
              }}
            />
          ) : null}
          {scrabble
            ? PREMIUMS.map((p) => (
                <span key={`pr-${p.x}-${p.y}`} className={`wt-prem wt-prem-${p.kind.toLowerCase()}`} title={S.tiles.premiums[p.kind]} style={{ left: p.x * cell, top: p.y * cell }} aria-hidden="true">
                  {p.kind}
                </span>
              ))
            : null}
          {cursor && cursorShown ? (
            <>
              <span
                className="wt-trail"
                aria-hidden="true"
                style={{
                  left: (cursor.x - win.x) * cell,
                  top: (cursor.y - win.y) * cell,
                  width: (across ? Math.min(TRAIL, win.x + win.w - cursor.x) : 1) * cell,
                  height: (across ? 1 : Math.min(TRAIL, win.y + win.h - cursor.y)) * cell,
                  backgroundImage: `linear-gradient(${across ? "to right" : "to bottom"}, rgba(255,122,69,.45), rgba(255,122,69,0))`,
                }}
              />
              <span className="wt-cursor" role="img" aria-label={S.tiles.cursor[cursor.dir]} style={{ left: (cursor.x - win.x) * cell, top: (cursor.y - win.y) * cell }}>
                {across ? "→" : "↓"}
              </span>
            </>
          ) : null}
          {Object.entries(phantoms).map(([key, letter]) => {
            const { x, y } = squareXY(key);
            return (
              <span key={`ph-${key}`} className={`wt-tile wt-phantom${group?.keys.includes(key) ? " in-word" : ""}`} role="img" aria-label={S.tiles.phantom(letter)} style={{ left: (x - win.x) * cell, top: (y - win.y) * cell }}>
                {letter}
              </span>
            );
          })}
          {hand.map((tile) => {
            const at = layout[tile.id];
            return at ? tileButton(tile, { left: (at.x - win.x) * cell, top: (at.y - win.y) * cell }) : null;
          })}
        </div>
      </div>
        <div className="wt-zoom">
          <button type="button" className="icon-btn ring-btn wt-select-btn" aria-label={S.tiles.select} title={S.tiles.select} aria-pressed={selectMode} onClick={() => setSelectMode((on) => !on)}>
            <span className="wt-select-ico" aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn ring-btn" aria-label={S.tiles.undo} title={S.tiles.undo} disabled={history.length === 0} onClick={undo}>
            <Icon name="undo" />
          </button>
          <button type="button" className="icon-btn ring-btn" aria-label={S.tiles.zoomOut} disabled={zoom === 0} onClick={() => setZoom((z) => Math.max(0, z - 1))}>
            <Icon name="minus" />
          </button>
          <button type="button" className="icon-btn ring-btn" aria-label={S.tiles.zoomIn} disabled={zoom === CELL_SIZES.length - 1} onClick={() => setZoom((z) => Math.min(CELL_SIZES.length - 1, z + 1))}>
            <Icon name="plus" />
          </button>
        </div>
      </div>

      <div ref={rack} className={`wt-rack${loose.length === 0 ? " empty" : ""}`} aria-label={S.tiles.rack} onClick={onRackClick}>
        {loose.map((tile) => tileButton(tile))}
      </div>

      <footer className="wt-actions">
        <button type="button" className="icon-btn ring-btn wt-keys-btn" aria-label={S.tiles.keyboard} aria-pressed={keys} onClick={() => setKeys((k) => !k)}>
          Aa
        </button>
        <button type="button" className="btn ghost wt-bank" disabled={word.length === 0 && !group} aria-label={group ? S.tiles.groupToBankLabel : S.tiles.toBankLabel} onClick={toBank}>
          {S.tiles.toBank}
        </button>
        {group ? (
          <button type="button" className="btn ghost wt-dump wt-move" aria-pressed={moving} title={S.tiles.moveHint} onClick={() => setMoving((on) => !on)}>
            {S.tiles.move}
          </button>
        ) : (
        <button
          type="button"
          className="btn ghost wt-dump"
          disabled={!canDump}
          title={S.tiles.dumpHint}
          aria-label={selectedLetter !== null ? S.tiles.dumpLabel(selectedLetter) : S.tiles.dumpHint}
          onClick={() => {
            if (selected === null) return;
            room.tilesDump(selected);
            setSelected(null);
          }}
        >
          {S.tiles.dump}
        </button>
        )}
        <button type="button" className="btn primary wt-peel" disabled={loose.length > 0} title={loose.length > 0 ? S.tiles.peelHint(loose.length) : undefined} onClick={() => room.tilesPeel(grid)}>
          {goingOut ? S.tiles.bananas : S.tiles.peel}
        </button>
      </footer>

      {/* Phones have no keys until a text field has focus: this one takes it. It always holds one character, so a soft keyboard's Backspace registers as a change. */}
      <input
        ref={keyInput}
        className="wt-keys"
        value="-"
        aria-label={S.tiles.typeHere}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        tabIndex={-1}
        onChange={(e) => {
          const text = e.target.value;
          if (text.length === 0) press("Backspace");
          else {
            const last = text.replace("-", "").at(-1);
            if (last !== undefined) press(last);
          }
        }}
      />

      {ghost
        ? ghost.group.map((id) => {
            // A word keeps its shape under the finger: each tile sits where it is relative to the one being held.
            const held = layout[ghost.id];
            const at = layout[id];
            const dx = held && at ? (at.x - held.x) * cell : 0;
            const dy = held && at ? (at.y - held.y) * cell : 0;
            return (
              <span key={id} className="wt-tile wt-ghost" style={{ left: ghost.x + dx, top: ghost.y + dy }} aria-hidden="true">
                {letterOf.get(id)}
              </span>
            );
          })
        : null}
    </main>
  );
}

/** The other players in one line each: how many tiles they've placed and how often they've peeled. Never their letters. */
function Rivals({ view, tiles: t }: { view: RoomView; tiles: TilesView }) {
  return (
    <ul className="wt-rivals" aria-label={S.lobby.players}>
      {t.players.map((p) => {
        const player = view.players.find((x) => x.id === p.player);
        return (
          <li key={p.player} className={`wt-rival${p.player === view.you ? " me" : ""}`} title={S.tiles.placed(p.placed, p.tiles)}>
            {player ? <Avatar player={player} size={22} /> : null}
            <span className="wt-rival-name">{playerName(view, p.player)}</span>
            <span className="wt-rival-count">
              {p.placed}/{p.tiles}
              {p.score !== null ? ` · ${S.tiles.score(p.score)}` : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ watching, standings */

/** Everyone's progress as bars: tiles placed out of tiles held, and peels so far. */
function Standings({ view, tiles: t, big }: { view: RoomView; tiles: TilesView; big?: boolean }) {
  return (
    <ul className={`wt-standings${big ? " big" : ""}`}>
      {t.players.map((p) => {
        const player = view.players.find((x) => x.id === p.player);
        const pct = p.tiles > 0 ? Math.round((p.placed / p.tiles) * 100) : 0;
        return (
          <li key={p.player} className="wt-standing">
            {player ? <Avatar player={player} size={big ? 48 : 32} /> : null}
            <span className="wt-standing-name">{playerName(view, p.player)}</span>
            <span className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={p.tiles} aria-valuenow={p.placed} aria-label={S.tiles.placed(p.placed, p.tiles)}>
              <span className="progress-fill" style={{ width: `${pct}%` }} />
            </span>
            <span className="wt-standing-count">{S.tiles.placed(p.placed, p.tiles)}</span>
            <span className="wt-standing-peels">{p.score !== null ? S.tiles.score(p.score) : S.tiles.peels(p.peels)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function lastPeelLine(view: RoomView, t: TilesView): string {
  if (t.bunch < t.players.length) return S.tiles.lastTiles;
  return t.peel ? S.tiles.peeled(playerName(view, t.peel.player)) : S.tiles.rules;
}

function TilesWatch({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const t = view.tiles;
  return (
    <main className="page game">
      <GameHeader label={S.games.names.tiles} title={t ? S.tiles.bunch(t.bunch) : undefined} deadline={view.deadline} totalMs={TOTAL_MS} serverNow={room.serverNow} />
      <p className="muted">{S.tiles.watching}</p>
      {t ? <Standings view={view} tiles={t} /> : null}
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </main>
  );
}

/** The big screen while tiles are in play: the bunch, the clock and how far along everyone is (never anyone's letters). */
export function BigTiles({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const t = view.tiles;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.games.names.tiles}</span>
        <Countdown deadline={view.deadline} totalMs={TOTAL_MS} serverNow={serverNow} size={96} />
      </header>
      {t ? (
        <>
          <h1 className="big-title">{S.tiles.bunch(t.bunch)}</h1>
          <p className="big-status" aria-live="polite">
            {lastPeelLine(view, t)}
          </p>
          {t.boards ? <LiveBoards view={view} tiles={t} /> : <Standings view={view} tiles={t} big />}
        </>
      ) : null}
    </main>
  );
}

/** Every player's board as it stands, for a big screen the host has set to show them. */
function LiveBoards({ view, tiles: t }: { view: RoomView; tiles: TilesView }) {
  const [theme] = useTileTheme();
  return (
    <ul className="wt-boards big live" data-wt-theme={theme}>
      {(t.boards ?? []).map((b) => {
        const player = view.players.find((x) => x.id === b.player);
        const progress = t.players.find((p) => p.player === b.player);
        const name = playerName(view, b.player);
        return (
          <li key={b.player} className="wt-result">
            <div className="wt-result-head">
              {player ? <Avatar player={player} size={40} /> : null}
              <span className="score-name grow">{name}</span>
              <span className="wt-result-left">
                {progress ? S.tiles.placed(progress.placed, progress.tiles) : ""}
                {progress && progress.score !== null ? ` · ${S.tiles.score(progress.score)}` : ""}
              </span>
            </div>
            <MiniBoard tiles={b.tiles} grid={b.grid} bad={[]} label={S.tiles.boardOf(name)} />
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ results */

/** A finished board, cropped to the tiles on it. Runs the room found not to be words are marked. */
export function MiniBoard({ tiles, grid, bad, label }: { tiles: readonly Tile[]; grid: readonly TileCell[]; bad: readonly string[]; label: string }) {
  const b = bounds(grid);
  if (!b) return <p className="muted small">{S.tiles.emptyBoard}</p>;
  const letters = new Map(tiles.map((x) => [x.id, x.letter]));
  const marked = tilesInWords(grid, tiles, bad);
  return (
    <div className="wt-mini" role="img" aria-label={label} style={{ "--cols": b.w, gridTemplateColumns: `repeat(${b.w}, minmax(0, var(--mini, 30px)))` } as CSSProperties}>
      {grid.map((c) => (
        <span key={c.id} className={`wt-mini-tile${marked.has(c.id) ? " bad" : ""}`} style={{ gridColumn: c.x - b.x + 1, gridRow: c.y - b.y + 1 }} aria-hidden="true">
          {letters.get(c.id)}
        </span>
      ))}
    </div>
  );
}

function headline(view: RoomView, winner: PlayerId | null): string {
  const top = view.tiles?.results?.boards.find((b) => b.player === winner);
  if (winner !== null && top && top.score !== null) return winner === view.you ? S.tiles.youWonScore(top.score) : S.tiles.wonScore(playerName(view, winner), top.score);
  if (winner === null) return S.tiles.timeUp;
  return winner === view.you ? S.tiles.youWon : S.tiles.wonBy(playerName(view, winner));
}

/** Scrabble mode only: who went out, since that isn't always who won. */
function outLine(view: RoomView): string | null {
  const results = view.tiles?.results;
  if (!results || results.boards.every((b) => b.score === null)) return null;
  return results.out === null ? S.tiles.nobodyOut : S.tiles.wentOut(playerName(view, results.out));
}

function Boards({ view, big }: { view: RoomView; big?: boolean }) {
  const results = view.tiles?.results;
  const [theme] = useTileTheme();
  if (!results) return null;
  return (
    <ol className={`wt-boards${big ? " big" : ""}`} data-wt-theme={theme}>
      {results.boards.map((b, i) => {
        const player = view.players.find((x) => x.id === b.player);
        const name = playerName(view, b.player);
        return (
          <li key={b.player} className={`wt-result${b.player === results.winner ? " first" : ""}${b.player === view.you ? " me" : ""}`}>
            <div className="wt-result-head">
              <span className="rank">{i + 1}</span>
              {player ? <Avatar player={player} size={big ? 44 : 32} /> : null}
              <span className="score-name grow">{name}</span>
              <span className="wt-result-left">
                {b.score !== null ? `${S.tiles.score(b.score)} · ` : ""}
                {S.tiles.left(b.left)}
              </span>
            </div>
            <MiniBoard tiles={b.tiles} grid={b.grid} bad={b.bad} label={S.tiles.boardOf(name)} />
            {b.bad.length > 0 ? <p className="wt-result-bad small">{S.tiles.notWords(b.bad)}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}

export function TilesResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const results = view.tiles?.results;
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={results ? headline(view, results.winner) : S.game.resultsTitle} serverNow={room.serverNow} />
      {outLine(view) ? <p className="muted">{outLine(view)}</p> : null}
      <Boards view={view} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.playAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <p className="waiting">{playAgainLine(view)}</p>
        )}
        <RuleBookButton game="tiles" />
        <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
      </footer>
    </main>
  );
}

export function BigTilesResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const results = view.tiles?.results;
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{results ? headline(view, results.winner) : S.game.resultsTitle}</h1>
        <RuleBookButton game="tiles" className="btn ghost big-rules" />
        {onPlayAgain ? (
          <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <span className="big-status muted">{playAgainLine(view)}</span>
        )}
      </header>
      {outLine(view) ? <p className="big-status muted">{outLine(view)}</p> : null}
      <Boards view={view} big />
    </main>
  );
}
