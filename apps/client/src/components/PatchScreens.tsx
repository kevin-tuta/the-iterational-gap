import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { PATCH, type Drawing, type PlayerId, type ScoreLine } from "@dtg/protocol";
import { mountDrawSurface, type DrawSurface } from "../draw/draw-surface.js";
import { toPerf, useDeadline, useTicker } from "../game-hooks.js";
import { hostOf, isHost, playerName, screenHosts, type PatchView, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { DrawingCanvas } from "./DrawingCanvas.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";
import { Splash } from "./Screens.js";

/**
 * Patchwork's screens: write a prompt, draw a square a turn (with the edges of the squares next to it),
 * then watch each sheet come together, rate it, and see who drew what.
 */

type Turn = NonNullable<PatchView["turn"]>;
type Job = NonNullable<Turn["job"]>;
type Sheet = NonNullable<PatchView["sheet"]>;
type Score = NonNullable<PatchView["score"]>;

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
      <RuleBookButton game="patch" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

/* ------------------------------------------------------------------ prompts */

export function PatchPromptScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.patch?.prompts;
  // Editing again after sending: the form comes back with what was sent.
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  if (!r) return <main className="page game" />;
  const playing = view.you !== null && r.players.includes(view.you);
  const sent = r.mine !== null && !editing;

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (text.trim() === "") return;
    room.patchPrompt(text.trim());
    setEditing(false);
  };

  return (
    <main className="page game">
      <GameHeader label={S.patch.gameOf(r.game + 1, r.totalGames)} title={S.patch.writeTitle} deadline={view.deadline} totalMs={PATCH.promptSeconds * 1000} serverNow={room.serverNow} />
      {!playing ? (
        <p className="muted">{S.patch.watching}</p>
      ) : sent ? (
        <div className="task-card">
          <span className="lbl">{S.patch.sent}</span>
          <p className="bl-mine">{r.mine}</p>
          <p className="muted small">{S.patch.sentHint}</p>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setText(r.mine ?? "");
              setEditing(true);
            }}
          >
            {S.patch.change}
          </button>
        </div>
      ) : (
        <form className="task-card" onSubmit={submit}>
          <p className="muted">{S.patch.writeHint}</p>
          <input className="input" value={text} maxLength={PATCH.promptMax} placeholder={S.patch.writePlaceholder} aria-label={S.patch.writeTitle} autoComplete="off" autoFocus enterKeyHint="send" onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn primary" disabled={text.trim() === ""}>
            {S.patch.send}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              room.patchPrompt("");
              setEditing(false);
            }}
          >
            {S.patch.dealOne}
          </button>
        </form>
      )}
      <Progress done={r.done.length} total={r.players.length} />
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ drawing */

/** The drawing screen for one square. Mounted once per turn (the parent keys it), so the square and its edges are fixed. */
function SquareSurface({ room, turn, job, edges, totalMs, onSent }: { room: UseRoom; turn: Turn; job: Job; edges: PatchView["edges"]; totalMs: number; onSent: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const surface = useRef<DrawSurface | null>(null);
  const handed = useRef(false);
  const actions = useRef(room);
  actions.current = room;
  const sent = useRef(onSent);
  sent.current = onSent;
  const deadline = turn.deadline;

  const handIn = (): void => {
    const s = surface.current;
    if (!s || handed.current) return;
    handed.current = true;
    s.setBusy(true);
    if (actions.current.patchDrawing(turn.turn, s.getDrawing())) sent.current();
  };
  const handInRef = useRef(handIn);
  handInRef.current = handIn;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const s = mountDrawSurface(el, {
      label: S.patch.drawLabel(turn.turn + 1, turn.totalTurns, job.filled.length === 0),
      prompt: job.prompt,
      onDone: () => handInRef.current(),
      animate: false,
      patch: { cols: turn.cols, rows: turn.rows, square: job.square, filled: job.filled, edges },
    });
    surface.current = s;
    return () => {
      surface.current = null;
      s.destroy();
    };
    // Mounted once per turn, so the label, prompt and edges are fixed.
  }, []);

  useEffect(() => {
    const tick = (): void => surface.current?.setTime(deadline === null ? totalMs : deadline - actions.current.serverNow(), totalMs);
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [deadline, totalMs]);

  useDeadline(deadline, room.serverNow, () => handInRef.current());

  return <div ref={host} className="draw-host" />;
}

