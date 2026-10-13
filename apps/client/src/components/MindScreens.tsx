import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { MindEvent, PlayerId } from "@dtg/protocol";
import { useTimeLeft } from "../game-hooks.js";
import { hostOf, isHost, playerName, screenHosts, type MindView, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { GameHeader } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * In Sync's screens. A phone shows its own hand and plays its lowest card with a tap. The big screen is
 * the table: the cards just thrown down, the lives and stars, and who was caught holding a lower card.
 */

type Table = NonNullable<MindView["state"]>;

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
      <RuleBookButton game="mind" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

/** Lives as little heart cards and stars as stars; `lost` shows one more life, falling away. */
function Stock({ lives, stars, lost, big }: { lives: number; stars: number; lost?: boolean; big?: boolean }) {
  return (
    <div className={`md-stock${big ? " big" : ""}`}>
      <span className="md-lives" role="img" aria-label={S.mind.lives(lives)}>
        {Array.from({ length: lives }, (_, i) => (
          <i key={i} className="md-life">
            ♥
          </i>
        ))}
        {lost ? (
          <i key="lost" className="md-life gone">
            ♥
          </i>
        ) : null}
      </span>
      <span className="md-stars" role="img" aria-label={S.mind.stars(stars)}>
        {Array.from({ length: stars }, (_, i) => (
          <i key={i} className="md-star">
            ★
          </i>
        ))}
      </span>
    </div>
  );
}

const cardList = (cards: readonly number[]): string => (cards.length <= 1 ? String(cards[0] ?? "") : `${cards.slice(0, -1).join(", ")} and ${cards[cards.length - 1]}`);

/** Whether the last thing that happened is still worth a banner: a mistake or a star, while play is stopped or just after. */
function useFreshEvent(table: Table | null | undefined, serverNow: () => number): { event: MindEvent | null; pauseLeft: number } {
  const left = useTimeLeft(table ? table.pausedUntil : null, serverNow) ?? 0;
  const event = table?.last ?? null;
  // A star doesn't stop play, so it shows by its age instead.
  const age = event ? serverNow() - event.at : Number.POSITIVE_INFINITY;
  const fresh = event !== null && ((event.kind === "mistake" && left > 0) || ((event.kind === "star" || event.kind === "left") && age < 4500));
  return { event: fresh ? event : null, pauseLeft: left };
}

/* ------------------------------------------------------------------ playing: a phone */

export function MindScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const m = view.mind;
  const table = m?.state;
  const hand = m?.hand && table && m.hand.level === table.level ? m.hand.cards : null;
  // The card just tapped: it leaves the hand at once, and comes back only if the room says it is still held.
  const [going, setGoing] = useState<{ card: number; event: number } | null>(null);
  const { event, pauseLeft } = useFreshEvent(table, room.serverNow);
  const level = table?.level ?? 0;

  // A fresh check of this device's clock at each level: taps are timed by it.
  const resync = room.resyncClock;
  useEffect(() => {
    if (level > 0) resync();
  }, [level, resync]);

  // A mistake buzzes the phone, and harder if it caught you.
  const you = view.you;
  const lastId = table?.last?.id ?? 0;
  const buzzed = useRef(0);
  useEffect(() => {
    const e = table?.last;
    if (!e || e.kind !== "mistake" || buzzed.current === e.id) return;
    buzzed.current = e.id;
    const mine = e.by === you || e.caught.some((c) => c.player === you);
    try {
      navigator.vibrate?.(mine ? [120, 60, 120, 60, 200] : [80, 60, 80]);
    } catch {
      // Not every phone can buzz.
    }
  }, [lastId, table, you]);

  if (!table) return <main className="page game" />;
  const playing = you !== null && table.players.some((p) => p.player === you);
  const paused = pauseLeft > 0;
  // What happened since the tap settles it: the card went down, or something else did and it is back in hand.
  const sending = going !== null && hand !== null && hand.includes(going.card) && going.event === lastId && !paused;
  const shown = hand === null ? [] : sending ? hand.filter((c) => c !== going!.card) : hand;
  const lowest = shown[0];
  const top = table.pile[table.pile.length - 1] ?? null;
  const holding = table.players.filter((p) => p.cards > 0).length;
  const voted = you !== null && table.starVotes.includes(you);

  const play = (): void => {
    if (lowest === undefined || paused || sending) return;
    setGoing({ card: lowest, event: lastId });
    room.mindPlay(table.level);
  };

  return (
    <main className="page game md-page">
      <GameHeader label={S.mind.levelOf(table.level, table.levels)} serverNow={room.serverNow} />
      <Stock lives={table.lives} stars={table.stars} lost={event?.kind === "mistake"} />

      <section className="md-top" aria-live="polite">
        <span className="lbl">{S.mind.pileTop}</span>
        {top ? (
          <>
            <span className="md-card on-pile" key={top.card}>
              {top.card}
            </span>
            <span className="muted small">{S.mind.playedBy(playerName(view, top.player))}</span>
          </>
        ) : (
          <span className="md-card empty">{S.mind.pileEmpty}</span>
        )}
      </section>

      {event ? <EventNote view={view} event={event} pauseLeft={pauseLeft} /> : paused ? <p className="md-banner">{S.mind.getReady(Math.ceil(pauseLeft / 1000))}</p> : null}

      {!playing ? (
        <p className="muted center-text">{S.mind.watching}</p>
      ) : hand !== null && hand.length === 0 ? (
        <p className="muted center-text">{S.mind.handEmpty}</p>
      ) : (
        <section className="md-hand" aria-label={S.mind.yourHand}>
          <span className="lbl">{S.mind.yourHand}</span>
          <div className="md-cards">
            {shown.map((c, i) =>
              i === 0 ? (
                <button key={c} type="button" className="md-card play" disabled={paused} aria-label={S.mind.play(c)} onClick={play}>
                  {c}
                </button>
              ) : (
                <span key={c} className="md-card held">
                  {c}
                </span>
              ),
            )}
          </div>
          <p className="muted small center-text">{sending ? S.mind.sending : S.mind.playHint}</p>
          {table.stars > 0 && shown.length > 0 ? (
            <div className="md-star-ask">
              <button type="button" className={`btn ghost compact${voted ? " on" : ""}`} aria-pressed={voted} onClick={() => room.mindStar(!voted)}>
                ★ {voted ? S.mind.starTakeBack : S.mind.starAsk}
              </button>
              <span className="muted small">{table.starVotes.length > 0 ? S.mind.starVotes(table.starVotes.length, holding) : S.mind.starHint}</span>
            </div>
          ) : null}
        </section>
      )}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/** A mistake, a throwing star or a leaver, said plainly on a phone. */
function EventNote({ view, event, pauseLeft }: { view: RoomView; event: MindEvent; pauseLeft: number }) {
  const you = view.you;
  if (event.kind === "left") return <p className="md-banner">{S.mind.left(playerName(view, event.by))}</p>;
  if (event.kind === "star") {
    return (
      <div className="md-banner">
        <strong>{S.mind.starUsed}</strong>
        <span>{event.caught.map((c) => `${playerName(view, c.player)} ${cardList(c.cards)}`).join(" · ")}</span>
      </div>
    );
  }
  const mine = event.caught.find((c) => c.player === you);
  return (
    <div className="md-banner bad" role="alert">
      <strong>{S.mind.lifeLost}</strong>
      <span>{event.by === you ? S.mind.youTooSoon(event.card ?? 0) : S.mind.tooSoon(playerName(view, event.by), event.card ?? 0)}</span>
      {mine ? <span>{S.mind.caughtYou(cardList(mine.cards))}</span> : null}
      {event.caught
        .filter((c) => c.player !== you)
        .map((c) => (
          <span key={c.player}>{S.mind.caught(playerName(view, c.player), cardList(c.cards))}</span>
        ))}
      {pauseLeft > 0 ? <span className="muted small">{S.mind.carryOn(Math.ceil(pauseLeft / 1000))}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ between levels, and the end */

const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.mind.waitNextScreen : S.mind.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));
const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function MindLevelScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const done = view.mind?.level;
  if (!done) return <main className="page game" />;
  return (
    <main className="page game md-page">
      <GameHeader label={S.mind.levelOf(done.level, done.levels)} title={S.mind.levelDone(done.level)} serverNow={room.serverNow} />
      <Stock lives={done.lives} stars={done.stars} />
      {done.reward ? <p className="md-banner good">{S.mind.reward[done.reward]}</p> : null}
      <p className="muted center-text">{S.mind.nextHint(done.level + 1, done.level + 1)}</p>
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.mindNext}>
            {S.mind.next(done.level + 1)}
          </button>
        ) : (
          <p className="waiting">{waitNextLine(view)}</p>
        )}
      </footer>
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

const endLine = (res: NonNullable<MindView["results"]>): string => (res.won ? S.mind.won : res.lives <= 0 ? S.mind.lost(res.level) : S.mind.ended);

export function MindResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const res = view.mind?.results;
  if (!res) return <main className="page game" />;
  return (
    <main className="page game md-page">
      <GameHeader label={S.game.gameOver} title={endLine(res)} serverNow={room.serverNow} />
      <Stock lives={res.lives} stars={res.stars} />
      <p className="md-summary">{S.mind.summary(res.level, res.levels, res.mistakes)}</p>
      <p className="muted small scoring-note">{S.mind.scoringNote}</p>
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

/** Everyone at the table, each with as many card backs as they hold. */
function Seats({ view, table, caught }: { view: RoomView; table: Table; caught: readonly PlayerId[] }) {
  return (
    <ul className="md-seats">
      {table.players.map((p) => (
        <li key={p.player} className={`md-seat${p.cards === 0 ? " out" : ""}${caught.includes(p.player) ? " caught" : ""}${table.starVotes.includes(p.player) ? " star" : ""}`}>
          <Face view={view} id={p.player} size={48} />
          <span className="md-seat-name">{playerName(view, p.player)}</span>
          <span className="md-backs" role="img" aria-label={S.mind.cardsLeft(p.cards)}>
            {Array.from({ length: p.cards }, (_, i) => (
              <i key={i} />
            ))}
          </span>
          {table.starVotes.includes(p.player) ? <span className="md-seat-star">★</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** The big screen's callout for a mistake: who jumped the gun, who was caught holding what (each pointed out in turn), and a life card gone. */
function Oops({ view, mistake, pauseLeft, inline }: { view: RoomView; mistake: MindEvent; pauseLeft: number; inline?: boolean }) {
  return (
    <div className={`md-oops${inline ? " inline" : ""}`} role="alert">
      <h1 className="md-oops-title">{S.mind.callouts[mistake.id % S.mind.callouts.length]}</h1>
      <p className="md-oops-who">{S.mind.tooSoon(playerName(view, mistake.by), mistake.card ?? 0)}</p>
      <ul className="md-caught">
        {mistake.caught.map((c, i) => (
          <li key={c.player} style={{ animationDelay: `${0.25 + i * 0.25}s` }}>
            <span className="md-caught-face">
              <Face view={view} id={c.player} size={72} />
            </span>
            <span className="md-caught-name">{playerName(view, c.player)}</span>
            <span className="md-caught-cards">
              {c.cards.map((n) => (
                <span key={n} className="md-card low">
                  {n}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="md-oops-life">
        <i className="md-life gone big">♥</i> {S.mind.lifeLost}
        {pauseLeft > 0 ? ` · ${S.mind.carryOn(Math.ceil(pauseLeft / 1000))}` : ""}
      </p>
    </div>
  );
}

/**
 * The table on the big screen: the last cards thrown down, newest biggest, with who threw each. A mistake
 * takes the screen over for a moment: who jumped the gun, who was caught holding what, and a life card gone.
 */
export function BigMind({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const table = view.mind?.state;
  const { event, pauseLeft } = useFreshEvent(table, serverNow);
  if (!table) return <main className="big-game" />;
  const mistake = event?.kind === "mistake" ? event : null;
  const star = event?.kind === "star" ? event : null;
  const paused = pauseLeft > 0;
  const holding = table.players.filter((p) => p.cards > 0).length;
  return (
    <main className={`big-game md-big${mistake ? " oops" : ""}`}>
      <header className="big-head">
        <span className="big-label">{S.mind.levelOf(table.level, table.levels)}</span>
        <Stock lives={table.lives} stars={table.stars} lost={mistake !== null} big />
      </header>

      <section className="md-table" aria-live="polite">
        {table.pile.length === 0 ? (
          <p className="md-empty">{paused && !mistake ? S.mind.getReady(Math.ceil(pauseLeft / 1000)) : S.mind.bigHint}</p>
        ) : (
          <ol className="md-pile">
            {table.pile.map((c, i) => {
              const newest = i === table.pile.length - 1;
              return (
                <li key={c.card} className={`md-thrown${newest ? " newest" : ""}${newest && mistake ? " wrong" : ""}`} style={{ "--tilt": `${((c.card * 37) % 13) - 6}deg` } as CSSProperties}>
                  <span className="md-card">{c.card}</span>
                  <span className="md-thrower">
                    <Face view={view} id={c.player} size={newest ? 36 : 24} />
                    {newest ? playerName(view, c.player) : null}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {mistake ? (
          <Oops view={view} mistake={mistake} pauseLeft={pauseLeft} />
        ) : star ? (
          <div className="md-oops star">
            <h1 className="md-oops-title">★</h1>
            <p className="md-oops-who">{S.mind.starUsed}</p>
            <ul className="md-caught">
              {star.caught.map((c, i) => (
                <li key={c.player} style={{ animationDelay: `${i * 0.15}s` }}>
                  <span className="md-caught-face">
                    <Face view={view} id={c.player} size={56} />
                  </span>
                  <span className="md-caught-name">{playerName(view, c.player)}</span>
                  <span className="md-caught-cards">
                    {c.cards.map((n) => (
                      <span key={n} className="md-card">
                        {n}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {table.starVotes.length > 0 ? <p className="big-status md-votes">★ {S.mind.starVotes(table.starVotes.length, holding)}</p> : null}
      <Seats view={view} table={table} caught={mistake ? mistake.caught.map((c) => c.player) : []} />
    </main>
  );
}

export function BigMindLevel({ view, onNext }: { view: RoomView; onNext: (() => void) | null }) {
  const done = view.mind?.level;
  const table = view.mind?.state;
  if (!done) return <main className="big-game" />;
  // The level can end on a mistake (the last cards thrown out): it stays up with the result.
  const mistake = table?.last?.kind === "mistake" ? table.last : null;
  return (
    <main className="big-game center md-big">
      <header className="big-head">
        <span className="big-label">{S.mind.levelOf(done.level, done.levels)}</span>
        {onNext ? (
          <button type="button" className="btn primary big-next" onClick={onNext}>
            {S.mind.next(done.level + 1)}
          </button>
        ) : (
          <span className="big-status muted">{waitNextLine(view)}</span>
        )}
      </header>
      <h1 className="big-title">{S.mind.levelDone(done.level)}</h1>
      <Stock lives={done.lives} stars={done.stars} lost={mistake !== null} big />
      {mistake ? <Oops view={view} mistake={mistake} pauseLeft={0} inline /> : null}
      {done.reward ? <p className="md-banner good big">{S.mind.reward[done.reward]}</p> : null}
      <p className="big-status muted">{S.mind.nextHint(done.level + 1, done.level + 1)}</p>
    </main>
  );
}

export function BigMindResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const res = view.mind?.results;
  if (!res) return <main className="big-game" />;
  const mistake = res.last?.kind === "mistake" ? res.last : null;
  return (
    <main className="big-game center md-big">
      <header className="big-head">
        <span className="big-label">{S.game.gameOver}</span>
        <RuleBookButton game="mind" className="btn ghost big-rules" />
        {onPlayAgain ? (
          <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <span className="big-status muted">{playAgainLine(view)}</span>
        )}
      </header>
      <h1 className="big-title">{endLine(res)}</h1>
      <Stock lives={res.lives} stars={res.stars} big />
      {!res.won && mistake ? <Oops view={view} mistake={mistake} pauseLeft={0} inline /> : null}
      <p className="big-status muted">{S.mind.summary(res.level, res.levels, res.mistakes)}</p>
    </main>
  );
}
