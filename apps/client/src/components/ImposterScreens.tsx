import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { IMPOSTER, type PlayerId, type ScoreLine } from "@dtg/protocol";
import { useTimeLeft } from "../game-hooks.js";
import { hostOf, isHost, playerName, screenHosts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Imposter's screens. The game is played out loud, so the phone does little: it takes a few words before
 * the first round, then each round shows the category, a face-down card with the word (or "Imposter"),
 * and the vote. The big screen never shows a card.
 */

const leaveLabel = (
  <>
    <Icon name="leave" size={16} /> {S.lobby.leave}
  </>
);

function Face({ view, id, size }: { view: RoomView; id: PlayerId; size: number }) {
  const player = view.players.find((p) => p.id === id);
  return player ? <Avatar player={player} size={size} /> : null;
}

/** The screen's main action stays in reach at the bottom; the rule book and Leave sit below it, at the end of the page. */
function Footer({ onLeave, children }: { onLeave: () => void; children?: ReactNode }) {
  return (
    <>
      {children ? <footer className="story-foot">{children}</footer> : null}
      <div className="imp-foot">
        <RuleBookButton game="imposter" />
        <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
      </div>
    </>
  );
}

/** A topic card's sixteen words. With `onPick`, each is a button (the found imposter's guess). */
function WordGrid({ words, onPick, big }: { words: readonly string[]; onPick?: (word: string) => void; big?: boolean }) {
  return (
    <ul className={`imp-grid${big ? " big" : ""}`} aria-label={S.imposter.gridTitle}>
      {words.map((w) => (
        <li key={w}>
          {onPick ? (
            <button type="button" className="imp-grid-word pick" aria-label={S.imposter.guessWord(w)} onClick={() => onPick(w)}>
              {w}
            </button>
          ) : (
            <span className="imp-grid-word">{w}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ writing the words */

export function ImposterWordsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const w = view.imposter?.writing;
  const owes = !!w && w.written < w.need;
  return (
    <main className="page game">
      <GameHeader label={S.games.names.imposter} title={w && owes ? S.imposter.wordOf(w.written + 1, w.need) : undefined} serverNow={room.serverNow} />
      {w && owes ? (
        <WordForm key={w.written} offers={w.offers} own={w.own} failed={view.noticeSeq} onSend={room.imposterWord} />
      ) : (
        <div className="wait-body">
          <div className={`wait-badge${w && w.need > 0 ? " done" : ""}`} aria-hidden="true">
            <Icon name={w && w.need > 0 ? "check" : "pause"} size={40} />
          </div>
          <h1 className="message-title">{w && w.need > 0 ? S.imposter.wordsSent : S.imposter.writingWatch}</h1>
          {w && w.need > 0 ? <p className="muted">{S.game.waitingOthers}</p> : null}
        </div>
      )}
      {w ? <Progress done={w.done.length} total={w.players.length} /> : null}
      <Footer onLeave={onLeave}>
        {w?.canBegin && isHost(view) ? (
          <>
            <button type="button" className="btn primary big" onClick={room.imposterBegin}>
              {S.imposter.begin}
            </button>
            <p className="muted small center-text">{S.imposter.beginHint}</p>
          </>
        ) : null}
      </Footer>
    </main>
  );
}

/** One word for the pool: its category (picked from those offered, or written) and the word. */
function WordForm(props: { offers: string[]; own: boolean; failed: number; onSend: (category: string, text: string) => void }) {
  const [category, setCategory] = useState("");
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const ready = category.trim() !== "" && text.trim() !== "";
  // A refusal (a rude word in family mode, say) comes back as a notice: let the player try again.
  useEffect(() => setSent(false), [props.failed]);

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!ready || sent) return;
    setSent(true);
    props.onSend(category.trim(), text.trim());
  };

  return (
    <form className="task-card" onSubmit={submit}>
      <p className="muted">{S.imposter.writeHint}</p>
      {props.own ? (
        <>
          <label className="lbl" htmlFor="imp-category">
            {S.imposter.categoryLabel}
          </label>
          <input id="imp-category" className="input" value={category} maxLength={IMPOSTER.categoryMax} placeholder={S.imposter.categoryPlaceholder} autoComplete="off" onChange={(e) => setCategory(e.target.value)} />
        </>
      ) : (
        <fieldset className="field">
          <legend className="lbl">{S.imposter.pickCategory}</legend>
          <div className="imp-cats" role="radiogroup" aria-label={S.imposter.pickCategory}>
            {props.offers.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={category === c} className="imp-cat" onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <label className="lbl" htmlFor="imp-word">
        {S.imposter.wordLabel}
      </label>
      <input
        id="imp-word"
        className="input"
        value={text}
        maxLength={IMPOSTER.wordMax}
        placeholder={S.imposter.wordPlaceholder}
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="send"
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" className="btn primary" disabled={!ready || sent}>
        {S.imposter.send}
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ the round */

/** How far across the card a drag must go to turn it fully over. */
const TURN_SPAN = 0.7;

/**
 * A player's card, face down. Dragging across it turns it over by as much as the drag; letting go turns
 * it back, so the word shows only while a finger holds it there. Holding Space or Enter does the same.
 */
function SecretCard({ word }: { word: string | null }) {
  const [turn, setTurn] = useState(0);
  const [held, setHeld] = useState(false);
  const drag = useRef<{ x: number; width: number } | null>(null);

  const drop = (): void => {
    drag.current = null;
    setHeld(false);
    setTurn(0);
  };
  // Never left face up behind another app or a locked screen.
  useEffect(() => {
    const hide = (): void => {
      if (document.visibilityState !== "visible") drop();
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);

  const down = (e: PointerEvent<HTMLDivElement>): void => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, width: e.currentTarget.getBoundingClientRect().width };
    setHeld(true);
  };
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (d) setTurn(Math.min(1, Math.abs(e.clientX - d.x) / (d.width * TURN_SPAN)));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    setHeld(true);
    setTurn(1);
  };

  const up = turn >= 0.5;
  return (
    <div
      className={`imp-card${held ? " held" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={S.imposter.cardLabel}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={drop}
      onKeyDown={key}
      onKeyUp={drop}
      onBlur={drop}
    >
      <div className="imp-card-inner" style={{ transform: `rotateY(${turn * 180}deg)` }}>
        <div className="imp-card-face imp-card-back" aria-hidden="true">
          <span className="imp-card-mark">?</span>
          <span className="lbl">{S.imposter.cardBack}</span>
        </div>
        <div className={`imp-card-face imp-card-front${word === null ? " imposter" : ""}`} aria-hidden={!up} aria-live="polite">
          <span className="lbl">{word === null ? S.imposter.imposterHint : S.imposter.secretWord}</span>
          <span className="imp-card-word">{word === null ? S.imposter.imposter : word}</span>
          {word === null ? null : <span className="muted small">{S.imposter.crewHint}</span>}
        </div>
      </div>
    </div>
  );
}

export function ImposterRoundScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const im = view.imposter;
  const r = im?.round;
  if (!im || !r) return <main className="page game" />;
  const me = view.you;
  const dealt = me !== null && r.players.includes(me);
  const card = im.card?.round === r.round ? im.card : null;
  const ending = me !== null && r.ending.includes(me);

  return (
    <main className="page game">
      <GameHeader
        label={S.imposter.roundOf(r.round + 1, r.totalRounds)}
        title={
          <>
            <span className="lbl imp-cat-lbl">{S.imposter.category}</span>
            {r.category}
          </>
        }
        deadline={r.deadline}
        totalMs={(r.countdownSeconds ?? 0) * 1000}
        serverNow={room.serverNow}
      />
      {dealt && card ? (
        <>
          <SecretCard word={card.word} />
          <p className="muted small center-text">{S.imposter.cardHint}</p>
        </>
      ) : (
        <p className="muted">{S.imposter.watching}</p>
      )}
      {r.grid ? <WordGrid words={r.grid} /> : null}
      <p className="imp-first">{r.starter === me ? S.imposter.firstClueYou : S.imposter.firstClue(playerName(view, r.starter))}</p>

      {dealt ? (
        <section className="imp-vote-block" aria-labelledby="imp-vote-title">
          <h2 id="imp-vote-title" className="lbl section-lbl">
            {S.imposter.voteTitle}
          </h2>
          <ul className="imp-votes">
            {r.players
              .filter((p) => p !== me)
              .map((p) => {
                const picked = r.vote === p;
                const name = playerName(view, p);
                return (
                  <li key={p}>
                    <button
                      type="button"
                      className={`imp-vote${picked ? " picked" : ""}`}
                      aria-pressed={picked}
                      aria-label={picked ? S.imposter.unvote(name) : S.imposter.voteFor(name)}
                      onClick={() => room.imposterVote(picked ? null : p)}
                    >
                      <Face view={view} id={p} size={36} />
                      <span className="grow imp-vote-name">{name}</span>
                      {picked ? (
                        <span className="tag host">
                          <Icon name="check" size={14} /> {S.imposter.yourVote}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
          </ul>
          <p className={`imp-mine${r.vote === null ? "" : " in"}`} aria-live="polite">
            {r.vote === null ? `${S.imposter.noVote} ${S.imposter.voteHint}` : ending ? S.imposter.endOn : S.imposter.voteOnly}
          </p>
          <button type="button" className={`btn big ${ending ? "ghost" : "primary"}`} disabled={r.vote === null} aria-pressed={ending} onClick={() => room.imposterEnd(!ending)}>
            {ending ? S.imposter.endTaken : S.imposter.end}
          </button>
        </section>
      ) : null}

      <p className="imp-status" aria-live="polite">
        <span>{S.imposter.voted(r.voted.length, r.players.length)}</span>
        <span>{S.imposter.ending(r.ending.length, r.players.length)}</span>
      </p>
      <p className="muted small center-text">{r.deadline !== null ? S.imposter.countdownOn : S.imposter.countdownHint}</p>
      <Footer onLeave={onLeave} />
    </main>
  );
}

/* ------------------------------------------------------------------ a round's result */

type Result = NonNullable<NonNullable<RoomView["imposter"]>["result"]>;

function resultHeadline(view: RoomView, res: Result): string {
  if (res.imposter === null) return S.imposter.escaped;
  const you = res.imposter === view.you;
  const name = playerName(view, res.imposter);
  if (res.left) return S.imposter.left(name);
  if (res.found) return you ? S.imposter.foundYou : S.imposter.found(name);
  return you ? S.imposter.revealedYou : S.imposter.revealed(name);
}

/** With a word grid, once the imposter is found: their one guess at the word, as it stands. `onGuess` is the imposter's own phone. */
function GuessBlock({ view, res, onGuess, big }: { view: RoomView; res: Result; onGuess?: (word: string) => void; big?: boolean }) {
  const g = res.guess;
  if (!g || res.imposter === null) return null;
  const name = playerName(view, res.imposter);
  const mine = res.imposter === view.you;
  if (g.state === "pending") {
    return mine && onGuess && res.grid ? (
      <section className="imp-guess">
        <p className="imp-first">{S.imposter.guessYours}</p>
        <WordGrid words={res.grid} onPick={onGuess} />
      </section>
    ) : (
      <p className={big ? "big-status" : "imp-first"}>{S.imposter.guessWait(name)}</p>
    );
  }
  const word = res.word ?? "";
  const line = g.state === "right" ? (mine ? S.imposter.guessRightYou(word) : S.imposter.guessRight(name, word)) : g.said !== null ? S.imposter.guessWrong(name, g.said, word) : S.imposter.guessNone(name, word);
  return <p className={big ? "big-status" : "imp-first"}>{line}</p>;
}

/** Who got how many votes, and from whom, most first. */
function VoteTable(props: { view: RoomView; players: readonly PlayerId[]; votes: readonly { voter: PlayerId; target: PlayerId }[]; imposter: PlayerId | null; big?: boolean }) {
  const { view, votes } = props;
  const rows = props.players
    .map((p) => ({ player: p, from: votes.filter((v) => v.target === p).map((v) => v.voter) }))
    .sort((a, b) => b.from.length - a.from.length);
  return (
    <ul className={`imp-table${props.big ? " big" : ""}`}>
      {rows.map((row) => (
        <li key={row.player} className={`imp-row${row.player === props.imposter ? " imposter" : ""}`}>
          <Face view={view} id={row.player} size={props.big ? 48 : 36} />
          <span className="grow imp-row-text">
            <span className="imp-row-name">
              {playerName(view, row.player)}
              {row.player === props.imposter ? <span className="tag imp-tag">{S.imposter.wasImposter}</span> : null}
            </span>
            {row.from.length > 0 ? <span className="muted small">{S.imposter.votedBy(row.from.map((v) => playerName(view, v)))}</span> : null}
          </span>
          <strong className="imp-row-count">{S.imposter.tally(row.from.length)}</strong>
        </li>
      ))}
    </ul>
  );
}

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

/** A round's vote, the points it gave (once the imposter is known) and the running scores. */
function ResultBody({ view, res, big }: { view: RoomView; res: Result; big?: boolean }) {
  const earned = [...(res.points ?? [])].sort((a, b) => b.points - a.points);
  return (
    <div className={`results imp-results${big ? " big" : ""}`}>
      <section aria-labelledby="imp-votes-title">
        <h2 id="imp-votes-title" className="lbl section-lbl">
          {S.imposter.votesTitle}
        </h2>
        {res.votes.length === 0 ? <p className="muted">{S.imposter.noVotes}</p> : null}
        <VoteTable view={view} players={res.players} votes={res.votes} imposter={res.imposter} big={big ?? false} />
        {res.imposter === null ? <p className="muted small scoring-note">{S.imposter.escapedHint}</p> : null}
        {res.left ? <p className="muted small scoring-note">{S.imposter.leftHint}</p> : null}
        {earned.length > 0 ? (
          <p className="imp-earned">
            <span className="lbl">{S.imposter.roundPoints}</span>
            {earned.map((p) => (
              <span key={p.player} className="imp-earned-item">
                {S.game.points(p.points)} {playerName(view, p.player)}
              </span>
            ))}
          </p>
        ) : null}
      </section>
      <section aria-labelledby="imp-scores-title">
        <h2 id="imp-scores-title" className="lbl section-lbl">
          {S.imposter.scoresTitle}
        </h2>
        <ScoreList view={view} scores={res.scores} big={big ?? false} />
        <p className="muted small scoring-note">{res.grid ? S.imposter.scoringNoteGrid : S.imposter.scoringNote}</p>
      </section>
    </div>
  );
}

const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.imposter.waitNextScreen : S.imposter.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function ImposterResultScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.imposter?.result;
  if (!res) return <main className="page game" />;
  return (
    <main className="page game">
      <GameHeader
        label={`${S.imposter.roundOf(res.round + 1, res.totalRounds)} · ${res.category}`}
        title={resultHeadline(view, res)}
        deadline={res.guess?.state === "pending" ? res.guess.deadline : null}
        totalMs={IMPOSTER.guessSeconds * 1000}
        serverNow={room.serverNow}
      />
      <GuessBlock view={view} res={res} onGuess={room.imposterGuess} />
      <ResultBody view={view} res={res} />
      <Footer onLeave={onLeave}>
        {isHost(view) ? (
          <button type="button" className="btn primary big" disabled={res.guess?.state === "pending"} onClick={room.imposterNext}>
            {res.last ? S.imposter.toResults : S.imposter.next}
          </button>
        ) : (
          <p className="waiting">{waitNextLine(view)}</p>
        )}
        {/* On every phone, and it looks and behaves the same on each: only the imposter's tells the room anything. */}
        {res.imposter === null ? (
          <ConfirmButton className="linkish centered imp-reveal" label={S.imposter.reveal} armedLabel={S.imposter.revealConfirm} onConfirm={room.imposterReveal} />
        ) : null}
      </Footer>
    </main>
  );
}

/* ------------------------------------------------------------------ the end of the game */

type Results = NonNullable<NonNullable<RoomView["imposter"]>["results"]>;

function finalHeadline(view: RoomView, results: Results): string {
  const top = results.scores[0]?.points ?? 0;
  if (results.rounds.length === 0) return S.imposter.noRounds;
  if (top <= 0) return S.game.resultsTitle;
  return S.imposter.winner(results.scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const outcome = (r: Results["rounds"][number]): string =>
  r.left ? S.imposter.outcomes.left : r.guess === "right" ? S.imposter.outcomes.guessed : r.found ? S.imposter.outcomes.found : r.revealed ? S.imposter.outcomes.revealed : S.imposter.outcomes.escaped;

/** The final scores, and every round laid open: its word, its imposter and how it went. */
function FinalBody({ view, results, big }: { view: RoomView; results: Results; big?: boolean }) {
  return (
    <div className={`results imp-results${big ? " big" : ""}`}>
      <section aria-labelledby="imp-final-title">
        <h2 id="imp-final-title" className="lbl section-lbl">
          {S.game.scoreboard}
        </h2>
        <ScoreList view={view} scores={results.scores} big={big ?? false} />
        <p className="muted small scoring-note">{S.imposter.scoringNote}</p>
      </section>
      {results.rounds.length > 0 ? (
        <section aria-labelledby="imp-recap-title">
          <h2 id="imp-recap-title" className="lbl section-lbl">
            {S.imposter.recapTitle}
          </h2>
          <ol className="imp-recap">
            {results.rounds.map((r, i) => (
              <li key={i} className="imp-recap-item">
                <span className="lbl">{S.imposter.recapRound(i + 1, r.category)}</span>
                <strong className="imp-recap-word">{r.word}</strong>
                <span className="imp-recap-who">
                  <Face view={view} id={r.imposter} size={big ? 32 : 24} />
                  {S.imposter.recapImposter(playerName(view, r.imposter))}
                </span>
                <span className={`tag${r.found ? " host" : ""}`}>{outcome(r)}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function ImposterResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const results = view.imposter?.results;
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={results ? finalHeadline(view, results) : S.game.resultsTitle} serverNow={room.serverNow} />
      {results ? <FinalBody view={view} results={results} /> : null}
      <Footer onLeave={onLeave}>
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.playAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <p className="waiting">{playAgainLine(view)}</p>
        )}
      </Footer>
    </main>
  );
}

/* ------------------------------------------------------------------ big screen */

export function BigImposterWords({ view, onBegin }: { view: RoomView; onBegin: (() => void) | null }) {
  const w = view.imposter?.writing;
  return (
    <main className="big-game center">
      <span className="big-label">{S.games.names.imposter}</span>
      <h1 className="big-title">{S.imposter.bigWriting}</h1>
      <p className="big-status muted">{S.imposter.bigWritingHint}</p>
      {w ? (
        <>
          <ul className="imp-big-players">
            {w.players.map((p) => (
              <li key={p} className={`imp-big-player${w.done.includes(p) ? " done" : ""}`}>
                <Face view={view} id={p} size={56} />
                <span className="imp-big-name">{playerName(view, p)}</span>
                {w.done.includes(p) ? <Icon name="check" size={24} /> : <span className="spinner" aria-hidden="true" />}
              </li>
            ))}
          </ul>
          <Progress done={w.done.length} total={w.players.length} big />
          {onBegin && w.canBegin ? (
            <button type="button" className="btn primary big-next" onClick={onBegin}>
              {S.imposter.begin}
            </button>
          ) : null}
        </>
      ) : null}
    </main>
  );
}

/** The big screen during a round: the category, who starts, who has voted and who wants to end. Never a card. */
export function BigImposterRound({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const r = view.imposter?.round;
  if (!r) return <main className="big-game" />;
  const votesFor = (p: PlayerId): number | null => r.tally?.find((t) => t.player === p)?.votes ?? null;
  const most = Math.max(1, ...(r.tally ?? []).map((t) => t.votes));
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.imposter.roundOf(r.round + 1, r.totalRounds)}</span>
        <Countdown deadline={r.deadline} totalMs={(r.countdownSeconds ?? 0) * 1000} serverNow={serverNow} size={96} />
      </header>
      <div>
        <span className="big-label">{S.imposter.category}</span>
        <h1 className="big-title">{r.category}</h1>
      </div>
      <p className="big-status">{S.imposter.firstClue(playerName(view, r.starter))}</p>
      {r.grid ? <WordGrid words={r.grid} big /> : null}
      <ul className="imp-big-players">
        {r.players.map((p) => {
          const votes = votesFor(p);
          return (
            <li key={p} className="imp-big-player">
              <Face view={view} id={p} size={56} />
              <span className="imp-big-name">{playerName(view, p)}</span>
              <span className="imp-big-marks">
                {r.voted.includes(p) ? <span className="tag">{S.imposter.hasVoted}</span> : null}
                {r.ending.includes(p) ? <span className="tag host">{S.imposter.wantsEnd}</span> : null}
              </span>
              {votes !== null ? (
                <span className="imp-big-tally">
                  <span className="progress-track">
                    <span className="progress-fill" style={{ width: `${Math.round((votes / most) * 100)}%` }} />
                  </span>
                  <strong>{S.imposter.tally(votes)}</strong>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="big-status muted" aria-live="polite">
        {S.imposter.voted(r.voted.length, r.players.length)} · {S.imposter.ending(r.ending.length, r.players.length)}
      </p>
      <p className="big-status muted">{r.deadline !== null ? S.imposter.countdownOn : S.imposter.countdownHint}</p>
    </main>
  );
}

/** Seconds left for the found imposter's guess, for the big screen (which has no timer ring on this page). */
function GuessClock({ deadline, serverNow }: { deadline: number | null; serverNow: () => number }) {
  const left = useTimeLeft(deadline, serverNow);
  return left === null ? null : <span className="big-status">{Math.ceil(left / 1000)}s</span>;
}

export function BigImposterResult({ view, onNext, serverNow }: { view: RoomView; onNext: (() => void) | null; serverNow: () => number }) {
  const res = view.imposter?.result;
  if (!res) return <main className="big-game" />;
  const pending = res.guess?.state === "pending";
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{`${S.imposter.roundOf(res.round + 1, res.totalRounds)} · ${res.category}`}</span>
        {pending ? (
          <GuessClock deadline={res.guess?.deadline ?? null} serverNow={serverNow} />
        ) : onNext ? (
          <button type="button" className="btn primary big-next" onClick={onNext}>
            {res.last ? S.imposter.toResults : S.imposter.next}
          </button>
        ) : (
          <span className="big-status muted">{waitNextLine(view)}</span>
        )}
      </header>
      <h1 className="big-title">{resultHeadline(view, res)}</h1>
      <GuessBlock view={view} res={res} big />
      {pending && res.grid ? <WordGrid words={res.grid} big /> : null}
      <ResultBody view={view} res={res} big />
    </main>
  );
}

export function BigImposterResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const results = view.imposter?.results;
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{results ? finalHeadline(view, results) : S.game.resultsTitle}</h1>
        <RuleBookButton game="imposter" className="btn ghost big-rules" />
        {onPlayAgain ? (
          <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <span className="big-status muted">{playAgainLine(view)}</span>
        )}
      </header>
      {results ? <FinalBody view={view} results={results} big /> : null}
    </main>
  );
}
