import { useState, type CSSProperties, type FormEvent } from "react";
import { BLUFF, type PlayerId, type ScoreLine } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { ArrivalPops } from "./BigFlash.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Fake Definitions' screens: write a made-up definition of the word, pick the one you think is real from
 * everyone's (the real one is among them), then see who wrote what and who fell for it.
 */

type Reveal = NonNullable<NonNullable<RoomView["bluff"]>["reveal"]>;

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
      <RuleBookButton game="bluff" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

const names = (view: RoomView, ids: readonly PlayerId[]): string[] => ids.map((id) => playerName(view, id));

/* ------------------------------------------------------------------ writing */

export function BluffWriteScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.bluff?.round;
  // Editing again after sending: the form comes back with what was sent.
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  if (!r) return <main className="page game" />;
  const playing = view.you !== null && r.players.includes(view.you);
  const sent = r.mine !== null && !editing;

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (text.trim() === "") return;
    room.bluffDefinition(text.trim());
    setEditing(false);
  };

  return (
    <main className="page game">
      <GameHeader label={S.bluff.roundOf(r.round + 1, r.totalRounds)} title={S.bluff.writeTitle} deadline={view.deadline} totalMs={BLUFF.writeSeconds * 1000} serverNow={room.serverNow} />
      <p className="bl-word">{r.word}</p>
      {!playing ? (
        <p className="muted">{S.bluff.watching}</p>
      ) : sent ? (
        <div className="task-card">
          <span className="lbl">{S.bluff.sent}</span>
          <p className="bl-mine">{r.mine}</p>
          <p className="muted small">{S.bluff.sentHint}</p>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setText(r.mine ?? "");
              setEditing(true);
            }}
          >
            {S.bluff.change}
          </button>
        </div>
      ) : (
        <form className="task-card" onSubmit={submit}>
          <p className="muted">{S.bluff.writeHint}</p>
          <textarea className="input textarea" value={text} maxLength={BLUFF.definitionMax} placeholder={S.bluff.writePlaceholder} aria-label={S.bluff.writeTitle} autoFocus onChange={(e) => setText(e.target.value)} />
          <span className="muted small char-count">
            {text.length}/{BLUFF.definitionMax}
          </span>
          <button type="submit" className="btn primary" disabled={text.trim() === ""}>
            {S.bluff.send}
          </button>
        </form>
      )}
      <Progress done={r.done.length} total={r.players.length} />
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ picking */

