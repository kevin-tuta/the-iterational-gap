import { useEffect, useState, type FormEvent } from "react";
import { PROBE, PROBE_DOT, probeCards, probeRackProblem, probeSlotValue, type PlayerId, type ProbeEvent, type ScoreLine } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { EventFlash, type FlashTone } from "./BigFlash.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Letter Probe's screens. Everyone sees every rack as it stands (face-down cards as backs with their
 * values), their own included: a phone never shows its owner's word. On your turn you pick an opponent and a letter.
 */

type State = NonNullable<NonNullable<RoomView["probe"]>["state"]>;
type Results = NonNullable<NonNullable<RoomView["probe"]>["results"]>;

/** The keys, laid out as on a keyboard. */
const KEY_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map((row) => row.split(""));
const show = (card: string): string => (card === PROBE_DOT ? S.probe.dot : card);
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
      <RuleBookButton game="probe" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

/**
 * A rack of cards. `cards` holds what everyone can see (null = face down). A player's own face-down cards
 * look like anyone else's, so their word can't be read off their screen. `pick` makes some slots tappable.
 */
function Rack(props: { cards: readonly (string | null)[]; big?: boolean; pick?: { slots: readonly number[]; onPick: (slot: number) => void } }) {
  return (
    <ol className={`pr-rack${props.big ? " big" : ""}`}>
      {props.cards.map((card, i) => {
        const pickable = props.pick?.slots.includes(i) ?? false;
        const face = (
          <>
            <span className="pr-face">{card !== null ? show(card) : ""}</span>
            <span className="pr-value">{probeSlotValue(i)}</span>
          </>
        );
        const cls = `pr-card${card !== null ? " up" : ""}${pickable ? " pick" : ""}`;
        return (
          <li key={i}>
            {pickable ? (
              <button type="button" className={cls} onClick={() => props.pick!.onPick(i)}>
                {face}
              </button>
            ) : (
              <span className={cls} role="img" aria-label={card !== null ? show(card) : S.probe.card(probeSlotValue(i))}>
                {face}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function eventLine(view: RoomView, e: ProbeEvent | null): string | null {
  if (!e) return null;
  const by = playerName(view, e.by);
  const target = playerName(view, e.target);
  const text = e.text === null ? "" : e.text === PROBE_DOT ? "a dot" : e.text;
  switch (e.kind) {
    case "hit":
      return S.probe.events.hit(by, target, text, e.points);
    case "miss":
      return S.probe.events.miss(by, target, text);
    case "dotMiss":
      return S.probe.events.dotMiss(by, target, e.points);
    case "guessRight":
      return S.probe.events.guessRight(by, target, text, e.points);
    case "guessWrong":
      return S.probe.events.guessWrong(by, target, text, e.points);
    case "timeout":
      return S.probe.events.timeout(by);
    case "left":
      return S.probe.events.left(by);
    case "final":
      return S.probe.events.final(by, PROBE.finalTurns);
  }
}

const hiddenCount = (cards: readonly (string | null)[]): number => cards.filter((c) => c === null).length;

/* ------------------------------------------------------------------ choosing a word */

export function ProbeWordsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const setup = view.probe?.setup;
  const inGame = !!setup && view.you !== null && setup.players.includes(view.you);
  return (
    <main className="page game">
      <GameHeader label={S.games.names.probe} title={inGame ? S.probe.chooseTitle : undefined} deadline={view.deadline} totalMs={PROBE.wordSeconds * 1000} serverNow={room.serverNow} />
      {setup && inGame ? <WordSetup key={setup.mine ? `${setup.mine.word}/${setup.mine.before}/${setup.mine.after}` : ""} set={setup.mine !== null} failed={view.noticeSeq} onSet={room.probeWord} /> : <p className="muted">{S.probe.watchingSetup}</p>}
      {setup ? <Progress done={setup.ready.length} total={setup.players.length} /> : null}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/** Choosing a word. Once it is set it is put out of sight, so it can't be read off the screen while the others choose. */
function WordSetup(props: { set: boolean; failed: number; onSet: (word: string, before: number, after: number) => void }) {
  const [changing, setChanging] = useState(false);
  if (!props.set || changing) return <WordForm changing={props.set} failed={props.failed} onSet={props.onSet} />;
  return (
    <div className="wait-body">
      <div className="wait-badge done" aria-hidden="true">
        <Icon name="check" size={40} />
      </div>
      <h1 className="message-title">{S.probe.wordSet}</h1>
      <p className="muted">{S.probe.wordSetHint}</p>
      <button type="button" className="btn ghost" onClick={() => setChanging(true)}>
        {S.probe.changeWord}
      </button>
    </div>
  );
}

/** The word, the dots before and after it, and the rack they make. It always starts empty: a word already set is never shown again. */
function WordForm(props: { changing: boolean; failed: number; onSet: (word: string, before: number, after: number) => void }) {
  const [word, setWord] = useState("");
  const [before, setBefore] = useState(0);
  const [after, setAfter] = useState(0);
  const [sent, setSent] = useState(false);
  // The room turns a word away (not in the word list, say) with a notice: let the player try another.
  useEffect(() => setSent(false), [props.failed]);
  const problem = probeRackProblem(word, before, after);
  const room = PROBE.slots - word.length - before - after;
  const dotsLeft = PROBE.maxDots - before - after;

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (problem || sent) return;
    setSent(true);
    props.onSet(word, before, after);
  };
  const dots = (label: string, value: number, set: (n: number) => void) => (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <div className="stepper-ctl">
        <button type="button" className="icon-btn ring-btn" aria-label={S.probe.fewer(label)} disabled={value <= 0} onClick={() => set(value - 1)}>
          <Icon name="minus" />
        </button>
        <output className="stepper-value" aria-live="polite">
          {value}
        </output>
        <button type="button" className="icon-btn ring-btn" aria-label={S.probe.more(label)} disabled={dotsLeft <= 0 || room <= 0} onClick={() => set(value + 1)}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );

  return (
    <form className="task-card" onSubmit={submit}>
      <p className="muted">{S.probe.chooseHint(PROBE.minWord, PROBE.maxWord)}</p>
      <label className="lbl" htmlFor="probe-word">
        {S.probe.wordLabel}
      </label>
      <input
        id="probe-word"
        className="input pr-word"
        value={word}
        maxLength={PROBE.maxWord}
        placeholder={S.probe.wordPlaceholder}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        onChange={(e) => setWord(e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase())}
      />
      {dots(S.probe.dotsBefore, before, setBefore)}
      {dots(S.probe.dotsAfter, after, setAfter)}
      <p className="muted small">{S.probe.dotsHint(PROBE.maxDots, PROBE.slots)}</p>
      <span className="lbl">{S.probe.preview}</span>
      <Rack cards={probeCards(word, Math.max(0, before), Math.max(0, after))} />
      {word !== "" && problem ? <p className="error small">{S.probe.problems[problem]}</p> : null}
      <button type="submit" className="btn primary" disabled={problem !== null || sent}>
        {props.changing ? S.probe.changeWord : S.probe.setWord}
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ play */

/** Each player's rack with their name, score and where they stand, in turn order. */
function Racks(props: { view: RoomView; st: State; big?: boolean; target?: PlayerId | null; onTarget?: ((p: PlayerId) => void) | null; pick?: { slots: readonly number[]; onPick: (slot: number) => void } | null }) {
  const { view, st } = props;
  const score = (p: PlayerId): number => st.scores.find((s) => s.player === p)?.points ?? 0;
  const left = (p: PlayerId): number | null => st.final?.left.find((l) => l.player === p)?.turns ?? null;
  return (
    <ul className={`pr-racks${props.big ? " big" : ""}`}>
      {st.racks.map((r) => {
        const me = r.player === view.you;
        const out = hiddenCount(r.cards) === 0;
        const canPick = !!props.onTarget && !me && !out;
        const turns = left(r.player);
        return (
          <li key={r.player} className={`pr-player${st.turn === r.player ? " turn" : ""}${props.target === r.player ? " target" : ""}`}>
            <div className="pr-who">
              <Face view={view} id={r.player} size={props.big ? 44 : 28} />
              <span className="pr-name">{playerName(view, r.player)}</span>
              {me ? <span className="tag you">{S.probe.you}</span> : null}
              {st.final?.survivor === r.player ? <span className="tag host">{S.probe.survivor}</span> : out ? <span className="tag">{S.probe.wordOut}</span> : null}
              {turns !== null ? <span className="tag">{S.probe.turnsLeft(turns)}</span> : null}
              <span className="grow" />
              <strong className="pr-score">{S.game.pts(score(r.player))}</strong>
              {canPick ? (
                <button type="button" className={`btn compact ${props.target === r.player ? "primary" : "ghost"}`} aria-pressed={props.target === r.player} aria-label={S.probe.pickTarget(playerName(view, r.player))} onClick={() => props.onTarget!(r.player)}>
                  {S.probe.askWho}
                </button>
              ) : null}
            </div>
            <Rack cards={r.cards} big={props.big ?? false} {...(me && props.pick ? { pick: props.pick } : {})} />
          </li>
        );
      })}
    </ul>
  );
}

function headline(view: RoomView, st: State): string {
  if (st.pending) return st.pending.target === view.you ? S.probe.chooseCard(playerName(view, st.pending.asker), show(st.pending.letter)) : S.probe.choosing(playerName(view, st.pending.target));
  if (st.turn === null) return S.games.names.probe;
  return st.turn === view.you ? S.probe.yourTurn : S.probe.turnOf(playerName(view, st.turn));
}

export function ProbeScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const st = view.probe?.state;
  const own = view.probe?.rack ?? null;
  const [target, setTarget] = useState<PlayerId | null>(null);
  const [guessing, setGuessing] = useState(false);
  if (!st) return <main className="page game" />;
  const me = view.you;
  const inGame = me !== null && st.players.includes(me);
  const myTurn = st.turn === me && !st.pending;
  const open = st.racks.filter((r) => r.player !== me && hiddenCount(r.cards) > 0).map((r) => r.player);
  // The player being asked: the one tapped, while they still have cards face down; otherwise the first who has.
  const asking = target !== null && open.includes(target) ? target : (open[0] ?? null);
  const choosing = st.pending?.target === me && own ? own.flatMap((c, i) => (c === st.pending!.letter && st.racks.find((r) => r.player === me)?.cards[i] === null ? [i] : [])) : [];
  // With the host's setting on: what the player being asked has already said no to.
  const out = new Set(st.ruledOut?.find((r) => r.player === asking)?.letters ?? []);
  const guessable = st.racks.filter((r) => r.player !== me && hiddenCount(r.cards) >= PROBE.guessMinHidden).map((r) => r.player);

  return (
    <main className="page game">
      <GameHeader label={st.final ? `${S.games.names.probe} · ${S.probe.lastTurns}` : S.games.names.probe} title={headline(view, st)} deadline={st.deadline} totalMs={(st.pending ? PROBE.chooseSeconds : PROBE.turnSeconds) * 1000} serverNow={room.serverNow} />
      <p className="pr-event" role="status" aria-live="polite">
        {eventLine(view, st.last) ?? (inGame ? S.probe.askHint : S.probe.watching)}
      </p>
      <Racks view={view} st={st} target={myTurn ? asking : null} onTarget={myTurn ? setTarget : null} pick={choosing.length > 0 ? { slots: choosing, onPick: room.probeExpose } : null} />

      {myTurn && asking ? (
        <section className="pr-keys" aria-label={S.probe.pickTarget(playerName(view, asking))}>
          <p className="lbl">{S.probe.pickTarget(playerName(view, asking))}</p>
          <div className="pr-keyboard">
            {/* A letter this player has said no to keeps its place, struck off, so the keys never move under a thumb. */}
            {KEY_ROWS.map((row) => (
              <div key={row[0]} className="pr-key-row">
                {row.map((l) =>
                  out.has(l) ? (
                    <span key={l} className="pr-key gone" role="img" aria-label={S.probe.ruledOut(l)}>
                      {l}
                    </span>
                  ) : (
                    <button key={l} type="button" className="pr-key" aria-label={S.probe.askFor(l)} onClick={() => room.probeAsk(asking, l)}>
                      {l}
                    </button>
                  ),
                )}
              </div>
            ))}
            {/* A dot that isn't there costs points, so it takes a second tap. */}
            {out.has(PROBE_DOT) ? (
              <span className="pr-key pr-key-dot gone" role="img" aria-label={S.probe.ruledOut(S.probe.askDot)}>
                {`${S.probe.dot} ${S.probe.askDot}`}
              </span>
            ) : (
              <ConfirmButton className="pr-key pr-key-dot" label={`${S.probe.dot} ${S.probe.askDot}`} armedLabel={S.probe.askDotConfirm} onConfirm={() => room.probeAsk(asking, PROBE_DOT)} />
            )}
          </div>
        </section>
      ) : null}

      {inGame ? (
        guessing ? (
          <GuessForm view={view} targets={guessable} onGuess={room.probeGuess} onClose={() => setGuessing(false)} />
        ) : (
          <button type="button" className="btn ghost" disabled={guessable.length === 0} title={guessable.length === 0 ? S.probe.guessNone(PROBE.guessMinHidden) : undefined} onClick={() => setGuessing(true)}>
            {S.probe.guessOpen}
          </button>
        )
      ) : null}
      {inGame && !myTurn ? <p className="muted small center-text">{S.probe.waitHint}</p> : null}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/** A guess at someone's whole word: whose, and the word. */
function GuessForm(props: { view: RoomView; targets: PlayerId[]; onGuess: (target: PlayerId, word: string) => void; onClose: () => void }) {
  const [who, setWho] = useState<PlayerId | null>(null);
  const [word, setWord] = useState("");
  const target = who !== null && props.targets.includes(who) ? who : (props.targets[0] ?? null);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!target || word.length < PROBE.minWord) return;
    props.onGuess(target, word);
    props.onClose();
  };
  return (
    <form className="task-card" onSubmit={submit}>
      {target === null ? <p className="muted small">{S.probe.guessNone(PROBE.guessMinHidden)}</p> : null}
      <fieldset className="field">
        <legend className="lbl">{S.probe.guessWhose}</legend>
        <div className="segmented" role="radiogroup" aria-label={S.probe.guessWhose}>
          {props.targets.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={target === p} className="seg-opt" onClick={() => setWho(p)}>
              {playerName(props.view, p)}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="lbl" htmlFor="probe-guess">
        {S.probe.guessLabel}
      </label>
      <input id="probe-guess" className="input pr-word" value={word} maxLength={PROBE.maxWord} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoFocus onChange={(e) => setWord(e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase())} />
      <button type="submit" className="btn primary" disabled={!target || word.length < PROBE.minWord}>
        {S.probe.guessSend(PROBE.points.wordRight, PROBE.points.wordWrong)}
      </button>
      <button type="button" className="linkish centered" onClick={props.onClose}>
        {S.probe.guessClose}
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ results */

function ScoreList({ view, scores, big }: { view: RoomView; scores: readonly ScoreLine[]; big?: boolean }) {
  const ranks: number[] = [];
  scores.forEach((s, i) => ranks.push(i > 0 && s.points === scores[i - 1]!.points ? ranks[i - 1]! : i + 1));
  return (
    <ol className="score-list">
      {scores.map((s, i) => (
        <li key={s.player} className={`score-row${ranks[i] === 1 ? " first" : ""}${s.player === view.you ? " me" : ""}`}>
          <span className="rank">{ranks[i]}</span>
          <Face view={view} id={s.player} size={big ? 48 : 36} />
          <span className="grow score-name">{playerName(view, s.player)}</span>
          <strong>{S.game.pts(s.points)}</strong>
        </li>
      ))}
    </ol>
  );
}

function finalHeadline(view: RoomView, results: Results): string {
  const top = results.scores[0]?.points;
  if (top === undefined) return S.game.resultsTitle;
  return S.probe.winner(results.scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

function FinalBody({ view, results, big }: { view: RoomView; results: Results; big?: boolean }) {
  return (
    <div className={`results imp-results${big ? " big" : ""}`}>
      <section aria-labelledby="pr-scores-title">
        <h2 id="pr-scores-title" className="lbl section-lbl">
          {S.game.scoreboard}
        </h2>
        <ScoreList view={view} scores={results.scores} big={big ?? false} />
        {results.survivor ? <p className="imp-earned">{S.probe.survivorLine(playerName(view, results.survivor.player), results.survivor.points)}</p> : null}
        <p className="muted small scoring-note">{S.probe.scoringNote}</p>
      </section>
      <section aria-labelledby="pr-words-title">
        <h2 id="pr-words-title" className="lbl section-lbl">
          {S.probe.wordsTitle}
        </h2>
        <ul className={`pr-racks${big ? " big" : ""}`}>
          {results.racks.map((r) => (
            <li key={r.player} className="pr-player">
              <div className="pr-who">
                <Face view={view} id={r.player} size={big ? 44 : 28} />
                <span className="pr-name">{playerName(view, r.player)}</span>
              </div>
              <Rack cards={r.cards} big={big ?? false} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function ProbeResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const results = view.probe?.results;
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={results ? finalHeadline(view, results) : S.game.resultsTitle} serverNow={room.serverNow} />
      {results ? <FinalBody view={view} results={results} /> : null}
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

export function BigProbeWords({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const setup = view.probe?.setup;
  return (
    <main className="big-game center">
      <header className="big-head">
        <span className="big-label">{S.games.names.probe}</span>
        <Countdown deadline={view.deadline} totalMs={PROBE.wordSeconds * 1000} serverNow={serverNow} size={96} />
      </header>
      <h1 className="big-title">{S.probe.bigChoosing}</h1>
      {setup ? (
        <>
          <ul className="imp-big-players">
            {setup.players.map((p) => (
              <li key={p} className={`imp-big-player${setup.ready.includes(p) ? " done" : ""}`}>
                <Face view={view} id={p} size={56} />
                <span className="imp-big-name">{playerName(view, p)}</span>
                {setup.ready.includes(p) ? <Icon name="check" size={24} /> : <span className="spinner" aria-hidden="true" />}
              </li>
            ))}
          </ul>
          <Progress done={setup.ready.length} total={setup.players.length} big />
        </>
      ) : null}
    </main>
  );
}

/** The big screen during play: every rack as it stands, the scores, whose turn it is and what just happened. */
export function BigProbe({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const st = view.probe?.state;
  if (!st) return <main className="big-game" />;
  return (
    <main className="big-game">
      <header className="big-head">
        <span className="big-label">{st.final ? `${S.games.names.probe} · ${S.probe.lastTurns}` : S.games.names.probe}</span>
        <Countdown deadline={st.deadline} totalMs={(st.pending ? PROBE.chooseSeconds : PROBE.turnSeconds) * 1000} serverNow={serverNow} size={96} />
      </header>
      <h1 className="big-title pr-big-title">{headline(view, st)}</h1>
      <p className="big-status" role="status" aria-live="polite">
        {eventLine(view, st.last) ?? S.probe.askHint}
      </p>
      <EventFlash id={st.last?.id ?? null} text={eventLine(view, st.last)} tone={probeTone(st.last)} />
      <Racks view={view} st={st} big />
    </main>
  );
}

const probeTone = (e: ProbeEvent | null): FlashTone => (e?.kind === "hit" || e?.kind === "guessRight" ? "good" : e?.kind === "miss" || e?.kind === "dotMiss" || e?.kind === "guessWrong" ? "bad" : "info");

export function BigProbeResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const results = view.probe?.results;
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{results ? finalHeadline(view, results) : S.game.resultsTitle}</h1>
        <RuleBookButton game="probe" className="btn ghost big-rules" />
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
