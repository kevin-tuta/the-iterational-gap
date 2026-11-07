import { useEffect, useRef, useState, type FormEvent } from "react";
import { CODES, CODES_TEAMS, isOneWord, type CodesKind, type CodesTeam, type PlayerId } from "@dtg/protocol";
import { hostOf, isHost, playerName, screenHosts, type CodesView, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader } from "./GameBits.js";
import { EventFlash, type FlashTone } from "./BigFlash.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Cover Names' screens: picking teams, then the table. A spymaster's phone shows what every word is and
 * takes the clue; a guesser's shows the words face down and picks one when it is held for a moment. The
 * big screen shows the table to the room, and never the key until the game is over.
 */

type Setup = NonNullable<CodesView["setup"]>;
type Board = NonNullable<CodesView["board"]>;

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
      <RuleBookButton game="codes" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

/* ------------------------------------------------------------------ teams */

/** One team's list: its spymaster first, then its guessers. */
function TeamList({ view, team, teams, spymaster, big }: { view: RoomView; team: CodesTeam; teams: Setup["teams"]; spymaster: PlayerId | null; big?: boolean }) {
  const members = teams.filter((t) => t.team === team).map((t) => t.player);
  const ordered = [...members.filter((p) => p === spymaster), ...members.filter((p) => p !== spymaster)];
  return (
    <section className={`cn-team ${team}${big ? " big" : ""}`} aria-label={S.codes.teamName[team]}>
      <h2 className="cn-team-name">{S.codes.teamName[team]}</h2>
      <ul className="cn-members">
        {ordered.map((p) => (
          <li key={p} className={p === view.you ? "me" : ""}>
            <Face view={view} id={p} size={big ? 40 : 28} />
            <span className="grow score-name">{playerName(view, p)}</span>
            {p === spymaster ? <span className="tag">{S.codes.spymaster}</span> : null}
          </li>
        ))}
        {spymaster === null ? <li className="muted small">{S.codes.noSpymaster}</li> : null}
      </ul>
    </section>
  );
}

