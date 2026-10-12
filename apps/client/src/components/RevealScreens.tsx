import { useEffect, useMemo, useRef, useState } from "react";
import { REVEAL_MIN_SHOW_MS, votingHasFavourite, votingHasReactions, type PlayerId, type Reaction, type StepId, type StoryStep } from "@dtg/protocol";
import { toPerf, useTimeLeft } from "../game-hooks.js";
import { hostOf, isHost, playerName, screenHosts, type RoomView, type StoryView } from "../room-state.js";
import { RuleBookButton } from "./RuleBook.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, EmojiBar, EmojiRain, GameHeader, Progress, StepCard } from "./GameBits.js";
import { Icon } from "./Icon.js";

/* ------------------------------------------------------------------ shared helpers */

/** How many steps of the story are showing, and the server time the newest one started. */
const shownSteps = (story: StoryView): { count: number; at: number } => ({
  count: Math.min(story.steps.length, story.stepAts.length),
  at: story.stepAts[story.stepAts.length - 1] ?? 0,
});

/** Who moves the story on, for people who can't. */
const pacerLine = (view: RoomView): string => (screenHosts(view) ? S.game.screenMovesOn : S.game.waitingFor(hostOf(view)?.name ?? S.game.hiddenAuthor));
const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

/**
 * Seconds until the reveal may move on: each step, and each "who did what", shows at least
 * REVEAL_MIN_SHOW_MS (the room refuses earlier). 0 when it may.
 */
function useWaitBeforeNext(view: RoomView, serverNow: () => number): number {
  const story = view.story;
  const shownAt = view.phase === "unmask" ? (view.unmask?.story === story?.index ? (view.unmask?.at ?? null) : null) : (story?.stepAts[story.stepAts.length - 1] ?? null);
  const left = useTimeLeft(shownAt === null ? null : shownAt + REVEAL_MIN_SHOW_MS, serverNow);
  return left === null ? 0 : Math.ceil(left / 1000);
}

/** The pacing button's label for where the story is. */
function nextLabel(view: RoomView): string {
  const story = view.story;
  if (!story) return S.game.next;
  if (view.phase === "reveal") return shownSteps(story).count < story.steps.length ? S.game.next : S.game.endStory;
  if (story.index + 1 < story.total) return S.game.nextStory;
  return votingHasFavourite(view.settings.voting) ? S.game.toFavourites : S.game.toResults;
}

/** True while the room is gathering this story's reaction votes (before the authors are shown). */
const isCollecting = (view: RoomView): boolean => view.phase === "unmask" && view.unmask?.story !== view.story?.index;

/**
 * For a guess right after a drawing: the text that was drawn, which the guess may "match". The room applies
 * the same rule; this only decides where the Match button shows.
 */
export function matchTarget(steps: readonly StoryStep[], index: number): string | null {
  const guess = steps[index];
  const drawing = steps[index - 1];
  if (guess?.kind !== "guess" || drawing?.kind !== "drawing") return null;
  for (let i = index - 2; i >= 0; i--) {
    const st = steps[i]!;
    if (st.kind !== "drawing") return st.text;
  }
  return null;
}

function ReactionCounts({ counts }: { counts: { up: number; down: number; match: number; matched: boolean } | undefined }) {
  if (!counts || (counts.up === 0 && counts.down === 0 && !counts.matched)) return null;
  return (
    <span className="reaction-counts">
      {counts.matched ? <span className="match-badge">{`✓ ${S.game.matched}`}</span> : null}
      {counts.up > 0 ? <span title={S.game.up}>{`👍 ${counts.up}`}</span> : null}
      {counts.down > 0 ? <span title={S.game.down}>{`👎 ${counts.down}`}</span> : null}
    </span>
  );
}

function PointsList({ view }: { view: RoomView }) {
  const points = (view.unmask?.points ?? []).filter((p) => p.points !== 0).sort((a, b) => b.points - a.points);
  if (points.length === 0) return <p className="muted center-text">{S.game.noPoints}</p>;
  return (
    <ul className="points-list">
      {points.map((p) => {
        const player = view.players.find((x) => x.id === p.player);
        return (
          <li key={p.player}>
            {player ? <Avatar player={player} size={28} /> : null}
            <span className="grow">{playerName(view, p.player)}</span>
            <strong className={p.points > 0 ? "accent" : "muted"}>{S.game.points(p.points)}</strong>
          </li>
        );
      })}
    </ul>
  );
}

/** The newest step plays from the moment the room started it; `toPerf` is pinned per step so re-renders don't restart it. */
function usePlayFrom(at: number, serverNow: () => number): number {
  return useMemo(() => toPerf(at, serverNow), [at, serverNow]);
}

/* ------------------------------------------------------------------ phone: reveal and unmask */

