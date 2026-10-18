import { useState, type FormEvent } from "react";
import { TIMELINE, yearLabel, type PlayerId, type ScoreLine, type TimelineCard } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type RoomView, type TimelineView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Then & Now's screens: a moment in history without its date, to place on the timeline or put a year to;
 * with bets on, the years everyone guessed to back one of; then the answer, the card in place on the
 * timeline, and what everyone scored.
 */

type Reveal = NonNullable<TimelineView["reveal"]>;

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
      <RuleBookButton game="timeline" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

const names = (view: RoomView, ids: readonly PlayerId[]): string[] => ids.map((id) => playerName(view, id));
const guessMs = (view: RoomView): number => view.settings.timelineSeconds * 1000;

/** The card being asked about, without its date. */
function Moment({ title, big }: { title: string; big?: boolean }) {
  return <p className={`tl-moment${big ? " big" : ""}`}>{title}</p>;
}

/** One card on the timeline: its date, then what happened. */
function Card({ card, fresh }: { card: TimelineCard; fresh?: boolean }) {
  return (
    <div className={`tl-card${fresh ? " fresh" : ""}`}>
      <span className="tl-date">{card.date}</span>
      <span className="tl-title">{card.title}</span>
    </div>
  );
}

/** Cards either side of the one just put in that the answer shows (the whole timeline shows while guessing). */
const AROUND = 2;

/**
 * The timeline, oldest first. With `onSlot` there is a spot to tap between every two cards and at each end
 * (`slot` is the one picked); `fresh` marks the card just put in, and with `around` only the cards near it show.
 */
function Line(props: { line: readonly TimelineCard[]; big?: boolean; fresh?: number; around?: boolean; slot?: number | null; onSlot?: (slot: number) => void; label?: string }) {
  const { line } = props;
  const from = props.around && props.fresh !== undefined ? Math.max(0, props.fresh - AROUND) : 0;
  const to = props.around && props.fresh !== undefined ? Math.min(line.length, props.fresh + AROUND + 1) : line.length;
  const spot = (k: number) => {
    if (!props.onSlot) return null;
    const picked = props.slot === k;
    const label = S.timeline.spotLabel(line[k - 1]?.title ?? null, line[k]?.title ?? null);
    return (
      <li key={`s${k}`}>
        <button type="button" className={`tl-spot${picked ? " picked" : ""}`} aria-pressed={picked} aria-label={label} onClick={() => props.onSlot!(k)}>
          {picked ? S.timeline.placeHere : <Icon name="plus" size={16} />}
        </button>
      </li>
    );
  };
  return (
    <ol className={`tl-line${props.big ? " big" : ""}${props.onSlot ? " picking" : ""}`} aria-label={props.label ?? S.timeline.timelineTitle}>
      {from > 0 ? <li className="tl-more muted small">{S.timeline.earlier(from)}</li> : null}
      {spot(0)}
      {line.slice(from, to).map((c, n) => {
        const i = from + n;
        return [
          <li key={`c${i}`}>
            <Card card={c} fresh={props.fresh === i} />
          </li>,
          spot(i + 1),
        ];
      })}
      {to < line.length ? <li className="tl-more muted small">{S.timeline.later(line.length - to)}</li> : null}
    </ol>
  );
}

/* ------------------------------------------------------------------ guessing */