export function BluffVoteScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const o = view.bluff?.options;
  if (!o) return <main className="page game" />;
  const playing = view.you !== null && o.players.includes(view.you);
  return (
    <main className="page game">
      <GameHeader label={S.bluff.roundOf(o.round + 1, o.totalRounds)} title={S.bluff.voteTitle} deadline={view.deadline} totalMs={BLUFF.voteSeconds * 1000} serverNow={room.serverNow} />
      <p className="bl-word">{o.word}</p>
      {o.knew ? <p className="bl-knew">{S.bluff.knew(BLUFF.points.knew)}</p> : !playing ? <p className="muted">{S.bluff.watching}</p> : null}
      <ol className="bl-options">
        {o.options.map((opt, i) => {
          const mine = opt.id === o.own;
          const picked = opt.id === o.vote;
          return (
            <li key={opt.id}>
              <button type="button" className={`bl-option${picked ? " picked" : ""}${mine ? " mine" : ""}`} disabled={!playing || mine} aria-pressed={picked} aria-label={`${S.bluff.pick(i + 1)}: ${opt.text}`} onClick={() => room.bluffVote(opt.id)}>
                <span className="bl-num">{i + 1}</span>
                <span className="grow bl-text">{opt.text}</span>
                {mine ? <span className="tag">{S.bluff.yours}</span> : null}
                {picked ? (
                  <span className="tag host">
                    <Icon name="check" size={14} /> {S.bluff.yourPick}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="muted small center-text" aria-live="polite">
        {S.bluff.voted(o.voted.length, o.players.length)}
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

/** Every definition with the truth about it: the real one first, then the fakes that fooled the most. */
function RevealBody({ view, res, big }: { view: RoomView; res: Reveal; big?: boolean }) {
  // On the big screen the made-up ones come first, one at a time, and the real one lands last; a phone lists the real one first.
  const options = [...res.options].sort((a, b) => (big ? Number(a.real) - Number(b.real) || a.voters.length - b.voters.length : Number(b.real) - Number(a.real) || b.voters.length - a.voters.length));
  const earned = [...res.points].sort((a, b) => b.points - a.points);
  return (
    <div className={`results imp-results${big ? " big" : ""}`}>
      <section>
        <ul className={`bl-reveal${big ? " big" : ""}`}>
          {options.map((o, i) => (
            <li key={o.id} className={`bl-revealed${o.real ? " real" : ""}`} style={{ "--i": i } as CSSProperties}>
              <span className="lbl">{o.real ? S.bluff.real : S.bluff.wroteBy(names(view, o.authors))}</span>
              <span className="bl-text">{o.text}</span>
              <span className="muted small">{o.voters.length > 0 ? S.bluff.pickedBy(names(view, o.voters)) : S.bluff.nobodyPicked}</span>
            </li>
          ))}
        </ul>
        {res.knew.length > 0 ? <p className="imp-earned">{S.bluff.knewLine(names(view, res.knew), BLUFF.points.knew)}</p> : null}
        {earned.length > 0 ? (
          <p className="imp-earned">
            <span className="lbl">{S.bluff.roundPoints}</span>
            {earned.map((p) => (
              <span key={p.player} className="imp-earned-item">
                {S.game.points(p.points)} {playerName(view, p.player)}
              </span>
            ))}
          </p>
        ) : null}
      </section>
      <section aria-labelledby="bl-scores-title">
        <h2 id="bl-scores-title" className="lbl section-lbl">
          {S.bluff.scoresTitle}
        </h2>
        <ScoreList view={view} scores={res.scores} big={big ?? false} />
        <p className="muted small scoring-note">{S.bluff.scoringNote}</p>
      </section>
    </div>
  );
}

const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.bluff.waitNextScreen : S.bluff.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function BluffRevealScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.bluff?.reveal;
  if (!res) return <main className="page game" />;
  return (
    <main className="page game">
      <GameHeader label={S.bluff.roundOf(res.round + 1, res.totalRounds)} title={<span className="bl-word small">{res.word}</span>} serverNow={room.serverNow} />
      <RevealBody view={view} res={res} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.bluffNext}>
            {res.last ? S.bluff.toResults : S.bluff.next}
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
  return S.bluff.winner(scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function BluffResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const scores = view.bluff?.results?.scores ?? [];
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={finalHeadline(view, scores)} serverNow={room.serverNow} />
      <ScoreList view={view} scores={scores} />
      <p className="muted small scoring-note">{S.bluff.scoringNote}</p>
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

export function BigBluffWrite({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const r = view.bluff?.round;
  if (!r) return <main className="big-game" />;
  return (
    <main className="big-game center">
      <header className="big-head">
        <span className="big-label">{S.bluff.roundOf(r.round + 1, r.totalRounds)}</span>
        <Countdown deadline={view.deadline} totalMs={BLUFF.writeSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      <h1 className="big-title bl-big-word">{r.word}</h1>
      <p className="big-status muted">{S.bluff.bigWriteHint}</p>
      <Progress done={r.done.length} total={r.players.length} big />
      <ArrivalPops view={view} ids={r.done} verb={S.flash.wrote} />
    </main>
  );
}

export function BigBluffVote({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const o = view.bluff?.options;
  if (!o) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.bluff.roundOf(o.round + 1, o.totalRounds)}</span>
        <Countdown deadline={view.deadline} totalMs={BLUFF.voteSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      <h1 className="big-title bl-big-word">{o.word}</h1>
      <ol className="bl-options big">
        {o.options.map((opt, i) => (
          <li key={opt.id} className="bl-option">
            <span className="bl-num">{i + 1}</span>
            <span className="grow bl-text">{opt.text}</span>
          </li>
        ))}
      </ol>
      <p className="big-status muted" aria-live="polite">
        {S.bluff.voted(o.voted.length, o.players.length)}
      </p>
      <ArrivalPops view={view} ids={o.voted} verb={S.flash.voted} />
    </main>
  );
}

export function BigBluffReveal({ view, onNext }: { view: RoomView; onNext: (() => void) | null }) {
  const res = view.bluff?.reveal;
  if (!res) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.bluff.roundOf(res.round + 1, res.totalRounds)}</span>
        {onNext ? (
          <button type="button" className="btn primary big-next" onClick={onNext}>
            {res.last ? S.bluff.toResults : S.bluff.next}
          </button>
        ) : (
          <span className="big-status muted">{waitNextLine(view)}</span>
        )}
      </header>
      <h1 className="big-title bl-big-word">{res.word}</h1>
      <RevealBody view={view} res={res} big />
    </main>
  );
}

export function BigBluffResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const scores = view.bluff?.results?.scores ?? [];
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{finalHeadline(view, scores)}</h1>
        <RuleBookButton game="bluff" className="btn ghost big-rules" />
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
    </main>
  );
}
