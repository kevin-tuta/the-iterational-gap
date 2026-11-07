import { useState, type CSSProperties, type FormEvent } from "react";
import { THINGS, type PlayerId, type ScoreLine, type ThingsEvent } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { ArrivalPops, EventFlash, type FlashTone } from "./BigFlash.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Who Wrote That?'s screens: answer the prompt, then take turns matching an answer to the player who
 * wrote it, then see who wrote what.
 */

type Board = NonNullable<NonNullable<RoomView["things"]>["board"]>;
type Reveal = NonNullable<NonNullable<RoomView["things"]>["reveal"]>;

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
      <RuleBookButton game="things" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

function eventLine(view: RoomView, b: Board): string | null {
  const e: ThingsEvent | null = b.last;
  if (!e) return null;
  const by = playerName(view, e.by);
  const text = b.answers.find((a) => a.id === e.answer)?.text ?? "";
  if (e.kind === "right") return S.things.events.right(by, playerName(view, e.player), text);
  if (e.kind === "wrong") return S.things.events.wrong(by, playerName(view, e.player), text);
  return e.kind === "timeout" ? S.things.events.timeout(by) : S.things.events.left(by);
}

const thingsTone = (e: ThingsEvent | null): FlashTone => (e?.kind === "right" ? "good" : e?.kind === "wrong" ? "bad" : "info");

const headline = (view: RoomView, b: Board): string => (b.turn === null ? S.games.names.things : b.turn === view.you ? S.things.yourTurn : S.things.turnOf(playerName(view, b.turn)));

/* ------------------------------------------------------------------ writing */

export function ThingsWriteScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.things?.round;
  // Editing again after sending: the form comes back with what was sent.
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  if (!r) return <main className="page game" />;
  const playing = view.you !== null && r.players.includes(view.you);
  const sent = r.mine !== null && !editing;

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (text.trim() === "") return;
    room.thingsAnswer(text.trim());
    setEditing(false);
  };

  return (
    <main className="page game">
      <GameHeader label={S.things.roundOf(r.round + 1, r.totalRounds)} deadline={view.deadline} totalMs={THINGS.writeSeconds * 1000} serverNow={room.serverNow} />
      <p className="th-prompt">{r.prompt}…</p>
      {!playing ? (
        <p className="muted">{S.things.watching}</p>
      ) : sent ? (
        <div className="task-card">
          <span className="lbl">{S.things.sent}</span>
          <p className="bl-mine">{r.mine}</p>
          <p className="muted small">{S.things.sentHint}</p>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setText(r.mine ?? "");
              setEditing(true);
            }}
          >
            {S.things.change}
          </button>
        </div>
      ) : (
        <form className="task-card" onSubmit={submit}>
          <p className="muted">{S.things.writeHint}</p>
          <input className="input" value={text} maxLength={THINGS.answerMax} placeholder={S.things.writePlaceholder} aria-label={r.prompt} autoComplete="off" autoFocus enterKeyHint="send" onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn primary" disabled={text.trim() === ""}>
            {S.things.send}
          </button>
        </form>
      )}
      <Progress done={r.done.length} total={r.players.length} />
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ guessing */

