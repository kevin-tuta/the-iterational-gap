import { useState, type FormEvent } from "react";
import { SHADE, shadeColor, shadeDistance, shadeName, type PlayerId, type ScoreLine, type ShadeSquare } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type RoomView, type ShadeView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar, initialOf, swatchOf } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Shade Hunt's screens: the cue giver sees their square and gives a clue; everyone else picks a square of
 * the colour grid; with a second clue, again; then the target is shown with every pick around it.
 */

type Round = NonNullable<ShadeView["round"]>;
type Reveal = NonNullable<ShadeView["reveal"]>;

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
      <RuleBookButton game="shade" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

const same = (a: ShadeSquare | null | undefined, b: ShadeSquare): boolean => !!a && a.col === b.col && a.row === b.row;

interface Mark {
  square: ShadeSquare;
  bg: string;
  fg: string;
  label: string;
  /** A pick on the second clue: drawn as a ring rather than a dot. */
  second?: boolean;
}

/**
 * The colour grid. On a phone it stands on its side (rows of hues down the screen) so the squares are big
 * enough to tap. With `onPick` a square can be picked (`picked`); `target` frames the target's squares;
 * `marks` are picks to show.
 */
function Grid(props: { tall?: boolean; target?: ShadeSquare | null; marks?: readonly Mark[]; picked?: ShadeSquare | null; mine?: readonly ShadeSquare[]; onPick?: (sq: ShadeSquare) => void; big?: boolean }) {
  const cells: ShadeSquare[] = [];
  if (props.tall) for (let col = 0; col < SHADE.cols; col++) for (let row = 0; row < SHADE.rows; row++) cells.push({ col, row });
  else for (let row = 0; row < SHADE.rows; row++) for (let col = 0; col < SHADE.cols; col++) cells.push({ col, row });
  const across = props.tall ? SHADE.rows : SHADE.cols;
  return (
    <div className={`sh-grid${props.tall ? " tall" : ""}${props.big ? " big" : ""}`} style={{ gridTemplateColumns: `repeat(${across}, 1fr)` }} role={props.onPick ? "radiogroup" : "img"} aria-label={S.shade.gridLabel}>
      {cells.map((sq) => {
        const d = props.target ? shadeDistance(sq, props.target) : null;
        const here = (props.marks ?? []).filter((m) => same(m.square, sq));
        const frame = d === null ? "" : d === 0 ? " d0" : d === 1 ? " d1" : d === 2 ? " d2" : "";
        const style = { background: shadeColor(sq.col, sq.row) };
        const inner = (
          <>
            {here.length > 0 ? (
              <span className={`sh-mark${here[0]!.second ? " second" : ""}`} style={{ background: here[0]!.second ? "transparent" : here[0]!.bg, color: here[0]!.second ? here[0]!.bg : here[0]!.fg, borderColor: here[0]!.bg }}>
                {here.length > 1 ? here.length : here[0]!.label}
              </span>
            ) : (props.mine ?? []).some((m) => same(m, sq)) ? (
              <span className="sh-mark mine">✓</span>
            ) : null}
          </>
        );
        const key = `${sq.col}-${sq.row}`;
        if (!props.onPick)
          return (
            <span key={key} className={`sh-cell${frame}`} style={style}>
              {inner}
            </span>
          );
        const on = same(props.picked, sq);
        return (
          <button key={key} type="button" role="radio" aria-checked={on} aria-label={shadeName(sq)} className={`sh-cell${frame}${on ? " picked" : ""}`} style={style} onClick={() => props.onPick!(sq)}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}

/** The cue giver's square, as a big swatch with its name. */
function Swatch({ square }: { square: ShadeSquare }) {
  return (
    <div className="sh-swatch" style={{ background: shadeColor(square.col, square.row) }}>
      <span>{shadeName(square)}</span>
    </div>
  );
}

function Clues({ clues, big }: { clues: readonly string[]; big?: boolean }) {
  if (clues.length === 0) return null;
  return (
    <p className={`sh-clues${big ? " big" : ""}`}>
      {clues.map((c, i) => (
        <span key={i} className={i === clues.length - 1 ? "latest" : "earlier"}>
          {c}
        </span>
      ))}
    </p>
  );
}

const cueLine = (view: RoomView, r: { cue: PlayerId }): string => (r.cue === view.you ? S.shade.youCue : S.shade.cues(playerName(view, r.cue)));

/* ------------------------------------------------------------------ the clue */

export function ShadeClueScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.shade?.round;
  const [text, setText] = useState("");
  if (!r) return <main className="page game" />;
  const giving = r.cue === view.you;
  const words = SHADE.words[r.stage - 1]!;
  const send = (e: FormEvent): void => {
    e.preventDefault();
    if (text.trim() !== "") room.shadeClue(r.round, text.trim());
  };
  return (
    <main className="page game">
      <GameHeader label={S.shade.roundOf(r.round + 1, r.totalRounds)} title={cueLine(view, r)} deadline={view.deadline} totalMs={SHADE.clueSeconds * 1000} serverNow={room.serverNow} />
      <Clues clues={r.clues} />
      {giving && r.target ? (
        <>
          <Swatch square={r.target} />
          <form className="task-card" onSubmit={send}>
            <p className="muted">{r.stage === 1 ? S.shade.clueHint : S.shade.secondHint}</p>
            <input className="input" value={text} maxLength={SHADE.clueMax} placeholder={r.stage === 1 ? S.shade.cluePlaceholder : S.shade.secondPlaceholder} aria-label={S.shade.clueLabel(words)} autoFocus onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn primary" disabled={text.trim() === ""}>
              {S.shade.sendClue}
            </button>
          </form>
          <Grid tall target={r.target} marks={earlierMarks(view, r)} />
        </>
      ) : (
        <>
          <p className="waiting">{S.shade.waitClue(playerName(view, r.cue), r.stage)}</p>
          <Grid tall mine={r.mine} />
        </>
      )}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ picking */

export function ShadePickScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.shade?.round;
  const [square, setSquare] = useState<ShadeSquare | null>(null);
  if (!r) return <main className="page game" />;
  const playing = view.you !== null && r.players.includes(view.you);
  const done = r.mine.length >= r.stage;
  return (
    <main className="page game">
      <GameHeader label={S.shade.roundOf(r.round + 1, r.totalRounds)} title={cueLine(view, r)} deadline={view.deadline} totalMs={view.settings.shadeSeconds * 1000} serverNow={room.serverNow} />
      <Clues clues={r.clues} />
      {r.cue === view.you && r.target ? (
        <>
          <p className="muted center-text">{S.shade.cueWait}</p>
          <Grid tall target={r.target} marks={earlierMarks(view, r)} />
        </>
      ) : !playing ? (
        <>
          <p className="muted center-text">{S.shade.watching}</p>
          <Grid tall />
        </>
      ) : done ? (
        <>
          <p className="map-status center-text">
            <Icon name="check" size={18} /> {S.shade.picked}
          </p>
          <Grid tall mine={r.mine} />
        </>
      ) : (
        <>
          <p className="muted small center-text">{r.mine.length > 0 ? S.shade.pickAgainHint : S.shade.pickHint}</p>
          <Grid tall mine={r.mine} picked={square} onPick={setSquare} />
          <div className="tl-place-bar">
            <button type="button" className="btn primary big sh-pick-btn" disabled={!square} onClick={() => square && room.shadePick(r.round, r.stage, square)}>
              {square ? <span className="sh-chip" style={{ background: shadeColor(square.col, square.row) }} /> : null}
              {square ? S.shade.pickThis(shadeName(square)) : S.shade.pickNone}
            </button>
          </div>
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

/** The first clue's picks, shown while the second clue is given and picked. */
const earlierMarks = (view: RoomView, r: Round): Mark[] => r.earlier.map((p) => ({ square: p.square, ...swatchOf(view, p.player), label: initialOf(playerName(view, p.player)) }));

const marksOf = (view: RoomView, res: Reveal): Mark[] => res.picks.map((p) => ({ square: p.square, ...swatchOf(view, p.player), label: initialOf(playerName(view, p.player)), second: p.stage === 2 }));

/** Each player's points this round, the cue giver first, with their picks. */
function PickList({ view, res, big }: { view: RoomView; res: Reveal; big?: boolean }) {
  const players = [...new Set(res.picks.map((p) => p.player))];
  const total = (p: PlayerId): number => res.picks.filter((x) => x.player === p).reduce((a, x) => a + x.points, 0);
  players.sort((a, b) => total(b) - total(a));
  return (
    <ul className={`tl-guesses${big ? " big" : ""}`}>
      <li className={`tl-guess${res.cuePoints > 0 ? " scored" : ""}`}>
        <Face view={view} id={res.cue} size={big ? 44 : 32} />
        <span className="grow">
          <span className="score-name">{playerName(view, res.cue)}</span>
          <span className="muted small">{S.shade.cueScore}</span>
        </span>
        <strong>{S.game.points(res.cuePoints)}</strong>
      </li>
      {players.map((p) => (
        <li key={p} className={`tl-guess${total(p) > 0 ? " scored" : ""}`}>
          <Face view={view} id={p} size={big ? 44 : 32} />
          <span className="grow">
            <span className="score-name">{playerName(view, p)}</span>
            <span className="muted small">
              {res.picks
                .filter((x) => x.player === p)
                .map((x) => `${shadeName(x.square)} · ${S.shade.away(x.distance)}`)
                .join("  ·  ")}
            </span>
          </span>
          <strong>{S.game.points(total(p))}</strong>
        </li>
      ))}
    </ul>
  );
}

function RevealBody({ view, res, big }: { view: RoomView; res: Reveal; big?: boolean }) {
  return (
    <div className={`results imp-results${big ? " big" : ""}`}>
      <section>
        {res.clues.length > 0 ? <Clues clues={res.clues} big={big ?? false} /> : <p className="muted center-text">{S.shade.noClue}</p>}
        <Grid tall={!big} big={big ?? false} target={res.target} marks={marksOf(view, res)} />
        {big ? null : <PickList view={view} res={res} />}
      </section>
      <section aria-labelledby="sh-scores-title">
        {big ? <PickList view={view} res={res} big /> : null}
        <h2 id="sh-scores-title" className="lbl section-lbl">
          {S.shade.scoresTitle}
        </h2>
        <ScoreList view={view} scores={res.scores} big={big ?? false} />
        <p className="muted small scoring-note">{S.shade.scoringNote}</p>
      </section>
    </div>
  );
}

const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.shade.waitNextScreen : S.shade.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function ShadeRevealScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.shade?.reveal;
  if (!res) return <main className="page game" />;
  return (
    <main className="page game">
      <GameHeader label={S.shade.roundOf(res.round + 1, res.totalRounds)} title={S.shade.revealTitle(shadeName(res.target))} serverNow={room.serverNow} />
      <Swatch square={res.target} />
      <RevealBody view={view} res={res} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.shadeNext}>
            {res.last ? S.shade.toResults : S.shade.next}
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
  return S.shade.winner(scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function ShadeResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const scores = view.shade?.results?.scores ?? [];
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={finalHeadline(view, scores)} serverNow={room.serverNow} />
      <ScoreList view={view} scores={scores} />
      <p className="muted small scoring-note">{S.shade.scoringNote}</p>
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

export function BigShadeRound({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const r: Round | null | undefined = view.shade?.round;
  if (!r) return <main className="big-game" />;
  const clueing = view.phase === "shadeClue";
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.shade.roundOf(r.round + 1, r.totalRounds)}</span>
        <Countdown deadline={view.deadline} totalMs={clueing ? SHADE.clueSeconds * 1000 : view.settings.shadeSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      <Clues clues={r.clues} big />
      {clueing ? <p className="big-status center-text">{S.shade.bigClue(playerName(view, r.cue), r.stage)}</p> : null}
      {r.earlier.length > 0 ? <p className="big-status muted center-text">{S.shade.earlierPicks}</p> : null}
      <Grid big marks={earlierMarks(view, r)} />
      {clueing ? null : <Progress done={r.done.length} total={r.players.length} big />}
    </main>
  );
}

export function BigShadeReveal({ view, onNext }: { view: RoomView; onNext: (() => void) | null }) {
  const res = view.shade?.reveal;
  if (!res) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.shade.roundOf(res.round + 1, res.totalRounds)}</span>
        {onNext ? (
          <button type="button" className="btn primary big-next" onClick={onNext}>
            {res.last ? S.shade.toResults : S.shade.next}
          </button>
        ) : (
          <span className="big-status muted">{waitNextLine(view)}</span>
        )}
      </header>
      <RevealBody view={view} res={res} big />
    </main>
  );
}

export function BigShadeResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const scores = view.shade?.results?.scores ?? [];
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{finalHeadline(view, scores)}</h1>
        <RuleBookButton game="shade" className="btn ghost big-rules" />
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
        <p className="muted scoring-note">{S.shade.scoringNote}</p>
      </div>
    </main>
  );
}