/**
 * One story on a phone, from the first step through the unmask. The story builds up down the page,
 * each new step playing in lockstep with the big screen. Reactions are kept on the device and sent
 * as one batch when the story ends (the room discards votes on your own steps, unseen).
 */
export function StoryFlow({ room }: { room: UseRoom }) {
  const { view } = room;
  const story = view.story!;
  const reactionsOn = votingHasReactions(view.settings.voting);
  const [votes, setVotes] = useState<ReadonlySet<string>>(() => new Set());
  const sent = useRef(false);
  const collecting = isCollecting(view);
  const unmasked = view.unmask?.story === story.index ? view.unmask : null;
  const { count, at } = shownSteps(story);
  const playFrom = usePlayFrom(at, room.serverNow);
  const listEnd = useRef<HTMLDivElement>(null);
  const newest = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!collecting || sent.current || !reactionsOn) return;
    sent.current = true;
    const list = [...votes].map((key) => {
      const [step, reaction] = key.split("|") as [StepId, Reaction];
      return { step, reaction };
    });
    room.storyVotes(story.index, list);
  }, [collecting, reactionsOn, votes, room, story.index]);

  useEffect(() => {
    // A new step: bring it to the top of the screen. The unmask: show the points at the end.
    if (unmasked) listEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    else newest.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [count, unmasked]);

  const toggle = (step: StepId, reaction: Reaction): void => {
    if (sent.current) return;
    const key = `${step}|${reaction}`;
    setVotes((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else {
        next.add(key);
        // One thumb per step: up and down replace each other.
        if (reaction === "up") next.delete(`${step}|down`);
        if (reaction === "down") next.delete(`${step}|up`);
      }
      return next;
    });
  };

  const steps = story.steps.slice(0, count);
  const wait = useWaitBeforeNext(view, room.serverNow);
  const canVote = reactionsOn && !sent.current && view.phase === "reveal";

  return (
    <main className="page game story-page">
      <GameHeader label={`${S.game.storyOf(story.index + 1, story.total)} · ${S.game.stepOf(count, story.steps.length)}`} serverNow={room.serverNow} />
      {reactionsOn && view.phase === "reveal" ? <p className="muted small">{S.game.reactHint}</p> : null}
      <div className="story-list">
        {steps.map((st, i) => (
          <div key={st.id} ref={i === count - 1 ? newest : undefined} className="story-item">
          <StepCard
            step={st}
            current={i === count - 1 && view.phase === "reveal"}
            playFrom={i === count - 1 && view.phase === "reveal" ? playFrom : null}
            author={unmasked ? playerName(view, unmasked.authors[st.id]) : null}
          >
            {unmasked ? <ReactionCounts counts={unmasked.reactions[st.id]} /> : null}
            {reactionsOn && !unmasked ? (
              <ReactRow step={st.id} target={matchTarget(story.steps, i)} votes={votes} disabled={!canVote} onToggle={toggle} />
            ) : null}
          </StepCard>
          </div>
        ))}
        {unmasked ? (
          <section className="task-card" aria-label={S.game.whoDidWhat}>
            <h2 className="card-title">{S.game.whoDidWhat}</h2>
            <PointsList view={view} />
          </section>
        ) : null}
        <div ref={listEnd} />
      </div>
      <footer className="story-foot">
        {collecting ? (
          <div className="stack center-text">
            <p className="waiting">
              <span className="spinner" aria-hidden="true" />
              {S.game.counting}
            </p>
            {view.progress ? <Progress done={view.progress.done} total={view.progress.total} /> : null}
          </div>
        ) : story.canAdvance ? (
          <button type="button" className="btn primary big" disabled={wait > 0} onClick={room.advanceReveal}>
            {wait > 0 ? `${nextLabel(view)} (${wait})` : nextLabel(view)}
          </button>
        ) : (
          <p className="waiting">{pacerLine(view)}</p>
        )}
        <EmojiBar send={room.sendEmoji} />
      </footer>
      <EmojiRain burst={view.emoji} />
    </main>
  );
}