const waitBeginLine = (view: RoomView): string => (screenHosts(view) ? S.codes.waitBeginScreen : S.codes.waitBegin(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function CodesTeamsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const s = view.codes?.setup;
  if (!s) return <main className="page game" />;
  const mine = s.teams.find((t) => t.player === view.you)?.team ?? null;
  const spy = mine !== null && s.spymasters[mine] === view.you;
  return (
    <main className="page game">
      <GameHeader label={S.codes.title} title={S.codes.teamsTitle} serverNow={room.serverNow} />
      <p className="muted">{S.codes.teamsHint}</p>
      <div className="cn-teams">
        {CODES_TEAMS.map((t) => (
          <TeamList key={t} view={view} team={t} teams={s.teams} spymaster={s.spymasters[t]} />
        ))}
      </div>
      {mine === null ? (
        <p className="muted center-text">{S.codes.watching}</p>
      ) : (
        <div className="cn-setup-actions">
          <button type="button" className={`btn ghost cn-join ${mine === "red" ? "blue" : "red"}`} onClick={() => room.codesTeam(mine === "red" ? "blue" : "red")}>
            {S.codes.join(S.codes.team[mine === "red" ? "blue" : "red"])}
          </button>
          <button type="button" className="btn ghost" aria-pressed={spy} onClick={() => room.codesSpymaster(!spy)}>
            {spy ? S.codes.stepDown : S.codes.beSpymaster}
          </button>
        </div>
      )}
      {s.canBegin ? null : <p className="muted small center-text">{S.codes.needs}</p>}
      <footer className="story-foot">
        {isHost(view) ? (
          <div className="row">
            <button type="button" className="btn ghost" onClick={room.codesShuffle}>
              {S.codes.shuffle}
            </button>
            <button type="button" className="btn primary big grow" disabled={!s.canBegin} onClick={room.codesBegin}>
              {S.codes.begin}
            </button>
          </div>
        ) : (
          <p className="waiting">{waitBeginLine(view)}</p>
        )}
      </footer>
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

export function BigCodesTeams({ view, onShuffle, onBegin }: { view: RoomView; onShuffle: (() => void) | null; onBegin: (() => void) | null }) {
  const s = view.codes?.setup;
  if (!s) return <main className="big-game" />;
  return (
    <main className="big-game cn-big">
      <header className="big-head">
        <span className="big-label">{S.codes.title}</span>
        {onBegin && onShuffle ? (
          <div className="row">
            <button type="button" className="btn ghost big-next" onClick={onShuffle}>
              {S.codes.shuffle}
            </button>
            <button type="button" className="btn primary big-next" disabled={!s.canBegin} onClick={onBegin}>
              {S.codes.begin}
            </button>
          </div>
        ) : (
          <span className="big-status muted">{waitBeginLine(view)}</span>
        )}
      </header>
      <h1 className="big-title">{S.codes.teamsTitle}</h1>
      <p className="big-status muted">{s.canBegin ? S.codes.teamsHint : S.codes.needs}</p>
      <div className="cn-teams big">
        {CODES_TEAMS.map((t) => (
          <TeamList key={t} view={view} team={t} teams={s.teams} spymaster={s.spymasters[t]} big />
        ))}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ the table */

const wordAt = (b: Board, card: number | null): string => (card === null ? "" : (b.words[card] ?? "")).toUpperCase();

/** What just happened, in a line. */
function eventLine(view: RoomView, b: Board): string | null {
  const e = b.last;
  if (!e) return null;
  const team = S.codes.teamName[e.team];
  if (e.kind === "clue") return b.clue ? S.codes.events.clue(playerName(view, e.by), b.clue.word.toUpperCase(), b.clue.count) : null;
  if (e.kind === "guess") return S.codes.events.guess(playerName(view, e.by), wordAt(b, e.card), e.result ? S.codes.kinds[e.result] : "");
  return e.kind === "pass" ? S.codes.events.pass(team) : S.codes.events.timeout(team);
}

const codesTone = (b: Board): FlashTone => {
  const e = b.last;
  if (e?.kind !== "guess") return "info";
  return e.result === e.team ? "good" : "bad";
};

/** Whose turn it is and what they are doing, as the headline. */
function statusLine(view: RoomView, b: Board): string {
  if (b.over) return S.codes.won(S.codes.teamName[b.over.winner]);
  const team = S.codes.teamName[b.turn];
  return b.stage === "clue" ? S.codes.waitClue(team, playerName(view, b.spymasters[b.turn])) : S.codes.guessing(team);
}

/**
 * A word on the table. Face up it shows what it was. Face down it is plain, unless this device has the
 * key, which tints it. With `onPick` it is picked by holding it for a moment (or, from a keyboard, by
 * pressing it twice): a stray tap does nothing.
 */
function WordCard({ word, shown, secret, onPick }: { word: string; shown: CodesKind | null; secret: CodesKind | null; onPick: (() => void) | null }) {
  const [holding, setHolding] = useState(false);
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const stop = (): void => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  useEffect(() => stop, []);
  const cls = `cn-card${shown ? ` up ${shown}` : ""}${!shown && secret ? ` key ${secret}` : ""}${holding ? " holding" : ""}${armed ? " armed" : ""}`;
  const label = shown ? `${word}: ${S.codes.kinds[shown]}` : secret ? `${word}: ${S.codes.kinds[secret]}` : word;
  if (!onPick || shown) {
    return (
      <div className={cls} role="img" aria-label={label}>
        <span className="cn-word">{word}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={cls}
      aria-label={armed ? S.codes.confirmPick(word) : S.codes.pick(word)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        setHolding(true);
        timer.current = setTimeout(() => {
          stop();
          pick.current?.();
        }, CODES.holdMs);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      // No pointer was held (a keyboard, a screen reader): the first press arms it, the second picks.
      onClick={(e) => {
        if (e.detail !== 0) return;
        if (armed) pick.current?.();
        setArmed(!armed);
      }}
      onBlur={() => setArmed(false)}
    >
      <span className="cn-word">{word}</span>
    </button>
  );
}

function Grid({ b, withKey, onPick, big }: { b: Board; withKey: boolean; onPick: ((card: number) => void) | null; big?: boolean }) {
  return (
    <div className={`cn-grid${big ? " big" : ""}${b.over ? " over" : ""}`}>
      {b.words.map((w, i) => (
        <WordCard key={i} word={w} shown={b.shown[i] ?? null} secret={withKey || b.over ? (b.key?.[i] ?? null) : null} onPick={onPick && !b.shown[i] ? () => onPick(i) : null} />
      ))}
    </div>
  );
}

/** The two teams' counts of words still to find, with the team whose turn it is marked. */
function Tally({ b, big }: { b: Board; big?: boolean }) {
  return (
    <div className={`cn-tally${big ? " big" : ""}`}>
      {CODES_TEAMS.map((t) => (
        <span key={t} className={`cn-count ${t}${!b.over && b.turn === t ? " turn" : ""}`}>
          <strong>{b.left[t]}</strong> {S.codes.team[t]}
        </span>
      ))}
    </div>
  );
}

function ClueForm({ b, onClue }: { b: Board; onClue: (word: string, count: number) => void }) {
  const [word, setWord] = useState("");
  const [count, setCount] = useState(1);
  const clean = word.trim();
  const onTable = b.words.some((w, i) => !b.shown[i] && w.toLowerCase() === clean.toLowerCase());
  const ok = clean !== "" && isOneWord(clean) && !onTable;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (ok) onClue(clean, count);
  };
  return (
    <form className="task-card cn-clue-form" onSubmit={submit}>
      <div className="cn-clue-row">
        <input className="input" value={word} maxLength={CODES.clueMax} placeholder={S.codes.cluePlaceholder} aria-label={S.codes.clueLabel} autoComplete="off" autoCapitalize="none" enterKeyHint="send" onChange={(e) => setWord(e.target.value)} />
        <select className="input cn-count-pick" value={count} aria-label={S.codes.countLabel} onChange={(e) => setCount(Number(e.target.value))}>
          {Array.from({ length: CODES.maxCount }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn primary" disabled={!ok}>
        {S.codes.giveClue}
      </button>
    </form>
  );
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

/** The table on a phone, for a spymaster, a guesser or someone watching; and, once the game is over, the result. */
export function CodesScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const b = view.codes?.board;
  if (!b) return <main className="page game" />;
  const you = view.you;
  const mine = b.teams.find((t) => t.player === you)?.team ?? null;
  const spy = mine !== null && b.spymasters[mine] === you;
  const myTurn = !b.over && mine === b.turn;
  const guessing = myTurn && !spy && b.stage === "guess";
  const cluing = myTurn && spy && b.stage === "clue";
  const title = b.over ? (mine === null ? statusLine(view, b) : mine === b.over.winner ? S.codes.youWon : S.codes.youLost) : cluing ? S.codes.yourClue : guessing ? S.codes.yourGuess : statusLine(view, b);

  return (
    <main className={`page game cn-page${mine ? ` side-${mine}` : ""}`}>
      <GameHeader
        label={mine ? S.codes.youAre(S.codes.team[mine], spy) : S.codes.watching}
        title={title}
        {...(b.deadline !== null && !b.over ? { deadline: b.deadline, totalMs: view.settings.codesTurnSeconds * 1000 } : {})}
        serverNow={room.serverNow}
      />
      <Tally b={b} />
      {b.over ? <p className="muted center-text">{S.codes.reason[b.over.reason]}</p> : null}
      {b.clue && !b.over ? (
        <p className={`cn-clue ${b.turn}`} aria-live="polite">
          {S.codes.clueLine(b.clue.word.toUpperCase(), b.clue.count)}
        </p>
      ) : null}
      <Grid b={b} withKey={spy} onPick={guessing ? room.codesGuess : null} />
      {b.over ? null : cluing ? (
        <ClueForm b={b} onClue={room.codesClue} />
      ) : guessing ? (
        <div className="cn-actions">
          <p className="muted small center-text">{S.codes.holdHint(b.picksLeft)}</p>
          <button type="button" className="btn ghost" disabled={b.picksMade === 0} onClick={room.codesPass}>
            {S.codes.endTurn}
          </button>
        </div>
      ) : (
        <p className="muted small center-text" role="status">
          {myTurn && spy ? S.codes.spyWait : (eventLine(view, b) ?? "")}
        </p>
      )}
      {b.over ? (
        <footer className="story-foot">
          {isHost(view) ? (
            <button type="button" className="btn primary big" onClick={room.playAgain}>
              {S.game.playAgain}
            </button>
          ) : (
            <p className="waiting">{playAgainLine(view)}</p>
          )}
        </footer>
      ) : null}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/** The big screen: the table for the room, the clue, and whose turn it is. The key shows only when the game is over. */
export function BigCodes({ view, serverNow, onPlayAgain }: { view: RoomView; serverNow: () => number; onPlayAgain: (() => void) | null }) {
  const b = view.codes?.board;
  if (!b) return <main className="big-game" />;
  return (
    <main className={`big-game cn-big turn-${b.over ? b.over.winner : b.turn}`}>
      <header className="big-head">
        <Tally b={b} big />
        {b.over ? (
          onPlayAgain ? (
            <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
              {S.game.playAgain}
            </button>
          ) : (
            <span className="big-status muted">{playAgainLine(view)}</span>
          )
        ) : b.deadline !== null ? (
          <Countdown deadline={b.deadline} totalMs={view.settings.codesTurnSeconds * 1000} serverNow={serverNow} size={84} />
        ) : null}
      </header>
      <div className="cn-big-status">
        <h1 className={`cn-headline ${b.over ? b.over.winner : b.turn}`}>{statusLine(view, b)}</h1>
        {b.over ? (
          <p className="big-status muted">{S.codes.reason[b.over.reason]}</p>
        ) : b.clue ? (
          <p className={`cn-clue big ${b.turn}`} aria-live="polite">
            {S.codes.clueLine(b.clue.word.toUpperCase(), b.clue.count)}
          </p>
        ) : null}
      </div>
      <EventFlash id={b.last && b.last.kind !== "clue" ? b.last.id : null} text={eventLine(view, b)} tone={codesTone(b)} />
      <Grid b={b} withKey={false} onPick={null} big />
      <p className="big-status muted cn-big-event" role="status">
        {b.last?.kind === "clue" ? "" : (eventLine(view, b) ?? "")}
      </p>
    </main>
  );
}