export function PatchDrawScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const p = view.patch;
  const t = p?.turn;
  // The turn this device handed in, so the wait shows at once (the room confirms it a moment later).
  const [sentKey, setSentKey] = useState<string | null>(null);
  if (!p || !t) return <Splash text={S.patch.loadingEdges} />;
  const key = `${t.game}.${t.turn}`;
  const totalMs = view.settings.patchDrawSeconds * 1000;
  const job = t.job;
  if (job && !job.done && sentKey !== key && view.status !== "closed") {
    if (!job.edges.every((side) => p.edges[side])) return <Splash text={S.patch.loadingEdges} />;
    return <SquareSurface key={key} room={room} turn={t} job={job} edges={p.edges} totalMs={totalMs} onSent={() => setSentKey(key)} />;
  }
  const waiting = view.you !== null && view.players.find((x) => x.id === view.you)?.status === "waiting";
  return (
    <main className="page game">
      <GameHeader label={`${S.patch.gameOf(t.game + 1, t.totalGames)} · ${S.patch.turnOf(t.turn + 1, t.totalTurns)}`} deadline={t.deadline} totalMs={totalMs} serverNow={room.serverNow} />
      <div className="wait-body">
        <div className={`wait-badge${job ? " done" : ""}`} aria-hidden="true">
          <Icon name={job ? "check" : "pause"} size={40} />
        </div>
        <h1 className="message-title">{job ? S.patch.sentSquare : waiting ? S.patch.watching : S.patch.noSquare}</h1>
        <p className="muted">{S.patch.waitingOthers}</p>
        {view.progress ? <Progress done={view.progress.done} total={view.progress.total} /> : null}
      </div>
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ a sheet */

/**
 * A whole sheet: every square in its place, each playing its time-lapse at its moment (the same on every
 * device) and then staying as drawn. With `artists`, each square says who drew it.
 */
function SheetGrid({ view, sheet, squares, serverNow, artists, big }: { view: RoomView; sheet: Sheet; squares: Record<number, Drawing>; serverNow: () => number; artists: readonly (PlayerId | null)[] | null; big?: boolean }) {
  // Pinned per sheet, so re-renders don't restart the time-lapses.
  const base = useMemo(() => toPerf(sheet.startAt, serverNow), [sheet.startAt, serverNow]);
  const count = sheet.cols * sheet.rows;
  const lastAt = sheet.startAt + (sheet.order.length - 1) * sheet.stepMs + PATCH.lapseMs;
  const playing = serverNow() < lastAt;
  useTicker(playing ? 200 : 60_000);
  const step = Math.floor((serverNow() - sheet.startAt) / sheet.stepMs);
  const nowSquare = playing && step >= 0 ? (sheet.order[step] ?? null) : null;
  const style = { "--pc": sheet.cols, "--pr": sheet.rows } as CSSProperties;
  return (
    <div className={`pw-sheet${big ? " big" : ""}`} style={style}>
      {Array.from({ length: count }, (_, i) => {
        const drawing = squares[i];
        const order = sheet.order.indexOf(i);
        const by = artists?.[i];
        return (
          <div key={i} className={`pw-cell${nowSquare === i ? " now" : ""}`}>
            {drawing ? <DrawingCanvas drawing={drawing} playFrom={base + Math.max(0, order) * sheet.stepMs} maxDurationMs={PATCH.lapseMs} className="pw-drawing" label={S.patch.squareLabel(i + 1)} /> : null}
            {artists ? <span className="pw-artist">{by ? playerName(view, by) : S.patch.leftBlank}</span> : null}
          </div>
        );
      })}
    </div>
  );
}

/** Five stars filled up to `value` (fractions too). */
function Stars({ value }: { value: number }) {
  return (
    <span className="pw-stars" style={{ "--pct": `${(value / PATCH.maxStars) * 100}%` } as CSSProperties} aria-hidden="true">
      {"★".repeat(PATCH.maxStars)}
    </span>
  );
}

const averageText = (avg: number): string => S.patch.average(String(Math.round(avg * 10) / 10));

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

/** The sheet's rating, who wrote its prompt, what it earned, and the scores so far. */
function ScoreBody({ view, score, big }: { view: RoomView; score: Score; big?: boolean }) {
  const rated = score.stars.reduce((a, b) => a + b, 0);
  const earned = [...score.points].sort((a, b) => b.points - a.points);
  return (
    <div className={`pw-score${big ? " big" : ""}`}>
      <p className="pw-average" role="img" aria-label={rated > 0 ? averageText(score.average) : S.patch.noRatings}>
        <Stars value={score.average} />
        <span className="pw-average-text">{rated > 0 ? averageText(score.average) : S.patch.noRatings}</span>
      </p>
      <p className="pw-author">
        <Face view={view} id={score.author} size={big ? 36 : 24} /> {S.patch.promptBy(playerName(view, score.author))}
      </p>
      {earned.some((p) => p.points > 0) ? (
        <p className="imp-earned">
          <span className="lbl">{S.patch.earned}</span>
          {earned.map((p) => (
            <span key={p.player} className="imp-earned-item">
              {S.game.points(p.points)} {playerName(view, p.player)}
            </span>
          ))}
        </p>
      ) : null}
      <section aria-labelledby="pw-scores-title">
        <h2 id="pw-scores-title" className="lbl section-lbl">
          {S.patch.scoresTitle}
        </h2>
        <ScoreList view={view} scores={score.scores} big={big ?? false} />
      </section>
    </div>
  );
}

const nextLabel = (score: Score): string => (score.next === "sheet" ? S.patch.nextSheet : score.next === "game" ? S.patch.nextGame : S.patch.toResults);
const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.patch.waitNextScreen : S.patch.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));