export function ThingsGuessScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const b = view.things?.board;
  const [picked, setPicked] = useState<number | null>(null);
  if (!b) return <main className="page game" />;
  const me = view.you;
  const myTurn = b.turn === me;
  const writer = me !== null && b.players.includes(me);
  const out = me !== null && b.out.includes(me);
  // The answer being asked about: the one tapped, while it is still unmatched.
  const answer = myTurn ? (b.answers.find((a) => a.id === picked && a.author === null && a.id !== b.own) ?? null) : null;
  const suspects = b.players.filter((p) => p !== me && !b.out.includes(p));

  return (
    <main className="page game">
      <GameHeader label={S.things.roundOf(b.round + 1, b.totalRounds)} title={headline(view, b)} deadline={b.deadline} totalMs={THINGS.turnSeconds * 1000} serverNow={room.serverNow} />
      <p className="th-prompt small">{b.prompt}…</p>
      <p className="pr-event" role="status" aria-live="polite">
        {eventLine(view, b) ?? (myTurn ? S.things.pickAnswer : !writer ? S.things.notWriter : S.things.stillIn(suspects.length + (out ? 0 : 1)))}
      </p>
      <ul className="bl-options">
        {b.answers.map((a) => {
          const mine = a.id === b.own;
          const open = a.author === null && !mine;
          const chosen = answer?.id === a.id;
          return (
            <li key={a.id}>
              <button type="button" className={`bl-option${chosen ? " picked" : ""}${a.author !== null ? " mine" : ""}`} disabled={!myTurn || !open} aria-pressed={chosen} aria-label={S.things.answer(a.text)} onClick={() => setPicked(chosen ? null : a.id)}>
                <span className="grow bl-text">{a.text}</span>
                {mine && a.author === null ? <span className="tag you">{S.things.yours}</span> : null}
                {a.author !== null ? (
                  <span className="tag">
                    <Face view={view} id={a.author} size={18} /> {playerName(view, a.author)}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      {myTurn && answer ? (
        <section className="pr-keys" aria-label={S.things.pickPlayer}>
          <p className="lbl">{S.things.pickPlayer}</p>
          <div className="th-suspects">
            {suspects.map((p) => (
              <button
                key={p}
                type="button"
                className="btn ghost th-suspect"
                aria-label={S.things.guessPlayer(playerName(view, p))}
                onClick={() => {
                  room.thingsGuess(answer.id, p);
                  setPicked(null);
                }}
              >
                <Face view={view} id={p} size={28} />
                {playerName(view, p)}
              </button>
            ))}
          </div>
        </section>
      ) : null}
      {out && !myTurn ? <p className="muted small center-text">{S.things.youAreOut}</p> : null}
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

/** Every answer with its writer and whoever matched it, then the round's points and the scores. */
function RevealBody({ view, res, big }: { view: RoomView; res: Reveal; big?: boolean }) {
  const earned = [...res.points].sort((a, b) => b.points - a.points);
  return (
    <div className={`results imp-results${big ? " big" : ""}`}>
      <section>
        <ul className={`bl-reveal${big ? " big" : ""}`}>
          {res.answers.map((a, i) => (
            <li key={a.id} className={`bl-revealed${a.author === res.survivor ? " real" : ""}`} style={{ "--i": i } as CSSProperties}>
              <span className="lbl">{S.things.wroteBy(playerName(view, a.author))}</span>
              <span className="bl-text">{a.text}</span>
              <span className="muted small">{a.by !== null ? S.things.matchedBy(playerName(view, a.by)) : S.things.neverMatched}</span>
            </li>
          ))}
        </ul>
        {res.survivor !== null ? <p className="imp-earned">{S.things.survivorLine(playerName(view, res.survivor), THINGS.points.last)}</p> : <p className="muted small scoring-note">{S.things.tooFew(THINGS.minAnswers)}</p>}
        {earned.length > 0 ? (
          <p className="imp-earned">
            <span className="lbl">{S.things.roundPoints}</span>
            {earned.map((p) => (
              <span key={p.player} className="imp-earned-item">
                {S.game.points(p.points)} {playerName(view, p.player)}
              </span>
            ))}
          </p>
        ) : null}
      </section>
      <section aria-labelledby="th-scores-title">
        <h2 id="th-scores-title" className="lbl section-lbl">
          {S.things.scoresTitle}
        </h2>
        <ScoreList view={view} scores={res.scores} big={big ?? false} />
        <p className="muted small scoring-note">{S.things.scoringNote}</p>
      </section>
    </div>
  );
}

const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.things.waitNextScreen : S.things.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function ThingsRevealScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.things?.reveal;
  if (!res) return <main className="page game" />;
  return (
    <main className="page game">
      <GameHeader label={S.things.roundOf(res.round + 1, res.totalRounds)} title={`${res.prompt}…`} serverNow={room.serverNow} />
      <RevealBody view={view} res={res} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.thingsNext}>
            {res.last ? S.things.toResults : S.things.next}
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
  return S.things.winner(scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function ThingsResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const scores = view.things?.results?.scores ?? [];
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={finalHeadline(view, scores)} serverNow={room.serverNow} />
      <ScoreList view={view} scores={scores} />
      <p className="muted small scoring-note">{S.things.scoringNote}</p>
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

export function BigThingsWrite({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const r = view.things?.round;
  if (!r) return <main className="big-game" />;
  return (
    <main className="big-game center">
      <header className="big-head">
        <span className="big-label">{S.things.roundOf(r.round + 1, r.totalRounds)}</span>
        <Countdown deadline={view.deadline} totalMs={THINGS.writeSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      <h1 className="big-title th-big-prompt">{r.prompt}…</h1>
      <p className="big-status muted">{S.things.bigWriteHint}</p>
      <Progress done={r.done.length} total={r.players.length} big />
      <ArrivalPops view={view} ids={r.done} verb={S.flash.wrote} />
    </main>
  );
}

/** The big screen during the guessing: the answers, who has been matched, whose turn it is and what just happened. */
export function BigThingsGuess({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const b = view.things?.board;
  if (!b) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.things.roundOf(b.round + 1, b.totalRounds)}</span>
        <Countdown deadline={b.deadline} totalMs={THINGS.turnSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      <h1 className="big-title pr-big-title">{b.prompt}…</h1>
      <p className="big-status" role="status" aria-live="polite">
        {headline(view, b)}
        {eventLine(view, b) ? ` · ${eventLine(view, b)}` : ""}
      </p>
      <EventFlash id={b.last?.id ?? null} text={eventLine(view, b)} tone={thingsTone(b.last)} />
      <ul className="bl-options big">
        {b.answers.map((a) => (
          <li key={a.id} className={`bl-option${a.author !== null ? " mine" : ""}${a.author !== null && b.last?.kind === "right" && b.last.answer === a.id ? " just-matched" : ""}`}>
            <span className="grow bl-text">{a.text}</span>
            {a.author !== null ? (
              <span className="tag">
                <Face view={view} id={a.author} size={24} /> {playerName(view, a.author)}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <ul className="th-roster">
        {b.players.map((p) => (
          <li key={p} className={`th-seat${b.out.includes(p) ? " out" : ""}${b.turn === p ? " turn" : ""}`}>
            <Face view={view} id={p} size={40} />
            <span>{playerName(view, p)}</span>
            {b.out.includes(p) ? <span className="tag">{S.things.out}</span> : null}
          </li>
        ))}
      </ul>
    </main>
  );
}

export function BigThingsReveal({ view, onNext }: { view: RoomView; onNext: (() => void) | null }) {
  const res = view.things?.reveal;
  if (!res) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.things.roundOf(res.round + 1, res.totalRounds)}</span>
        {onNext ? (
          <button type="button" className="btn primary big-next" onClick={onNext}>
            {res.last ? S.things.toResults : S.things.next}
          </button>
        ) : (
          <span className="big-status muted">{waitNextLine(view)}</span>
        )}
      </header>
      <h1 className="big-title pr-big-title">{res.prompt}…</h1>
      <RevealBody view={view} res={res} big />
    </main>
  );
}

export function BigThingsResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const scores = view.things?.results?.scores ?? [];
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{finalHeadline(view, scores)}</h1>
        <RuleBookButton game="things" className="btn ghost big-rules" />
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
