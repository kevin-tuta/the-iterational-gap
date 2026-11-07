import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SETTINGS, TOWNS, townsTile, townsTurnPoint, type PlayerId, type ScoreLine, type TownsEvent, type TownsKind, type TownsMove, type TownsPowerUse, type TownsPlaced, type TownsScore, type TownsSeat, type TownsTheme } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type RoomView, type TownsView } from "../room-state.js";
import { S } from "../strings.js";
import { PowerGlyph, TileCard, TownsMap, type MapControl, type Mark, type Spot, type Target } from "../towns/TownsMap.js";
import { pieceUrl } from "../towns/art.js";
import type { UseRoom } from "../use-room.js";
import { PALETTE, swatchOf } from "./Avatar.js";
import { EventFlash } from "./BigFlash.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { FullscreenButton } from "./FullscreenButton.js";
import { GameHeader } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Tile Towns' screens. The map fills the screen. A card in the corner says whose turn it is and what you
 * have in hand; tapping it opens the scores, the last turn and the menu. On your turn the tile you drew (or
 * your hand of tiles) sits along the bottom, the map glows where it fits, and then the new tile comes up close
 * to put a follower or the abbot on it. The big screen shows the map the same way, following the newest tiles
 * once the map is big.
 */

/** On a map bigger than this many tiles, the view follows the newest ones. */
const FOLLOW = 60;
/** The phone's map stays where the player left it, from turn to turn. */
const PHONE_VIEW = "tt-phone";

type State = NonNullable<TownsView["state"]>;
type Results = NonNullable<TownsView["results"]>;

const leaveLabel = (
  <>
    <Icon name="leave" size={16} /> {S.lobby.leave}
  </>
);

