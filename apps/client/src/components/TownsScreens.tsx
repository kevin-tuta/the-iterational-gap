import { useMemo, useState } from "react";
import { DEFAULT_SETTINGS, TOWNS, townsTile, townsTurnPoint, type PlayerId, type ScoreLine, type TownsEvent, type TownsKind, type TownsMove, type TownsPlaced, type TownsScore, type TownsSeat, type TownsTheme } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type RoomView, type TownsView } from "../room-state.js";
import { S } from "../strings.js";
import { TileCard, TownsMap, type Spot, type Target } from "../towns/TownsMap.js";
import { pieceUrl } from "../towns/art.js";
import type { UseRoom } from "../use-room.js";
import { PALETTE, swatchFor } from "./Avatar.js";
import { EventFlash } from "./BigFlash.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { GameHeader } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Tile Towns' screens. On your turn your phone shows the tile you drew, the map with every place it fits,
 * and then the new tile up close to put a follower or the abbot on it. Otherwise it shows whose turn it is
 * and the map. The big screen shows the whole map as it grows, the scores and the pieces in hand.
 */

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

/** Each player's colour: their own, or the next free one if someone in the game already has it. */
export function townsColours(order: readonly PlayerId[]): Record<PlayerId, string> {
  const used = new Set<string>();
  const out: Record<PlayerId, string> = {};
  for (const p of order) {
    let c: string = swatchFor(p).bg;
    if (used.has(c)) c = PALETTE.map((x) => x.bg as string).find((x) => !used.has(x)) ?? c;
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
  if (e.discarded.length > 0) lines.push(S.towns.discarded(e.discarded.length));
  return lines.length ? lines.join(" · ") : null;
}

function scoreText(view: RoomView, sc: TownsScore, end: boolean): string {
  const names = sc.players.map((p) => playerName(view, p));
  // A monastery or garden scored unfinished during the game is an abbot taken back.
  if (!end && !sc.done && (sc.feature === "monastery" || sc.feature === "garden")) return S.towns.abbotHome(names[0] ?? "", sc.points);
  return S.towns.scored(names, sc.points, sc.feature, sc.done);
}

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
              {S.towns.followersLeft(s.followers)} · {s.abbot ? S.towns.abbotIn : S.towns.abbotOut}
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

export function TownsTurnScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const st = room.view.towns?.state;
  if (!st) return <main className="page game" />;
  return st.current === room.view.you ? <MyTurn key={st.turn} room={room} st={st} onLeave={onLeave} /> : <Watch room={room} st={st} onLeave={onLeave} />;
}