/** The 0 to 5 rating: "0" and five stars; tapping sends it, and it can be changed. */
function Rating({ mine, onRate }: { mine: number | null; onRate: (stars: number) => void }) {
  return (
    <div className="pw-rate" role="radiogroup" aria-label={S.patch.rateTitle}>
      {Array.from({ length: PATCH.maxStars + 1 }, (_, n) => (
        <button key={n} type="button" role="radio" aria-checked={mine === n} aria-label={S.patch.rate(n)} className={`pw-rate-btn${n === 0 ? " zero" : ""}${mine !== null && n > 0 && n <= mine ? " on" : ""}${mine === 0 && n === 0 ? " on" : ""}`} onClick={() => onRate(n)}>
          {n === 0 ? "0" : "★"}
        </button>
      ))}
    </div>
  );
}

/** A sheet on a phone: it plays in step with the big screen, then the rating, then who drew what and the scores. */
export function PatchSheetScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const p = view.patch;
  const sheet = p?.sheet;
  if (!p || !sheet) return <Splash text={S.game.counting} />;
  const voting = view.phase === "patchVote" ? p.voting : null;
  const score = view.phase === "patchScore" ? p.score : null;
  const voter = voting !== null && view.you !== null && voting.voters.includes(view.you);
  const playing = view.you !== null && view.players.find((x) => x.id === view.you)?.status === "playing";

  return (
    <main className="page game">
      <GameHeader
        label={`${S.patch.gameOf(sheet.game + 1, sheet.totalGames)} · ${S.patch.sheetOf(sheet.index + 1, sheet.total)}`}
        title={S.patch.promptWas(sheet.prompt)}
        {...(voting ? { deadline: voting.deadline, totalMs: PATCH.voteSeconds * 1000 } : {})}
        serverNow={room.serverNow}
      />
      <SheetGrid view={view} sheet={sheet} squares={p.squares} serverNow={room.serverNow} artists={score?.artists ?? null} />
      {score ? (
        <ScoreBody view={view} score={score} />
      ) : voting ? (
        <div className="task-card">
          {voter ? (
            <>
              <span className="game-title">{S.patch.rateTitle}</span>
              <Rating mine={voting.mine} onRate={(stars) => room.patchVote(voting.index, stars)} />
              <p className="muted small">{voting.mine === null ? S.patch.rateHint : S.patch.yourRating(voting.mine)}</p>
            </>
          ) : (
            <p className="muted">{playing ? S.patch.yourPrompt : S.patch.notRating}</p>
          )}
          <Progress done={voting.voted.length} total={voting.voters.length} />
        </div>
      ) : (
        <p className="muted center-text">{S.patch.watchHint}</p>
      )}
      {score ? (
        <footer className="story-foot">
          {isHost(view) ? (
            <button type="button" className="btn primary big" onClick={room.patchNext}>
              {nextLabel(score)}
            </button>
          ) : (
            <p className="waiting">{waitNextLine(view)}</p>
          )}
        </footer>
      ) : null}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ the end */

function finalHeadline(view: RoomView, scores: readonly ScoreLine[]): string {
  const top = scores[0]?.points ?? 0;
  if (top <= 0) return S.game.resultsTitle;
  return S.patch.winner(scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function PatchResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const scores = view.patch?.results?.scores ?? [];
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={finalHeadline(view, scores)} serverNow={room.serverNow} />
      <ScoreList view={view} scores={scores} />
      <p className="muted small scoring-note">{S.patch.scoringNote}</p>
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

export function BigPatchPrompts({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const r = view.patch?.prompts;
  if (!r) return <main className="big-game" />;
  return (
    <main className="big-game center">
      <header className="big-head">
        <span className="big-label">{S.patch.gameOf(r.game + 1, r.totalGames)}</span>
        <Countdown deadline={view.deadline} totalMs={PATCH.promptSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      <h1 className="big-title">{S.inGame.phase.patchPrompts}</h1>
      <p className="big-status muted">{S.patch.bigWriteHint}</p>
      <Progress done={r.done.length} total={r.players.length} big />
    </main>
  );
}

export function BigPatchDraw({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const t = view.patch?.turn;
  if (!t) return <main className="big-game" />;
  return (
    <main className="big-game center">
      <div className="big-round">
        <span className="big-label">{S.patch.gameOf(t.game + 1, t.totalGames)}</span>
        <h1 className="big-title">{S.patch.turnOf(t.turn + 1, t.totalTurns)}</h1>
        <Countdown deadline={t.deadline} totalMs={view.settings.patchDrawSeconds * 1000} serverNow={serverNow} size={160} />
        <p className="big-status muted">{S.patch.bigDrawHint}</p>
        {view.progress ? <Progress done={view.progress.done} total={view.progress.total} big /> : null}
      </div>
    </main>
  );
}

/** The big screen for a sheet: it plays square by square, then the rating comes in, then who drew what and the scores. */
export function BigPatchSheet({ view, serverNow, onNext }: { view: RoomView; serverNow: () => number; onNext: (() => void) | null }) {
  const p = view.patch;
  const sheet = p?.sheet;
  if (!p || !sheet) return <main className="big-game" />;
  const voting = view.phase === "patchVote" ? p.voting : null;
  const score = view.phase === "patchScore" ? p.score : null;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{`${S.patch.gameOf(sheet.game + 1, sheet.totalGames)} · ${S.patch.sheetOf(sheet.index + 1, sheet.total)}`}</span>
        {voting ? <Countdown deadline={voting.deadline} totalMs={PATCH.voteSeconds * 1000} serverNow={serverNow} size={96} /> : null}
        {score ? (
          onNext ? (
            <button type="button" className="btn primary big-next" onClick={onNext}>
              {nextLabel(score)}
            </button>
          ) : (
            <span className="big-status muted">{waitNextLine(view)}</span>
          )
        ) : null}
      </header>
      <h1 className="big-title pr-big-title">{S.patch.promptWas(sheet.prompt)}</h1>
      <div className="pw-big">
        <SheetGrid view={view} sheet={sheet} squares={p.squares} serverNow={serverNow} artists={score?.artists ?? null} big />
        <aside className="pw-side">
          {score ? (
            <ScoreBody view={view} score={score} big />
          ) : voting ? (
            <>
              <h2 className="pw-side-title">{S.patch.rateTitle}</h2>
              <p className="big-status muted">{S.patch.bigRateHint}</p>
              <Progress done={voting.voted.length} total={voting.voters.length} big />
            </>
          ) : (
            <p className="big-status muted">{S.patch.watchHint}</p>
          )}
        </aside>
      </div>
    </main>
  );
}

export function BigPatchResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const scores = view.patch?.results?.scores ?? [];
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{finalHeadline(view, scores)}</h1>
        <RuleBookButton game="patch" className="btn ghost big-rules" />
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
        <p className="muted scoring-note">{S.patch.scoringNote}</p>
      </div>
    </main>
  );
}