function PageFoot({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="imp-foot">
      <RuleBookButton game="towns" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

const themeOf = (view: RoomView): TownsTheme => view.settings.townsTheme ?? DEFAULT_SETTINGS.townsTheme;

/** Each player's colour: the one they picked in the lobby (nobody shares one), or a free one in rooms from before. */
export function townsColours(view: RoomView, order: readonly PlayerId[]): Record<PlayerId, string> {
  const used = new Set<string>();
  const out: Record<PlayerId, string> = {};
  for (const p of order) {
    let c: string = swatchOf(view, p).bg;
    if (used.has(c)) c = PALETTE.map((x) => x.bg).find((x) => !used.has(x)) ?? c;
    used.add(c);
    out[p] = c;
  }
  return out;
}

/** What a segment of a tile is, and where on the tile when the tile has more than one of its kind. */
function segLabel(kind: TownsKind, rot: number, seg: number): string {
  const segs = townsTile(kind).segments;
  const s = segs[seg]!;
  const name = S.towns.segs[s.type];
  if (segs.filter((x) => x.type === s.type).length < 2) return name;
  const [x, y] = townsTurnPoint(s.at, rot);
  return `${name}, ${S.towns.place(x < 36 ? "left" : x > 64 ? "right" : "", y < 36 ? "top" : y > 64 ? "bottom" : "")}`;
}

/** The banner for a turn: what scored, and tiles that fitted nowhere. */
function eventText(view: RoomView, e: TownsEvent | null, end = false): string | null {
  if (!e) return null;
  const lines = e.scores.map((sc) => scoreText(view, sc, end));
  if (e.used) lines.unshift(S.towns.used(playerName(view, e.player), e.used));
  for (const x of e.earned ?? []) lines.push(S.towns.earned(playerName(view, x.player), S.towns.powerNames[x.power].toLowerCase()));
  if (e.discarded.length > 0) lines.push(S.towns.discarded(e.discarded.length));
  return lines.length ? lines.join(" · ") : null;
}

function scoreText(view: RoomView, sc: TownsScore, end: boolean): string {
  const names = sc.players.map((p) => playerName(view, p));
  // A monastery or garden scored unfinished during the game is an abbot taken back.
  if (!end && !sc.done && (sc.feature === "monastery" || sc.feature === "garden")) return S.towns.abbotHome(names[0] ?? "", sc.points);
  return S.towns.scored(names, sc.points, sc.feature, sc.done);
}

/** What a player has in hand: followers, the abbot, and tiles when playing with hands. */
const piecesLine = (s: TownsSeat): string =>
  [S.towns.followersLeft(s.followers), s.abbot ? S.towns.abbotIn : S.towns.abbotOut, ...(s.held !== undefined ? [S.towns.heldTiles(s.held)] : []), ...(s.powers ? [S.towns.powersLine(s.powers)] : [])].join(" · ");

/** A player's piece as a small picture, for the lists. */
function PieceIcon({ theme, kind, colour, size }: { theme: TownsTheme; kind: "follower" | "abbot"; colour: string; size: number }) {
  return <img className="tt-piece-icon" src={pieceUrl(theme, kind, colour)} alt="" width={size} height={size} />;
}

/** Everyone's points and pieces in hand, in turn order, the player whose turn it is marked. */
function Seats({ view, seats, current, colours, big }: { view: RoomView; seats: readonly TownsSeat[]; current: PlayerId | null; colours: Record<PlayerId, string>; big?: boolean }) {
  const theme = themeOf(view);
  return (
    <ul className={`tt-seats${big ? " big" : ""}`} aria-label={S.towns.seatsTitle}>
      {seats.map((s) => (
        <li key={s.player} className={`tt-seat${s.player === current ? " now" : ""}${s.player === view.you ? " me" : ""}`}>
          <PieceIcon theme={theme} kind="follower" colour={colours[s.player] ?? "#888"} size={big ? 44 : 30} />
          <span className="grow">
            <span className="score-name">
              {playerName(view, s.player)}
              {s.player === view.you ? ` (${S.towns.you})` : ""}
            </span>
            <span className="tt-hand muted small">
              {piecesLine(s)}
            </span>
          </span>
          <strong>{S.game.pts(s.points)}</strong>
        </li>
      ))}
    </ul>
  );
}

const neighbours = (board: readonly { x: number; y: number }[], x: number, y: number): number => board.filter((t) => t !== null && Math.abs(t.x - x) <= 1 && Math.abs(t.y - y) <= 1 && (t.x !== x || t.y !== y)).length;

/** A few tiles in the chosen art, for the game's options. */
const PREVIEW: readonly TownsKind[] = ["D", "Vg", "B", "M", "X"];
const PREVIEW_RIVER: readonly TownsKind[] = ["r1", "r3", "r6", "r8", "r10"];

export function TownsArtPreview({ theme, river }: { theme: TownsTheme; river: boolean }) {
  return (
    <div className="tt-preview" aria-label={S.settings.townsThemes[theme]}>
      {(river ? [...PREVIEW_RIVER.slice(0, 2), ...PREVIEW.slice(0, 3)] : PREVIEW).map((k) => (
        <TileCard key={k} theme={theme} kind={k} rot={0} size={56} label="" />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ the phone, during the game */

type Tab = "scores" | "last" | "menu";

/** The card in the corner of the map: whose turn it is and your own pieces. Tap it for the scores, the last turn and the menu. */
function Hud({ view, st, colours, onLeave, big }: { view: RoomView; st: State; colours: Record<PlayerId, string>; onLeave?: () => void; big?: boolean }) {
  const theme = themeOf(view);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("scores");
  const name = playerName(view, st.current);
  const me = st.seats.find((s) => s.player === view.you);
  const last = eventText(view, st.last);
  return (
    <div className={`tt-hud${open ? " open" : ""}${big ? " big" : ""}`}>
      <button type="button" className="tt-hud-card" aria-expanded={open} aria-label={open ? S.towns.hudClose : S.towns.hudOpen} onClick={() => setOpen(!open)}>
        <span className="tt-hud-turn">
          <PieceIcon theme={theme} kind="follower" colour={colours[st.current] ?? "#888"} size={big ? 40 : 26} />
          <strong className="grow">{st.current === view.you ? S.towns.yourTurn : S.towns.turnOf(name)}</strong>
          <Icon name={open ? "close" : "sliders"} size={big ? 24 : 18} />
        </span>
        {me ? <span className="tt-hud-line small">{piecesLine(me)}</span> : null}
        <span className="tt-hud-line small muted">{S.towns.pile(st.left)}</span>
      </button>
      {open ? (
        <div className="tt-hud-panel">
          <div className="tt-tabs" role="tablist">
            {(["scores", "last", "menu"] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className="tt-tab" onClick={() => setTab(t)}>
                {S.towns.tabs[t]}
              </button>
            ))}
          </div>
          <div className="tt-tab-body" role="tabpanel">
            {tab === "scores" ? (
              <>
                <Seats view={view} seats={st.seats} current={st.current} colours={colours} />
                <p className="muted small scoring-note">{S.towns.scoringNote}</p>
              </>
            ) : tab === "last" ? (
              <p className="small">{last ?? S.towns.nothingYet}</p>
            ) : (
              <div className="tt-menu">
                <RuleBookButton game="towns" />
                <FullscreenButton className="btn ghost" />
                {onLeave ? <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} /> : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Your hand of tiles, along the bottom of the map: tap one to pick it. */
function HandStrip({ theme, hand, pick, onPick, size }: { theme: TownsTheme; hand: NonNullable<State["hand"]>; pick: number | null; onPick?: (i: number) => void; size: number }) {
  return (
    <div className="tt-hand-strip" role={onPick ? "radiogroup" : undefined} aria-label={S.towns.yourHand}>
      {hand.map((t, i) =>
        onPick ? (
          <button key={i} type="button" role="radio" aria-checked={pick === i} className={`tt-held${pick === i ? " on" : ""}`} onClick={() => onPick(i)}>
            <TileCard theme={theme} kind={t.kind} rot={0} size={size} label={S.towns.pickTile(i)} />
          </button>
        ) : (
          <span key={i} className="tt-held">
            <TileCard theme={theme} kind={t.kind} rot={0} size={size} label={S.towns.pickTile(i)} />
          </span>
        ),
      )}
    </div>
  );
}

/** A power readied on a turn, with where it goes once picked (for those that go on the map). */
type Arm =
  | { kind: "mason" }
  | { kind: "saboteur" }
  | { kind: "repair"; breach: number | null }
  | { kind: "bridge"; at: { tile: number; axis: number } | null }
  | { kind: "watchtower"; at: { tile: number; seg: number } | null }
  | null;

/** Your power pieces, as buttons: tap one to ready it for this turn (tap again to put it away). */
function PowerBar({ powers, breaches, arm, disabled, onPick }: { powers: NonNullable<TownsSeat["powers"]>; breaches: number; arm: string | null; disabled: boolean; onPick: (k: "mason" | "repair" | "saboteur" | "bridge" | "watchtower") => void }) {
  const kinds = (["mason", "repair", "saboteur", "bridge", "watchtower"] as const).filter((k) => (k === "repair" ? powers.mason > 0 && breaches > 0 : powers[k] > 0));
  if (kinds.length === 0) return null;
  return (
    <div className="tt-powers" role="group" aria-label={S.towns.powersTitle}>
      {kinds.map((k) => {
        const n = k === "repair" ? powers.mason : powers[k];
        const name = S.towns.powerNames[k];
        return (
          <button key={k} type="button" className={`tt-power${arm === k ? " on" : ""}`} aria-pressed={arm === k} disabled={disabled} onClick={() => onPick(k)}>
            <svg width="22" height="22" viewBox="-12 -12 24 24" aria-hidden="true">
              <PowerGlyph kind={k} colour="currentColor" />
            </svg>
            {k === "repair" ? name : S.towns.powerCount(n, name)}
          </button>
        );
      })}
    </div>
  );
}

export function TownsTurnScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const st = room.view.towns?.state;
  if (!st) return <main className="page game" />;
  return st.current === room.view.you ? <MyTurn key={st.turn} room={room} st={st} onLeave={onLeave} /> : <Watch room={room} st={st} onLeave={onLeave} />;
}

function MyTurn({ room, st, onLeave }: { room: UseRoom; st: State; onLeave: () => void }) {
  const { view } = room;
  const theme = themeOf(view);
  const colours = useMemo(() => townsColours(view, st.order), [view, st.order]);
  const mine = colours[view.you ?? ""] ?? "#fff";
  // Playing with hands, the tile is the one picked from the hand (none at first).
  const [pick, setPick] = useState<number | null>(null);
  const held = st.hand && pick !== null ? st.hand[pick] : undefined;
  const tile = st.hand ? held?.kind ?? null : st.tile;
  // A power readied for this turn, and where it goes for those that go on the map.
  const [arm, setArm] = useState<Arm>(null);
  const loose = arm?.kind === "mason" || arm?.kind === "saboteur" ? arm.kind : null;
  const asked = room.view.towns?.powerOptions;
  const looseOptions = loose && asked && asked.turn === st.turn && asked.kind === tile && asked.power === loose ? asked.options : null;
  useEffect(() => {
    if (loose && tile) room.townsPowerAsk(st.turn, tile, loose);
  }, [loose, tile, st.turn]);
  const options = loose ? (looseOptions ?? []) : st.hand ? (held?.options ?? []) : st.options;
  const [rot, setRot] = useState(() => options[0]?.rot ?? 0);
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const [step, setStep] = useState<"place" | "piece">("place");
  const [move, setMove] = useState<TownsMove>({ kind: "none" });
  const [sent, setSent] = useState(false);

  const rotsAt = (x: number, y: number): number[] => options.filter((o) => o.x === x && o.y === y).map((o) => o.rot);
  // Every place the tile fits glows; tapping one puts the tile there, turned a way that fits.
  const spots: Spot[] = useMemo(() => {
    const out = new Map<string, Spot>();
    for (const o of options) out.set(`${o.x},${o.y}`, { x: o.x, y: o.y, on: true });
    return [...out.values()];
  }, [options]);
  /** The next way round (from `from`, clockwise) the tile fits at a cell. */
  const nextRot = (x: number, y: number, from: number): number => {
    const ok = rotsAt(x, y);
    for (let i = 0; i < 4; i++) if (ok.includes((from + i) % 4)) return (from + i) % 4;
    return from;
  };
  // When the tile went down, so the second tap of a double tap that put it there doesn't also turn it.
  const placedAt = useRef(0);
  const tap = (x: number, y: number): void => {
    if (step !== "place" || rotsAt(x, y).length === 0 || (spot && spot.x === x && spot.y === y)) return;
    setSpot({ x, y });
    setRot(nextRot(x, y, rot));
    placedAt.current = performance.now();
  };
  const canTurn = spot !== null && rotsAt(spot.x, spot.y).length > 1;
  const turn = (): void => {
    if (spot && canTurn) setRot(nextRot(spot.x, spot.y, (rot + 1) % 4));
  };
  const doubleTap = (x: number, y: number): void => {
    if (step === "place" && spot && spot.x === x && spot.y === y && performance.now() - placedAt.current > 450) turn();
    else tap(x, y);
  };
  const option = spot ? options.find((o) => o.x === spot.x && o.y === spot.y && o.rot === rot) : undefined;
  const ghost: TownsPlaced | null = spot && option && tile ? { x: spot.x, y: spot.y, kind: tile, rot } : null;
  const choose = (i: number): void => {
    if (step !== "place" || i === pick) return;
    setPick(i);
    setSpot(null);
    setRot(st.hand?.[i]?.options[0]?.rot ?? 0);
  };

  const piece = step === "piece";
  const targets: Target[] =
    option && piece && tile
      ? [
          ...option.follower.map((seg): Target => ({ seg, kind: "follower", label: S.towns.followerOn(segLabel(tile, rot, seg)), chosen: move.kind === "follower" && move.seg === seg })),
          ...option.abbot.map((seg): Target => ({ seg, kind: "abbot", label: S.towns.abbotOn(segLabel(tile, rot, seg)), chosen: move.kind === "abbot" && move.seg === seg })),
        ]
      : [];
  const abbot = st.pieces.find((p) => p.player === view.you && p.kind === "abbot");
  const abbotTile = abbot ? st.board[abbot.tile] : undefined;
  const recallPoints = abbotTile && spot ? Math.min(TOWNS.points.cloister, 1 + neighbours([...st.board, spot], abbotTile.x, abbotTile.y)) : 0;
  const powerUse: TownsPowerUse | undefined =
    arm === null
      ? undefined
      : arm.kind === "mason" || arm.kind === "saboteur"
        ? { kind: arm.kind }
        : arm.kind === "repair"
          ? arm.breach === null ? undefined : { kind: "repair", breach: arm.breach }
          : arm.kind === "bridge"
            ? arm.at === null ? undefined : { kind: "bridge", tile: arm.at.tile, axis: arm.at.axis }
            : arm.at === null ? undefined : { kind: "watchtower", tile: arm.at.tile, seg: arm.at.seg };
  const send = (m: TownsMove): void => {
    if (!spot || !option || !tile || sent) return;
    setMove(m);
    setSent(true);
    room.townsPlace(st.turn, spot.x, spot.y, rot, m, st.hand ? tile : undefined, powerUse);
  };
  const myPowers = st.seats.find((x) => x.player === view.you)?.powers;
  const breaches = st.effects?.breaches ?? [];
  /** Readies a power, or puts it away if it was ready. */
  const ready = (kind: "mason" | "repair" | "saboteur" | "bridge" | "watchtower"): void => {
    if (step !== "place" || sent) return;
    setSpot(null);
    if (arm?.kind === kind) return setArm(null);
    if (kind === "mason" || kind === "saboteur") setArm({ kind });
    else if (kind === "repair") setArm({ kind, breach: null });
    else if (kind === "bridge") setArm({ kind, at: null });
    else setArm({ kind: "watchtower", at: null });
  };
  // Places to tap for a power that goes on the map.
  const marks: Mark[] = [];
  if (arm?.kind === "repair")
    breaches.forEach((b, i) => {
      const t = st.board[b.tile];
      if (!t) return;
      const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][b.side]!;
      marks.push({ key: `r${i}`, x: t.x * 100 + 50 + dx! * 40, y: t.y * 100 + 50 + dy! * 40, glyph: "repair", label: S.towns.markLabel.repair, chosen: arm.breach === i });
    });
  if (arm?.kind === "bridge")
    for (const b of st.bridgeSpots ?? []) {
      const t = st.board[b.tile];
      if (t) marks.push({ key: `b${b.tile}:${b.axis}`, x: t.x * 100 + 50, y: t.y * 100 + 50, glyph: "bridge", label: S.towns.markLabel.bridge, chosen: arm.at?.tile === b.tile && arm.at.axis === b.axis });
    }
  if (arm?.kind === "watchtower")
    for (const w of st.towerSpots ?? []) {
      const t = st.board[w.tile];
      const seg = t ? townsTile(t.kind).segments[w.seg] : undefined;
      if (!t || !seg) continue;
      const [px, py] = townsTurnPoint(seg.at, t.rot);
      marks.push({ key: `w${w.tile}:${w.seg}`, x: t.x * 100 + px, y: t.y * 100 + py, glyph: "tower", label: S.towns.markLabel.tower, chosen: arm.at?.tile === w.tile && arm.at.seg === w.seg });
    }
  const mark = (key: string): void => {
    if (!arm) return;
    if (arm.kind === "repair") setArm({ kind: "repair", breach: Number(key.slice(1)) });
    else if (arm.kind === "bridge") {
      const [tile2, axis] = key.slice(1).split(":").map(Number);
      setArm({ kind: "bridge", at: { tile: tile2!, axis: axis! } });
    } else if (arm.kind === "watchtower") {
      const [tile2, seg] = key.slice(1).split(":").map(Number);
      setArm({ kind: "watchtower", at: { tile: tile2!, seg: seg! } });
    }
  };
  // A power that goes on the map waits for its place before the tile can be laid.
  const waiting = arm !== null && !loose && powerUse === undefined;
  const chosen = move.kind === "follower" || move.kind === "abbot";
  const controls: MapControl[] = piece
    ? [
        { icon: "undo", label: S.towns.undo, disabled: sent, onClick: () => { setMove({ kind: "none" }); setStep("place"); } },
        { icon: "noFollower", label: S.towns.none, disabled: sent, onClick: () => send({ kind: "none" }) },
        { icon: "check", label: S.towns.confirmPiece, primary: true, disabled: sent || !chosen, onClick: () => send(move) },
      ]
    : [
        { icon: "redo", label: S.towns.turn, disabled: !canTurn, onClick: turn },
        { icon: "noFollower", label: S.towns.layNone, disabled: sent, onClick: () => send({ kind: "none" }) },
        { icon: "check", label: S.towns.layIt, primary: true, onClick: () => { setMove({ kind: "none" }); setStep("piece"); } },
      ];

  const hint = piece
    ? targets.length > 0
      ? S.towns.pieceHint
      : S.towns.noPieceHere
    : !tile
      ? S.towns.handHint
      : arm && waiting
        ? marks.length > 0
          ? S.towns.powerHint[arm.kind]
          : S.towns.noPowerSpots
        : arm && !loose && !spot
          ? S.towns.powerChosen[arm.kind as "repair" | "bridge" | "watchtower"]
          : loose && !spot
            ? looseOptions === null
              ? S.towns.asking
              : looseOptions.length > 0
                ? S.towns.powerHint[loose]
                : S.towns.noPowerSpots
            : spot
              ? S.towns.turnHint
              : S.towns.placeHint;
  return (
    <main className="tt-full">
      <TownsMap
        theme={theme}
        board={st.board}
        pieces={st.pieces}
        colours={colours}
        claims={st.claims}
        latest={st.latest}
        spots={piece || waiting ? undefined : spots}
        effects={st.effects}
        marks={piece ? undefined : marks}
        onMark={mark}
        ghost={ghost}
        targets={piece ? targets : undefined}
        mine={mine}
        onTarget={(t) => setMove({ kind: t.kind, seg: t.seg })}
        onConfirmTarget={() => send(move)}
        controls={sent ? undefined : controls}
        closeUp={piece ? spot : null}
        follow={FOLLOW}
        keep={PHONE_VIEW}
        pannable
        onTap={tap}
        onDoubleTap={doubleTap}
        className="tt-full-map"
      />
      <Hud view={view} st={st} colours={colours} onLeave={onLeave} />
      <div className="tt-tray">
        <p className="small tt-hint">{hint}</p>
        {piece ? (
          <div className="tt-choices">
            {st.recall ? (
              <button type="button" className="btn tt-choice" disabled={sent} onClick={() => send({ kind: "recall" })}>
                <PieceIcon theme={theme} kind="abbot" colour={mine} size={24} /> {S.towns.recallFor(recallPoints)}
              </button>
            ) : null}
          </div>
        ) : null}
        {!piece && myPowers ? <PowerBar powers={myPowers} breaches={breaches.length} arm={arm?.kind ?? null} disabled={sent} onPick={ready} /> : null}
        {piece ? null : st.hand ? (
          <HandStrip theme={theme} hand={st.hand} pick={pick} onPick={choose} size={56} />
        ) : tile ? (
          <div className="tt-hand-strip">
            <TileCard theme={theme} kind={tile} rot={rot} size={56} label={S.towns.yourTile} />
          </div>
        ) : null}
      </div>
    </main>
  );
}

function Watch({ room, st, onLeave }: { room: UseRoom; st: State; onLeave: () => void }) {
  const { view } = room;
  const theme = themeOf(view);
  const colours = useMemo(() => townsColours(view, st.order), [view, st.order]);
  const name = playerName(view, st.current);
  const playing = view.you !== null && st.order.includes(view.you);
  return (
    <main className="tt-full">
      <TownsMap theme={theme} board={st.board} pieces={st.pieces} colours={colours} claims={st.claims} latest={st.latest} effects={st.effects} showLast follow={FOLLOW} keep={PHONE_VIEW} pannable className="tt-full-map" />
      <Hud view={view} st={st} colours={colours} onLeave={onLeave} />
      <div className="tt-tray">
        <div className="tt-tray-row">
          {st.tile ? <TileCard theme={theme} kind={st.tile} rot={0} size={44} label={S.towns.theirTile(name)} /> : null}
          <p className="small tt-hint">{!playing ? S.towns.watching : st.tile ? S.towns.waitTurn(name) : S.towns.choosing(name)}</p>
        </div>
        {st.hand ? <HandStrip theme={theme} hand={st.hand} pick={null} size={44} /> : null}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ the end */

function finalHeadline(view: RoomView, scores: readonly ScoreLine[]): string {
  const top = scores[0]?.points ?? 0;
  if (top <= 0) return S.game.resultsTitle;
  return S.towns.winner(scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

function ResultsBody({ view, res, big }: { view: RoomView; res: Results; big?: boolean }) {
  const cs = townsColours(view, res.order);
  const ranks: number[] = [];
  res.scores.forEach((s, i) => ranks.push(i > 0 && s.points === res.scores[i - 1]!.points ? ranks[i - 1]! : i + 1));
  const features = ["road", "city", "monastery", "garden", "field"] as const;
  return (
    <div className={`tt-results${big ? " big" : ""}`}>
      <TownsMap theme={themeOf(view)} board={res.board} pieces={res.pieces} colours={cs} claims={res.claims} effects={res.effects} pannable={!big} className={big ? "tt-big-map" : "tt-phone-map"} />
      <section className="results">
        <ol className="score-list">
          {res.scores.map((s, i) => {
            const t = res.tally.find((x) => x.player === s.player);
            return (
              <li key={s.player} className={`score-row${ranks[i] === 1 && s.points > 0 ? " first" : ""}${s.player === view.you ? " me" : ""}`}>
                <span className="rank">{ranks[i]}</span>
                <PieceIcon theme={themeOf(view)} kind="follower" colour={cs[s.player] ?? "#888"} size={big ? 44 : 30} />
                <span className="grow">
                  <span className="score-name">{playerName(view, s.player)}</span>
                  {t ? (
                    <span className="muted small tt-tally">
                      {features
                        .filter((f) => t[f] > 0)
                        .map((f) => `${S.towns.tally[f]} ${t[f]}`)
                        .join(" · ")}
                    </span>
                  ) : null}
                </span>
                <strong>{S.game.pts(s.points)}</strong>
              </li>
            );
          })}
        </ol>
        {res.end.length > 0 ? (
          <details className="tt-end" open={big}>
            <summary className="lbl section-lbl">{S.towns.endTitle}</summary>
            <ul>
              {res.end.map((sc, i) => (
                <li key={i} className="small">
                  {scoreText(view, sc, true)}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <p className="muted small scoring-note">{S.towns.scoringNote}</p>
      </section>
    </div>
  );
}

export function TownsResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.towns?.results;
  if (!res) return <main className="page game" />;
  return (
    <main className="page game tt-page">
      <GameHeader label={S.towns.gameOver} title={finalHeadline(view, res.scores)} serverNow={room.serverNow} />
      <ResultsBody view={view} res={res} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.playAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <p className="waiting">{playAgainLine(view)}</p>
        )}
      </footer>
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ big screen */

export function BigTowns({ view }: { view: RoomView }) {
  const st = view.towns?.state;
  const colours = useMemo(() => townsColours(view, st?.order ?? []), [view, st?.order]);
  if (!st) return <main className="big-game" />;
  const theme = themeOf(view);
  const name = playerName(view, st.current);
  return (
    <main className="tt-full tt-big">
      <TownsMap theme={theme} board={st.board} pieces={st.pieces} colours={colours} claims={st.claims} latest={st.latest} effects={st.effects} showLast follow={FOLLOW} className="tt-full-map" />
      <Hud view={view} st={st} colours={colours} big />
      <div className="tt-big-tile">
        {st.tile ? <TileCard theme={theme} kind={st.tile} rot={0} size={110} label={S.towns.theirTile(name)} /> : <span className="big-status">{S.towns.choosing(name)}</span>}
      </div>
      <EventFlash id={st.last?.id ?? null} text={eventText(view, st.last)} tone={st.last && st.last.scores.length > 0 ? "good" : "info"} icon={st.last && st.last.scores.length > 0 ? "★" : "↻"} />
    </main>
  );
}

export function BigTownsResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const res = view.towns?.results;
  if (!res) return <main className="big-game" />;
  return (
    <main className="big-game tt-big">
      <header className="big-head">
        <h1 className="big-title">{finalHeadline(view, res.scores)}</h1>
        <RuleBookButton game="towns" className="btn ghost big-rules" />
        {onPlayAgain ? (
          <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <span className="big-status muted">{playAgainLine(view)}</span>
        )}
      </header>
      <ResultsBody view={view} res={res} big />
    </main>
  );
}
