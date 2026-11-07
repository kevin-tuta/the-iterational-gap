import { useRef, useState, type FormEvent, type PointerEvent } from "react";
import { DIAL, type PlayerId, type ScoreLine } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type DialView, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar, initialOf, swatchOf } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * On the Dial's screens: the reader sees the target on the dial and gives a clue; everyone else turns their
 * dial to where they think the clue puts it; then the target is shown with every dial.
 */

type Round = NonNullable<DialView["round"]>;
type Reveal = NonNullable<DialView["reveal"]>;

const leaveLabel = (
  <>
    <Icon name="leave" size={16} /> {S.lobby.leave}
  </>
);

function Face({ view, id, size }: { view: RoomView; id: PlayerId; size: number }) {
  const player = view.players.find((p) => p.id === id);
  return player ? <Avatar player={player} size={size} /> : null;
}

function PageFoot({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="imp-foot">
      <RuleBookButton game="dial" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

/* ------------------------------------------------------------------ the dial */

const CX = 100;
const CY = 100;
const R = 88;
/** The point on the dial's arc (or inside it, at `r`) for a value from 0 (left) to DIAL.max (right). */
const at = (v: number, r = R): [number, number] => {
  const a = Math.PI * (1 - v / DIAL.max);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
};
/** A wedge of the dial from one value to another. */
const wedge = (from: number, to: number): string => {
  const [x1, y1] = at(Math.max(0, from));
  const [x2, y2] = at(Math.min(DIAL.max, to));
  return `M${CX},${CY} L${x1.toFixed(2)},${y1.toFixed(2)} A${R},${R} 0 0 1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
};

interface Needle {
  value: number;
  bg: string;
  fg: string;
  label: string;
}

/**
 * The dial: a half circle from the left end to the right, with the target's bands when `target` is given
 * and a needle for each of `needles`. With `onTurn`, dragging across it turns `value`, the player's own.
 */
function Gauge(props: { left: string; right: string; target?: number | null; needles?: readonly Needle[]; value?: number | null; onTurn?: (v: number) => void; big?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const fromPointer = (e: PointerEvent<SVGSVGElement>): void => {
    const box = svg.current?.getBoundingClientRect();
    if (!box || !props.onTurn) return;
    const x = ((e.clientX - box.left) / box.width) * 200 - CX;
    const y = CY - ((e.clientY - box.top) / box.height) * 110;
    const angle = Math.atan2(Math.max(0, y), x);
    props.onTurn(Math.round(DIAL.max * (1 - angle / Math.PI)));
  };
  const bands = [...DIAL.bands].reverse();
  return (
    <div className={`dl-gauge${props.big ? " big" : ""}`}>
      <svg
        ref={svg}
        viewBox="0 0 200 110"
        className={props.onTurn ? "turnable" : undefined}
        aria-hidden="true"
        onPointerDown={(e) => {
          if (!props.onTurn) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <path d={wedge(0, DIAL.max)} className="dl-face" />
        {props.target != null
          ? bands.map((b) => <path key={b.points} d={wedge(props.target! - b.within - 0.5, props.target! + b.within + 0.5)} className={`dl-band p${b.points}`} />)
          : null}
        {(props.needles ?? []).map((n, i) => {
          const [x, y] = at(n.value, R - 4);
          const [lx, ly] = at(n.value, R + 1);
          return (
            <g key={i}>
              <line x1={CX} y1={CY} x2={x} y2={y} className="dl-needle other" style={{ stroke: n.bg }} />
              <circle cx={lx} cy={ly} r={6} style={{ fill: n.bg }} />
              <text x={lx} y={ly + 2.2} className="dl-needle-label" style={{ fill: n.fg }}>
                {n.label}
              </text>
            </g>
          );
        })}
        {props.value != null
          ? (() => {
              const [x, y] = at(props.value, R - 2);
              return <line x1={CX} y1={CY} x2={x} y2={y} className="dl-needle mine" />;
            })()
          : null}
        <circle cx={CX} cy={CY} r={5} className="dl-hub" />
      </svg>
      <div className="dl-ends">
        <span>{props.left}</span>
        <span>{props.right}</span>
      </div>
      {props.onTurn ? (
        <input
          type="range"
          className="dl-range"
          min={0}
          max={DIAL.max}
          value={props.value ?? DIAL.max / 2}
          aria-label={S.dial.dialLabel(props.left, props.right)}
          onChange={(e) => props.onTurn!(Number(e.target.value))}
        />
      ) : null}
    </div>
  );
}

const needlesOf = (view: RoomView, guesses: readonly { player: PlayerId; dial: number }[]): Needle[] =>
  guesses.map((x) => ({ value: x.dial, ...swatchOf(view, x.player), label: initialOf(playerName(view, x.player)) }));

/* ------------------------------------------------------------------ the clue */

function readerLine(view: RoomView, r: Round): string {
  return r.reader === view.you ? S.dial.youRead : S.dial.reads(playerName(view, r.reader));
}

export function DialClueScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.dial?.round;
  const [text, setText] = useState("");
  if (!r) return <main className="page game" />;
  const reading = r.reader === view.you;
  const send = (e: FormEvent): void => {
    e.preventDefault();
    if (text.trim() !== "") room.dialClue(r.round, text.trim());
  };
  return (
    <main className="page game">
      <GameHeader label={S.dial.roundOf(r.round + 1, r.totalRounds)} title={readerLine(view, r)} deadline={view.deadline} totalMs={DIAL.clueSeconds * 1000} serverNow={room.serverNow} />
      <Gauge left={r.left} right={r.right} target={r.target} />
      {reading ? (
        <form className="task-card" onSubmit={send}>
          <p className="muted">{S.dial.clueHint(r.left, r.right)}</p>
          <input className="input" value={text} maxLength={DIAL.clueMax} placeholder={S.dial.cluePlaceholder} aria-label={S.dial.clueLabel} autoFocus onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn primary" disabled={text.trim() === ""}>
            {S.dial.sendClue}
          </button>
        </form>
      ) : (
        <p className="waiting">{S.dial.waitClue(playerName(view, r.reader))}</p>
      )}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ turning the dial */

export function DialGuessScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.dial?.round;
  const [value, setValue] = useState<number>(DIAL.max / 2);
  if (!r) return <main className="page game" />;
  const playing = view.you !== null && r.players.includes(view.you);
  const reading = r.reader === view.you;
  return (
    <main className="page game">
      <GameHeader label={S.dial.roundOf(r.round + 1, r.totalRounds)} title={readerLine(view, r)} deadline={view.deadline} totalMs={view.settings.dialSeconds * 1000} serverNow={room.serverNow} />
      <p className="dl-clue">{r.clue}</p>
      {reading ? (
        <>
          <Gauge left={r.left} right={r.right} target={r.target} />
          <p className="muted center-text">{S.dial.readerWait}</p>
        </>
      ) : !playing ? (
        <>
          <Gauge left={r.left} right={r.right} />
          <p className="muted center-text">{S.dial.watching}</p>
        </>
      ) : r.mine !== null ? (
        <>
          <Gauge left={r.left} right={r.right} value={r.mine} />
          <p className="map-status center-text">
            <Icon name="check" size={18} /> {S.dial.locked}
          </p>
        </>
      ) : (
        <>
          <Gauge left={r.left} right={r.right} value={value} onTurn={setValue} />
          <p className="muted small center-text">{S.dial.turnHint}</p>
          <button type="button" className="btn primary big" onClick={() => room.dialGuess(r.round, value)}>
            {S.dial.lockIn}
          </button>
        </>
      )}
      <Progress done={r.done.length} total={r.players.length} />
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ the answer */

function ScoreList({ view, scores, big }: { view: RoomView; scores: readonly ScoreLine[]; big?: boolean }) {
  const ranks: number[] = [];
  scores.forEach((s, i) => ranks.push(i > 0 && s.points === scores[i - 1]!.points ? ranks[i - 1]! : i + 1));
  return (
    <ol className="score-list">
      {scores.map((s, i) => (
        <li key={s.player} className={`score-row${ranks[i] === 1 && s.points > 0 ? " first" : ""}${s.player === view.you ? " me" : ""}`}>
          <span className="rank">{ranks[i]}</span>
          <Face view={view} id={s.player} size={big ? 48 : 36} />
          <span className="grow score-name">{playerName(view, s.player)}</span>
          <strong>{S.game.pts(s.points)}</strong>
        </li>
      ))}
    </ol>
  );
}

function GuessList({ view, res, big }: { view: RoomView; res: Reveal; big?: boolean }) {
  return (
    <ul className={`tl-guesses${big ? " big" : ""}`}>
      <li className={`tl-guess${res.readerPoints > 0 ? " scored" : ""}`}>
        <Face view={view} id={res.reader} size={big ? 44 : 32} />
        <span className="grow">
          <span className="score-name">{playerName(view, res.reader)}</span>
          <span className="muted small">{S.dial.readerScore}</span>
        </span>
        <strong>{S.game.points(res.readerPoints)}</strong>
      </li>
      {res.guesses.map((x) => (
        <li key={x.player} className={`tl-guess${x.points > 0 ? " scored" : ""}`}>
          <Face view={view} id={x.player} size={big ? 44 : 32} />
          <span className="grow">
            <span className="score-name">{playerName(view, x.player)}</span>
            <span className="muted small">{S.dial.off(x.off)}</span>
          </span>
          <strong>{S.game.points(x.points)}</strong>
        </li>
      ))}
    </ul>
  );
}

/** The clue and the dial with the target and every needle; then what each scored and the totals (beside the dial on the big screen). */
function RevealBody({ view, res, big }: { view: RoomView; res: Reveal; big?: boolean }) {
  return (
    <div className={`results imp-results${big ? " big" : ""}`}>
      <section>
        <p className="dl-clue">{res.clue ?? S.dial.noClue}</p>
        <Gauge left={res.left} right={res.right} target={res.target} needles={needlesOf(view, res.guesses)} big={big ?? false} />
        {big ? null : <GuessList view={view} res={res} />}
      </section>
      <section aria-labelledby="dl-scores-title">
        {big ? <GuessList view={view} res={res} big /> : null}
        <h2 id="dl-scores-title" className="lbl section-lbl">
          {S.dial.scoresTitle}
        </h2>
        <ScoreList view={view} scores={res.scores} big={big ?? false} />
        <p className="muted small scoring-note">{S.dial.scoringNote}</p>
      </section>
    </div>
  );
}

const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.dial.waitNextScreen : S.dial.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function DialRevealScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.dial?.reveal;
  if (!res) return <main className="page game" />;
  return (
    <main className="page game">
      <GameHeader label={S.dial.roundOf(res.round + 1, res.totalRounds)} title={S.dial.revealTitle} serverNow={room.serverNow} />
      <RevealBody view={view} res={res} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.dialNext}>
            {res.last ? S.dial.toResults : S.dial.next}
          </button>
        ) : (
          <p className="waiting">{waitNextLine(view)}</p>
        )}
      </footer>
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ the end */

function finalHeadline(view: RoomView, scores: readonly ScoreLine[]): string {
  const top = scores[0]?.points ?? 0;
  if (top <= 0) return S.game.resultsTitle;
  return S.dial.winner(scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function DialResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const scores = view.dial?.results?.scores ?? [];
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={finalHeadline(view, scores)} serverNow={room.serverNow} />
      <ScoreList view={view} scores={scores} />
      <p className="muted small scoring-note">{S.dial.scoringNote}</p>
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

export function BigDialRound({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const r = view.dial?.round;
  if (!r) return <main className="big-game" />;
  const clueing = view.phase === "dialClue";
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.dial.roundOf(r.round + 1, r.totalRounds)}</span>
        <Countdown deadline={view.deadline} totalMs={clueing ? DIAL.clueSeconds * 1000 : view.settings.dialSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      {clueing ? <p className="big-status center-text">{S.dial.bigClue(playerName(view, r.reader))}</p> : <p className="dl-clue big">{r.clue}</p>}
      <Gauge left={r.left} right={r.right} big />
      {clueing ? null : <Progress done={r.done.length} total={r.players.length} big />}
    </main>
  );
}

export function BigDialReveal({ view, onNext }: { view: RoomView; onNext: (() => void) | null }) {
  const res = view.dial?.reveal;
  if (!res) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.dial.roundOf(res.round + 1, res.totalRounds)}</span>
        {onNext ? (
          <button type="button" className="btn primary big-next" onClick={onNext}>
            {res.last ? S.dial.toResults : S.dial.next}
          </button>
        ) : (
          <span className="big-status muted">{waitNextLine(view)}</span>
        )}
      </header>
      <RevealBody view={view} res={res} big />
    </main>
  );
}

export function BigDialResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const scores = view.dial?.results?.scores ?? [];
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{finalHeadline(view, scores)}</h1>
        <RuleBookButton game="dial" className="btn ghost big-rules" />
        {onPlayAgain ? (
          <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <span className="big-status muted">{playAgainLine(view)}</span>
        )}
      </header>
      <div className="results big">
        <ScoreList view={view} scores={scores} big />
        <p className="muted scoring-note">{S.dial.scoringNote}</p>
      </div>
    </main>
  );
}