/** 👍 / 👎 on any step, and ✓ Match on a guess that follows a drawing. */
function ReactRow(props: { step: StepId; target: string | null; votes: ReadonlySet<string>; disabled: boolean; onToggle: (step: StepId, r: Reaction) => void }) {
  const { step, target, votes } = props;
  const btn = (r: Reaction, content: string, label: string) => (
    <button
      type="button"
      className={`react-btn ${r}`}
      aria-label={label}
      aria-pressed={votes.has(`${step}|${r}`)}
      disabled={props.disabled}
      onClick={() => props.onToggle(step, r)}
    >
      {content}
    </button>
  );
  return (
    <div className="react-row" role="group" aria-label={S.game.reactHint}>
      {btn("up", "👍", S.game.up)}
      {btn("down", "👎", S.game.down)}
      {target !== null ? btn("match", `✓ ${S.game.match}`, S.game.matchLabel(target)) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ phone: favourite vote */

const votable = (view: RoomView): StoryStep[] =>
  Object.values(view.seenSteps).filter((st) => st.kind !== "prompt" && view.authors[st.id] !== view.you && view.authors[st.id] != null);

export function FavouriteScreen({ room }: { room: UseRoom }) {
  const { view } = room;
  const [picked, setPicked] = useState<StepId | null>(null);
  const { serverNow } = room;
  // The vote's full length, measured once when its deadline arrives (the room doesn't send it separately).
  const totalMs = useMemo(() => (view.deadline === null ? 0 : view.deadline - serverNow()), [view.deadline, serverNow]);
  const options = votable(view);
  return (
    <main className="page game">
      <GameHeader label={S.game.finalVote} title={S.game.favouriteTitle} deadline={view.deadline} totalMs={totalMs} serverNow={room.serverNow} />
      <p className="muted">{S.game.favouriteHint}</p>
      {view.progress ? <Progress done={view.progress.done} total={view.progress.total} /> : null}
      <ul className="fav-grid">
        {options.map((st) => (
          <li key={st.id}>
            <button
              type="button"
              className="fav-option"
              aria-pressed={picked === st.id}
              onClick={() => {
                setPicked(st.id);
                room.favouriteVote(st.id);
              }}
            >
              <StepCard step={st} author={playerName(view, view.authors[st.id])} />
              {picked === st.id ? (
                <span className="fav-picked">
                  <Icon name="check" size={16} /> {S.game.picked}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

/* ------------------------------------------------------------------ results (phone and big screen) */

export function ResultsBoard({ view, big }: { view: RoomView; big?: boolean }) {
  const results = view.results;
  if (!results) {
    return (
      <p className="waiting">
        <span className="spinner" aria-hidden="true" />
        {S.game.counting}
      </p>
    );
  }
  const ranks: number[] = [];
  results.scores.forEach((s, i) => ranks.push(i > 0 && s.points === results.scores[i - 1]!.points ? ranks[i - 1]! : i + 1));
  const top = results.favourites[0];
  const topStep = top ? view.seenSteps[top.step] : undefined;
  const names = (ids: PlayerId[]): string => ids.map((id) => playerName(view, id)).join(" & ");
  return (
    <div className={`results${big ? " big" : ""}`}>
      <section aria-labelledby="scores-title">
        <h2 id="scores-title" className="lbl section-lbl">
          {S.game.scoreboard}
        </h2>
        <ol className="score-list">
          {results.scores.map((s, i) => {
            const player = view.players.find((p) => p.id === s.player);
            return (
              <li key={s.player} className={`score-row${ranks[i] === 1 ? " first" : ""}${s.player === view.you ? " me" : ""}`}>
                <span className="rank">{ranks[i]}</span>
                {player ? <Avatar player={player} size={big ? 48 : 36} /> : null}
                <span className="grow score-name">{playerName(view, s.player)}</span>
                <strong>{S.game.pts(s.points)}</strong>
              </li>
            );
          })}
        </ol>
        {view.settings.voting !== "none" ? <p className="muted small scoring-note">{S.game.scoringNote}</p> : null}
        </section>
      {results.awards.length ? (
        <section aria-labelledby="awards-title">
          <h2 id="awards-title" className="lbl section-lbl">
            {S.game.awardsTitle}
          </h2>
          <ul className="award-list">
            {results.awards.map((a) => (
              <li key={a.award} className="award">
                <span className="lbl">{S.game.awards[a.award]}</span>
                <strong>{names(a.players)}</strong>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {top && topStep ? (
        <section aria-labelledby="fav-title" className="top-fav">
          <h2 id="fav-title" className="lbl section-lbl">
            {`${S.game.topFavourite} · ${S.game.votes(top.votes)}`}
          </h2>
          <StepCard step={topStep} author={playerName(view, view.authors[top.step])} big={big ?? false} />
        </section>
      ) : null}
    </div>
  );
}

export function ResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={S.game.resultsTitle} serverNow={room.serverNow} />
      <ResultsBoard view={view} />
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.playAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <p className="waiting">{playAgainLine(view)}</p>
        )}
        <RuleBookButton game="telephone" />
        <ConfirmButton className="linkish centered" label={<><Icon name="leave" size={16} /> {S.lobby.leave}</>} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
      </footer>
    </main>
  );
}

/* ------------------------------------------------------------------ big screen */

/** The big screen during a story: the newest step large, the chain so far along the bottom; authors once unmasked. */
export function BigStory({ view, serverNow, onAdvance }: { view: RoomView; serverNow: () => number; onAdvance: () => void }) {
  const story = view.story!;
  const { count, at } = shownSteps(story);
  const playFrom = usePlayFrom(at, serverNow);
  const unmasked = view.unmask?.story === story.index ? view.unmask : null;
  const collecting = isCollecting(view);
  const current = story.steps[count - 1]!;
  const canPace = story.canAdvance;
  const wait = useWaitBeforeNext(view, serverNow);
  useAdvanceKeys(canPace && !collecting && wait === 0, onAdvance);

  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{`${S.game.storyOf(story.index + 1, story.total)} · ${S.game.stepOf(count, story.steps.length)}`}</span>
        {collecting ? (
          <span className="big-status">
            <span className="spinner" aria-hidden="true" /> {S.game.counting}
            {view.progress ? ` ${S.game.progress(view.progress.done, view.progress.total)}` : ""}
          </span>
        ) : view.phase === "reveal" && !canPace ? (
          <span className="big-status muted">{pacerLine(view)}</span>
        ) : null}
      </header>
      {canPace ? (
        <div className="host-bar">
          <span className="muted small">{S.game.keyHint}</span>
          <button type="button" className="btn primary big-next" disabled={collecting || wait > 0} onClick={onAdvance}>
            {collecting ? S.game.counting : wait > 0 ? `${nextLabel(view)} (${wait})` : nextLabel(view)}
          </button>
        </div>
      ) : null}
      {unmasked ? (
        <div className="big-unmask">
          <ul className="big-chain">
            {story.steps.map((st) => (
              <li key={st.id}>
                <StepCard step={st} author={playerName(view, unmasked.authors[st.id])}>
                  <ReactionCounts counts={unmasked.reactions[st.id]} />
                </StepCard>
              </li>
            ))}
          </ul>
          <aside className="big-points">
            <h2 className="screen-heading">{S.game.whoDidWhat}</h2>
            <PointsList view={view} />
          </aside>
        </div>
      ) : (
        <div className="big-reveal">
          <StepCard key={current.id} step={current} playFrom={view.phase === "reveal" ? playFrom : null} current big />
          <ol className="big-strip" aria-label="The story so far">
            {story.steps.slice(0, count - 1).map((st) => (
              <li key={st.id}>
                <StepCard step={st} />
              </li>
            ))}
          </ol>
        </div>
      )}
      <EmojiRain burst={view.emoji} />
    </main>
  );
}

/** The big screen during the rounds: what everyone is doing, the timer, and how many are done (never anyone's work). */
export function BigRound({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const totalSec = view.phase === "draw" ? view.settings.drawSeconds : view.phase === "guess" ? view.settings.guessSeconds : view.settings.promptSeconds;
  return (
    <main className="big-game center">
      <div className="big-round">
        <span className="big-label">{S.game.roundOf(view.round + 1, view.totalRounds)}</span>
        <h1 className="big-title">{S.inGame.phase[view.phase]}</h1>
        <Countdown deadline={view.deadline} totalMs={totalSec * 1000} serverNow={serverNow} size={160} />
        {view.progress ? <Progress done={view.progress.done} total={view.progress.total} big /> : null}
      </div>
    </main>
  );
}

export function BigFavourite({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const totalMs = useMemo(() => (view.deadline === null ? 0 : view.deadline - serverNow()), [view.deadline, serverNow]);
  const drawings = Object.values(view.seenSteps).filter((st) => st.kind === "drawing").slice(0, 12);
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{S.game.favouriteTitle}</span>
        <Countdown deadline={view.deadline} totalMs={totalMs} serverNow={serverNow} size={96} />
      </header>
      <h1 className="big-title">{S.game.favouriteWaiting}</h1>
      {view.progress ? <Progress done={view.progress.done} total={view.progress.total} big /> : null}
      <ul className="big-gallery">
        {drawings.map((st) => (
          <li key={st.id}>
            <StepCard step={st} author={playerName(view, view.authors[st.id])} />
          </li>
        ))}
      </ul>
    </main>
  );
}

export function BigResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{S.game.resultsTitle}</h1>
        <RuleBookButton game="telephone" className="btn ghost big-rules" />
        {onPlayAgain ? (
          <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <span className="big-status muted">{playAgainLine(view)}</span>
        )}
      </header>
      <ResultsBoard view={view} big />
    </main>
  );
}

/** Space, Enter or → moves the story on, for a big screen with a keyboard. */
function useAdvanceKeys(active: boolean, onAdvance: () => void): void {
  const cb = useRef(onAdvance);
  cb.current = onAdvance;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || (e.target as HTMLElement | null)?.closest("input,textarea,button,[role=radio]")) return;
      if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        cb.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}