function MyTurn({ room, st, onLeave }: { room: UseRoom; st: State; onLeave: () => void }) {
  const { view } = room;
  const theme = themeOf(view);
  const colours = useMemo(() => townsColours(st.order), [st.order]);
  const mine = colours[view.you ?? ""] ?? "#fff";
  const [rot, setRot] = useState(() => st.options[0]?.rot ?? 0);
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const [step, setStep] = useState<"place" | "piece">("place");
  const [move, setMove] = useState<TownsMove>({ kind: "none" });
  const [sent, setSent] = useState(false);
  const seat = st.seats.find((s) => s.player === view.you);

  const rotsAt = (x: number, y: number): number[] => st.options.filter((o) => o.x === x && o.y === y).map((o) => o.rot);
  const spots: Spot[] = useMemo(() => {
    const out = new Map<string, Spot>();
    for (const o of st.options) {
      const k = `${o.x},${o.y}`;
      out.set(k, { x: o.x, y: o.y, on: (out.get(k)?.on ?? false) || o.rot === rot });
    }
    return [...out.values()];
  }, [st.options, rot]);
  /** The next way round (from `from`, clockwise) the tile fits at a cell. */
  const nextRot = (x: number, y: number, from: number): number => {
    const ok = rotsAt(x, y);
    for (let i = 0; i < 4; i++) if (ok.includes((from + i) % 4)) return (from + i) % 4;
    return from;
  };
  const tap = (x: number, y: number): void => {
    if (rotsAt(x, y).length === 0) return;
    setSpot({ x, y });
    setRot(nextRot(x, y, rot));
  };
  const turn = (): void => setRot(spot ? nextRot(spot.x, spot.y, (rot + 1) % 4) : (rot + 1) % 4);
  const option = spot ? st.options.find((o) => o.x === spot.x && o.y === spot.y && o.rot === rot) : undefined;
  const ghost: TownsPlaced | null = spot && option ? { x: spot.x, y: spot.y, kind: st.tile, rot } : null;

  const targets: Target[] = option
    ? [
        ...option.follower.map((seg): Target => ({ seg, kind: "follower", label: S.towns.followerOn(segLabel(st.tile, rot, seg)), chosen: move.kind === "follower" && move.seg === seg })),
        ...option.abbot.map((seg): Target => ({ seg, kind: "abbot", label: S.towns.abbotOn(segLabel(st.tile, rot, seg)), chosen: move.kind === "abbot" && move.seg === seg })),
      ]
    : [];
  const abbot = st.pieces.find((p) => p.player === view.you && p.kind === "abbot");
  const abbotTile = abbot ? st.board[abbot.tile] : undefined;
  const recallPoints = abbotTile && spot ? Math.min(TOWNS.points.cloister, 1 + neighbours([...st.board, spot], abbotTile.x, abbotTile.y)) : 0;
  const send = (): void => {
    if (!spot || !option) return;
    setSent(true);
    room.townsPlace(st.turn, spot.x, spot.y, rot, move);
  };

  return (
    <main className="page game tt-page">
      <GameHeader label={S.towns.label(st.left)} title={S.towns.yourTurn} serverNow={room.serverNow} />
      {step === "place" ? (
        <>
          <div className="tt-drawn">
            <TileCard theme={theme} kind={st.tile} rot={rot} size={76} label={S.towns.yourTile} />
            <div className="tt-drawn-text">
              <button type="button" className="btn" onClick={turn}>
                <Icon name="redo" size={18} /> {S.towns.turn}
              </button>
              <p className="muted small">{spots.some((s) => s.on) ? S.towns.placeHint : S.towns.noFitTurned}</p>
            </div>
          </div>
          <TownsMap theme={theme} board={st.board} pieces={st.pieces} colours={colours} spots={spots} ghost={ghost} pannable onTap={tap} className="tt-phone-map" />
          <div className="tl-place-bar">
            <button type="button" className="btn primary big" disabled={!option} onClick={() => setStep("piece")}>
              {S.towns.toPiece}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted small">{S.towns.pieceHint}</p>
          <TownsMap theme={theme} board={st.board} pieces={st.pieces} colours={colours} ghost={ghost} focus={spot} targets={targets} mine={mine} onTarget={(t) => setMove({ kind: t.kind, seg: t.seg })} className="tt-phone-map tt-focus" />
          <div className="tt-choices" role="radiogroup" aria-label={S.towns.pieceTitle}>
            {targets.map((t) => (
              <button key={`${t.kind}${t.seg}`} type="button" role="radio" aria-checked={t.chosen} className={`btn tt-choice${t.chosen ? " on" : ""}`} onClick={() => setMove({ kind: t.kind, seg: t.seg })}>
                <PieceIcon theme={theme} kind={t.kind} colour={mine} size={24} /> {t.label}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={move.kind === "none"} className={`btn tt-choice${move.kind === "none" ? " on" : ""}`} onClick={() => setMove({ kind: "none" })}>
              {S.towns.none}
            </button>
            {st.recall ? (
              <button type="button" role="radio" aria-checked={move.kind === "recall"} className={`btn tt-choice${move.kind === "recall" ? " on" : ""}`} onClick={() => setMove({ kind: "recall" })}>
                <PieceIcon theme={theme} kind="abbot" colour={mine} size={24} /> {S.towns.recall}
              </button>
            ) : null}
          </div>
          {move.kind === "recall" ? <p className="muted small">{S.towns.recallHint(recallPoints)}</p> : null}
          <div className="tt-confirm tl-place-bar">
            <button type="button" className="btn" disabled={sent} onClick={() => setStep("place")}>
              {S.towns.back}
            </button>
            <button type="button" className="btn primary big" disabled={sent || !option} onClick={send}>
              {S.towns.confirm}
            </button>
          </div>
        </>
      )}
      {seat ? <p className="muted small center-text">{`${S.game.pts(seat.points)} · ${S.towns.followersLeft(seat.followers)} · ${seat.abbot ? S.towns.abbotIn : S.towns.abbotOut}`}</p> : null}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

function Watch({ room, st, onLeave }: { room: UseRoom; st: State; onLeave: () => void }) {
  const { view } = room;
  const theme = themeOf(view);
  const colours = useMemo(() => townsColours(st.order), [st.order]);
  const name = playerName(view, st.current);
  const playing = view.you !== null && st.order.includes(view.you);
  const last = eventText(view, st.last);
  return (
    <main className="page game tt-page">
      <GameHeader label={S.towns.label(st.left)} title={S.towns.turnOf(name)} serverNow={room.serverNow} />
      <div className="tt-drawn">
        <TileCard theme={theme} kind={st.tile} rot={0} size={64} label={S.towns.theirTile(name)} />
        <p className="waiting">{playing ? S.towns.waitTurn(name) : S.towns.watching}</p>
      </div>
      {last ? <p className="tt-last-line small">{last}</p> : null}
      <TownsMap theme={theme} board={st.board} pieces={st.pieces} colours={colours} showLast pannable className="tt-phone-map tt-mini" />
      <Seats view={view} seats={st.seats} current={st.current} colours={colours} />
      <PageFoot onLeave={onLeave} />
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
  const cs = townsColours(res.order);
  const ranks: number[] = [];
  res.scores.forEach((s, i) => ranks.push(i > 0 && s.points === res.scores[i - 1]!.points ? ranks[i - 1]! : i + 1));
  const features = ["road", "city", "monastery", "garden", "field"] as const;
  return (
    <div className={`tt-results${big ? " big" : ""}`}>
      <TownsMap theme={themeOf(view)} board={res.board} pieces={res.pieces} colours={cs} pannable={!big} className={big ? "tt-big-map" : "tt-phone-map"} />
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
  const colours = useMemo(() => townsColours(st?.order ?? []), [st?.order]);
  if (!st) return <main className="big-game" />;
  const theme = themeOf(view);
  const name = playerName(view, st.current);
  return (
    <main className="big-game tt-big">
      <header className="big-head">
        <span className="big-label">{S.towns.label(st.left)}</span>
      </header>
      <div className="tt-big-body">
        <TownsMap theme={theme} board={st.board} pieces={st.pieces} colours={colours} showLast className="tt-big-map" />
        <aside className="tt-big-side">
          <div className="tt-big-turn">
            <TileCard theme={theme} kind={st.tile} rot={0} size={110} label={S.towns.theirTile(name)} />
            <span className="tt-big-turn-text">
              <PieceIcon theme={theme} kind="follower" colour={colours[st.current] ?? "#888"} size={48} />
              <span className="big-status">{S.towns.turnOf(name)}</span>
            </span>
          </div>
          <Seats view={view} seats={st.seats} current={st.current} colours={colours} big />
          <p className="muted small scoring-note">{S.towns.scoringNote}</p>
        </aside>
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