export function TimelineGuessScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.timeline?.round;
  const [slot, setSlot] = useState<number | null>(null);
  const [digits, setDigits] = useState("");
  const [bc, setBc] = useState(false);
  if (!r) return <main className="page game" />;
  const playing = view.you !== null && r.players.includes(view.you);
  const typed = Number(digits);
  const year = digits === "" || typed === 0 ? null : bc ? -typed : typed;
  const yearOk = year !== null && year >= TIMELINE.minYear && year <= TIMELINE.maxYear;

  const sendYear = (e: FormEvent): void => {
    e.preventDefault();
    if (yearOk) room.timelineYear(r.round, year);
  };

  return (
    <main className="page game">
      <GameHeader label={S.timeline.roundOf(r.round + 1, r.totalRounds)} title={S.timeline.whenTitle} deadline={view.deadline} totalMs={guessMs(view)} serverNow={room.serverNow} />
      <Moment title={r.title} />
      {!playing ? (
        <p className="muted">{S.timeline.watching}</p>
      ) : r.mine ? (
        <div className="task-card">
          <span className="lbl">{S.timeline.placed}</span>
          {r.mine.year !== null ? <p className="tl-mine">{S.timeline.yourYear(yearLabel(r.mine.year))}</p> : null}
          <p className="muted small">{S.timeline.sentHint}</p>
        </div>
      ) : r.guess === "year" ? (
        <form className="task-card" onSubmit={sendYear}>
          <p className="muted">{S.timeline.yearHint}</p>
          <div className="tl-year-row">
            <input
              className="input tl-year"
              inputMode="numeric"
              autoComplete="off"
              aria-label={S.timeline.yearLabel}
              placeholder={S.timeline.yearLabel}
              value={digits}
              maxLength={4}
              onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
            <div className="segmented tl-era" role="radiogroup" aria-label={`${S.timeline.ad} / ${S.timeline.bc}`}>
              <button type="button" role="radio" aria-checked={!bc} className="seg-opt" onClick={() => setBc(false)}>
                {S.timeline.ad}
              </button>
              <button type="button" role="radio" aria-checked={bc} className="seg-opt" onClick={() => setBc(true)}>
                {S.timeline.bc}
              </button>
            </div>
          </div>
          <button type="submit" className="btn primary" disabled={!yearOk}>
            {S.timeline.sendYear}
          </button>
        </form>
      ) : (
        <p className="muted">{S.timeline.placeHint}</p>
      )}
      {playing && !r.mine && r.guess === "slot" ? (
        <>
          <Line line={r.line} slot={slot} onSlot={setSlot} />
          <div className="tl-place-bar">
            <button type="button" className="btn primary big" disabled={slot === null} onClick={() => slot !== null && room.timelinePlace(r.round, slot)}>
              {S.timeline.place}
            </button>
          </div>
        </>
      ) : (
        <Line line={r.line} {...(r.mine?.slot != null ? { slot: r.mine.slot } : {})} />
      )}
      <Progress done={r.done.length} total={r.players.length} />
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ bets */

export function TimelineBetScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const b = view.timeline?.bets;
  if (!b) return <main className="page game" />;
  const playing = view.you !== null && b.players.includes(view.you);
  return (
    <main className="page game">
      <GameHeader label={S.timeline.roundOf(b.round + 1, b.totalRounds)} title={S.timeline.betTitle} deadline={view.deadline} totalMs={TIMELINE.betSeconds * 1000} serverNow={room.serverNow} />
      <Moment title={b.title} />
      {playing ? <p className="muted small">{S.timeline.betHint}</p> : <p className="muted">{S.timeline.watching}</p>}
      <ol className="bl-options">
        {b.options.map((o) => {
          const picked = b.mine === o.year;
          return (
            <li key={o.year}>
              <button type="button" className={`bl-option${picked ? " picked" : ""}`} disabled={!playing || b.mine !== null} aria-pressed={picked} aria-label={S.timeline.betOn(yearLabel(o.year))} onClick={() => room.timelineBet(b.round, o.year)}>
                <span className="tl-option-year">{yearLabel(o.year)}</span>
                <span className="grow muted small">{S.timeline.guessedBy(names(view, o.players))}</span>
                {picked ? (
                  <span className="tag host">
                    <Icon name="check" size={14} /> {S.timeline.yourBet}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="muted small center-text" aria-live="polite">
        {S.timeline.betsIn(b.done.length, b.players.length)}
      </p>
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ the reveal */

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

const noteOf = (view: RoomView, res: { guess: Reveal["guess"] }): string =>
  res.guess === "slot" ? S.timeline.scoringNote.slot : view.settings.timelineBets ? S.timeline.scoringNote.bets : S.timeline.scoringNote.year;

/** What each player guessed and what it scored, the timeline with the card in place, and the scores. */
function RevealBody({ view, res, big }: { view: RoomView; res: Reveal; big?: boolean }) {
  return (
    <div className={`results imp-results${big ? " big" : ""}`}>
      <section>
        <ul className={`tl-guesses${big ? " big" : ""}`}>
          {res.guesses.map((x) => {
            const what =
              x.slot !== null ? (x.off === 0 ? S.timeline.right : S.timeline.offSlots(x.off)) : x.year !== null ? `${yearLabel(x.year)} · ${S.timeline.offYears(x.off)}` : S.timeline.noGuess;
            return (
              <li key={x.player} className={`tl-guess${x.points > 0 ? " scored" : ""}`}>
                <Face view={view} id={x.player} size={big ? 44 : 32} />
                <span className="grow">
                  <span className="score-name">{playerName(view, x.player)}</span>
                  <span className="muted small tl-guess-what">
                    {what}
                    {x.bet !== null ? ` · ${S.timeline.backed(yearLabel(x.bet))}` : ""}
                  </span>
                </span>
                <strong>{S.game.points(x.points + x.betPoints)}</strong>
              </li>
            );
          })}
        </ul>
        <h2 className="lbl section-lbl">{S.timeline.timelineTitle}</h2>
        <Line line={res.line} fresh={res.at} around big={big ?? false} />
      </section>
      <section aria-labelledby="tl-scores-title">
        <h2 id="tl-scores-title" className="lbl section-lbl">
          {S.timeline.scoresTitle}
        </h2>
        <ScoreList view={view} scores={res.scores} big={big ?? false} />
        <p className="muted small scoring-note">{noteOf(view, res)}</p>
      </section>
    </div>
  );
}

const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.timeline.waitNextScreen : S.timeline.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));

/** The card with its date, as the answer. */
function Answer({ card, big }: { card: TimelineCard; big?: boolean }) {
  return (
    <div className={`tl-answer${big ? " big" : ""}`}>
      <span className="tl-answer-date">{card.date}</span>
      <span className="tl-answer-title">{card.title}</span>
    </div>
  );
}

export function TimelineRevealScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.timeline?.reveal;
  if (!res) return <main className="page game" />;
  return (
    <main className="page game">
      <GameHeader label={S.timeline.roundOf(res.round + 1, res.totalRounds)} serverNow={room.serverNow} />
      <Answer card={res.card} />
      <RevealBody view={view} res={res} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.timelineNext}>
            {res.last ? S.timeline.toResults : S.timeline.next}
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
  return S.timeline.winner(scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function TimelineResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.timeline?.results;
  const scores = res?.scores ?? [];
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={finalHeadline(view, scores)} serverNow={room.serverNow} />
      <ScoreList view={view} scores={scores} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.playAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <p className="waiting">{playAgainLine(view)}</p>
        )}
      </footer>
      {res ? (
        <>
          <h2 className="lbl section-lbl">{S.timeline.timelineTitle}</h2>
          <Line line={res.line} />
        </>
      ) : null}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ big screen */

export function BigTimelineGuess({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const r = view.timeline?.round;
  if (!r) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.timeline.roundOf(r.round + 1, r.totalRounds)}</span>
        <Countdown deadline={view.deadline} totalMs={guessMs(view)} serverNow={serverNow} size={96} />
      </header>
      <Moment title={r.title} big />
      <p className="big-status muted">{S.timeline.bigHint[r.guess]}</p>
      <Line line={r.line} big />
      <Progress done={r.done.length} total={r.players.length} big />
    </main>
  );
}

export function BigTimelineBet({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const b = view.timeline?.bets;
  if (!b) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.timeline.roundOf(b.round + 1, b.totalRounds)}</span>
        <Countdown deadline={view.deadline} totalMs={TIMELINE.betSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      <Moment title={b.title} big />
      <p className="big-status muted">{S.timeline.betTitle}</p>
      <ol className="tl-bets big">
        {b.options.map((o) => (
          <li key={o.year} className="tl-bet">
            <span className="tl-option-year">{yearLabel(o.year)}</span>
            <span className="muted">{S.timeline.guessedBy(names(view, o.players))}</span>
          </li>
        ))}
      </ol>
      <p className="big-status muted" aria-live="polite">
        {S.timeline.betsIn(b.done.length, b.players.length)}
      </p>
    </main>
  );
}

export function BigTimelineReveal({ view, onNext }: { view: RoomView; onNext: (() => void) | null }) {
  const res = view.timeline?.reveal;
  if (!res) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.timeline.roundOf(res.round + 1, res.totalRounds)}</span>
        {onNext ? (
          <button type="button" className="btn primary big-next" onClick={onNext}>
            {res.last ? S.timeline.toResults : S.timeline.next}
          </button>
        ) : (
          <span className="big-status muted">{waitNextLine(view)}</span>
        )}
      </header>
      <Answer card={res.card} big />
      <RevealBody view={view} res={res} big />
    </main>
  );
}

export function BigTimelineResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const res = view.timeline?.results;
  const scores = res?.scores ?? [];
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{finalHeadline(view, scores)}</h1>
        <RuleBookButton game="timeline" className="btn ghost big-rules" />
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
      </div>
      {res ? <Line line={res.line} big /> : null}
    </main>
  );
}
