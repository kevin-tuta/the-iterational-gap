import { useEffect, useMemo, useRef, useState } from "react";
import { MAP, ZOOM_CITIES, ZOOM_COUNTRIES, type GeoBox, type LatLon, type MapZoom, type PlayerId, type ScoreLine } from "@dtg/protocol";
import { useDeadline, useTimeLeft } from "../game-hooks.js";
import { mountWorldMap, preloadWorldMap, type MapMarker, type WorldMap } from "../map/world-map.js";
import { hostOf, isHost, playerName, screenHosts, type MapView, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar, initialOf, swatchOf } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Countdown, GameHeader, Progress } from "./GameBits.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Pinpoint's screens: the place to find (alone for a moment), the map to drop a pin on, then the answer
 * with everyone's pins and how far off they were.
 */

type Round = NonNullable<MapView["round"]>;
type Reveal = NonNullable<MapView["reveal"]>;
type Teams = Round["teams"];
type TeamScores = Reveal["teamScores"];
const VOTE_MS = MAP.teamVoteSeconds * 1000;
const BET_MS = MAP.betSeconds * 1000;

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
      <RuleBookButton game="map" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

/** The map, mounted once and told what changes. With `answer` it moves to show the answer and the pins. */
function Board(props: {
  box: GeoBox;
  interactive: boolean;
  pin?: LatLon | null;
  locked?: boolean;
  onPin?: (at: LatLon) => void;
  answer?: Reveal["answer"];
  markers?: readonly MapMarker[];
  /** Pins to show with no answer: a team's own, while it votes on one. */
  pins?: readonly MapMarker[];
  className?: string;
  /** Whether the map draws the borders between countries (the host's setting). */
  borders: boolean;
  /** Where the game is played: in one country its states or provinces are drawn over it, and in a city the map is its streets. */
  zoom: MapZoom;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<WorldMap | null>(null);
  const onPin = useRef(props.onPin);
  onPin.current = props.onPin;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const regions = ZOOM_COUNTRIES[props.zoom]?.id;
    const city = ZOOM_CITIES[props.zoom]?.id;
    const m = mountWorldMap(el, {
      view: props.box,
      interactive: props.interactive,
      borders: props.borders,
      ...(regions !== undefined ? { regions } : {}),
      ...(city !== undefined ? { city } : {}),
      onPin: (at) => onPin.current?.(at),
      onReady: () => setReady(true),
    });
    map.current = m;
    return () => {
      map.current = null;
      m.destroy();
    };
    // Mounted once per round (the screens are keyed by round), so the opening view is fixed.
  }, []);

  useEffect(() => map.current?.setPin(props.pin ?? null), [props.pin]);
  useEffect(() => map.current?.setLocked(props.locked ?? false), [props.locked]);
  useEffect(() => {
    if (props.answer) map.current?.showAnswer(props.answer, props.markers ?? []);
  }, [props.answer, props.markers]);
  useEffect(() => {
    if (props.pins && ready) map.current?.showPins(props.pins);
  }, [props.pins, ready]);

  return (
    <div ref={host} className={`map-box ${props.className ?? ""}`}>
      {ready ? null : <p className="map-loading muted">{S.map.loading}</p>}
    </div>
  );
}

const markersOf = (view: RoomView, reveal: Reveal): MapMarker[] =>
  reveal.guesses.map((x) => {
    const { bg, fg } = swatchOf(view, x.player);
    return { lat: x.lat, lon: x.lon, bg, fg, label: initialOf(playerName(view, x.player)), to: x.to };
  });

/** The pin of one player, as the map draws it: their colour and initial. */
const markerOf = (view: RoomView, x: { player: PlayerId; lat: number; lon: number; to?: LatLon }): MapMarker => {
  const { bg, fg } = swatchOf(view, x.player);
  return { lat: x.lat, lon: x.lon, bg, fg, label: initialOf(playerName(view, x.player)), ...(x.to ? { to: x.to } : {}) };
};

/** The number of the team a player is on, or -1. */
const teamOf = (teams: Teams, player: PlayerId | null): number => (player === null ? -1 : (teams ?? []).findIndex((t) => t.includes(player)));

/** "Team 2: you and Ana, Bo", for a player on a team. */
function TeamLine({ view, teams }: { view: RoomView; teams: Teams }) {
  const mine = teamOf(teams, view.you);
  if (!teams || mine < 0) return null;
  return <p className="map-team muted">{S.map.yourTeam(mine, teams[mine]!.filter((p) => p !== view.you).map((p) => playerName(view, p)))}</p>;
}

/** The players a round waits for: everyone in it, or in elimination only those still in. */
const waitedFor = (r: Round): PlayerId[] => (r.alive ? r.players.filter((p) => r.alive!.includes(p)) : r.players);

const offText = (km: number): string => (km === 0 ? S.map.onIt : S.map.km(km));

/** With hints over time: which clue is showing and what a pin is worth on it, and a countdown to the next. */
function ClueLine({ prompt, clueAt, serverNow }: { prompt: Round["prompt"]; clueAt: number | null; serverNow: () => number }) {
  const left = useTimeLeft(clueAt, serverNow);
  if (!prompt.clue) return null;
  return (
    <span className="map-clue" role="status">
      <strong>{S.map.clue(prompt.clue.stage, prompt.clue.of, prompt.clue.worth)}</strong>
      {clueAt !== null && left !== null && left > 0 ? <span className="muted">{S.map.nextClue(Math.ceil(left / 1000))}</span> : null}
    </span>
  );
}

/** The place to find: what kind of thing it is, its name, and a line about it. With hints over time it is the clue on show. */
function Prompt({ prompt, big, clueAt = null, serverNow }: { prompt: Round["prompt"]; big?: boolean; clueAt?: number | null; serverNow?: () => number }) {
  return (
    <div className={`map-prompt${big ? " big" : ""}`}>
      {serverNow ? <ClueLine prompt={prompt} clueAt={clueAt} serverNow={serverNow} /> : null}
      <span className="lbl">{prompt.ask ?? S.map.ask[prompt.kind]}</span>
      {prompt.image ? <img className="map-image" src={prompt.image} alt="" /> : null}
      {prompt.title ? <strong className="map-title">{prompt.title}</strong> : null}
      {prompt.detail ? <span className="map-detail muted">{prompt.detail}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ dropping a pin */

export function MapGuessScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const r = view.map?.round;
  const [moved, setPin] = useState<LatLon | null>(null);
  // After a reload, the pin is where the room last had it.
  const pin = moved ?? r?.placed ?? null;
  const pinRef = useRef(pin);
  pinRef.current = pin;
  const sent = useRef(false);
  useEffect(() => preloadWorldMap(ZOOM_CITIES[view.settings.mapZoom]?.id), []);
  const untilOpen = useTimeLeft(r?.openAt ?? null, room.serverNow);
  const playing = r !== undefined && r !== null && view.you !== null && r.players.includes(view.you);
  const mine = r?.mine ?? null;
  // In elimination, someone who is out still pins, for nothing.
  const out = playing && r.alive !== null && view.you !== null && !r.alive.includes(view.you);

  // The room keeps the pin from the moment it is placed, so it counts at the end even if this phone has gone dark by then.
  // Sent again after a dropped connection, in case it was moved meanwhile.
  const round = r?.round;
  const online = view.status === "open";
  useEffect(() => {
    if (moved && round !== undefined && online && !sent.current) room.mapPlace(round, moved.lat, moved.lon);
  }, [moved, round, online, room.mapPlace]);

  const submit = (): void => {
    const at = pinRef.current;
    if (!r || !at || sent.current || !playing || mine) return;
    sent.current = true;
    room.mapGuess(r.round, at.lat, at.lon);
  };
  // Time's up with a pin placed but not sent: it counts. (The room would count it anyway; this saves everyone the wait.)
  useDeadline(r?.deadline ?? null, room.serverNow, submit);

  if (!r) return <main className="page game" />;
  const waiting = (untilOpen ?? 0) > 0;
  const totalMs = view.settings.mapSeconds * 1000;

  return (
    <main className={`page game map-page${waiting ? "" : " open"}`}>
      <GameHeader label={S.map.roundOf(r.round + 1, r.totalRounds)} deadline={waiting ? null : r.deadline} totalMs={totalMs} serverNow={room.serverNow} />
      <Prompt prompt={r.prompt} big={waiting} clueAt={r.clueAt} serverNow={room.serverNow} />
      {out ? <p className="map-out muted">{S.map.youAreOut}</p> : null}
      <TeamLine view={view} teams={r.teams} />
      {waiting ? (
        <p className="map-opens muted" role="status">
          {S.map.opensIn(Math.ceil((untilOpen ?? 0) / 1000))}
        </p>
      ) : (
        <>
          <Board borders={view.settings.mapBorders} zoom={view.settings.mapZoom} box={r.view} interactive pin={mine ?? pin} locked={!playing || mine !== null} onPin={playing && !mine ? setPin : undefined} />
          {!playing ? (
            <p className="muted center-text">{S.map.watching}</p>
          ) : mine ? (
            <div className="map-foot">
              <p className="map-status">
                <Icon name="check" size={18} /> {S.map.pinned}
              </p>
              <Progress done={waitedFor(r).filter((p) => r.done.includes(p)).length} total={waitedFor(r).length} />
            </div>
          ) : (
            <div className="map-foot">
              <button type="button" className="btn primary big" disabled={!pin} onClick={submit}>
                {S.map.submit}
              </button>
              <p className="muted small center-text">{pin ? S.map.moveHint : S.map.tapHint}</p>
            </div>
          )}
        </>
      )}
      {waiting || !playing || mine ? <PageFoot onLeave={onLeave} /> : null}
    </main>
  );
}

/* ------------------------------------------------------------------ a team's vote on its pin */

/** Teams that vote on a pin: this player's team's pins on the map, and a button for each. The answer isn't shown yet. */
export function MapTeamVoteScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const v = view.map?.vote;
  const pins = useMemo(() => (v ? v.pins.map((x) => markerOf(view, x)) : []), [v?.pins, view.players]);
  if (!v) return <main className="page game" />;
  const voting = view.you !== null && v.voters.includes(view.you);
  return (
    <main className="page game map-page open">
      <GameHeader label={S.map.roundOf(v.round + 1, v.totalRounds)} deadline={v.deadline} totalMs={VOTE_MS} serverNow={room.serverNow} />
      <Prompt prompt={v.prompt} />
      <TeamLine view={view} teams={v.teams} />
      {v.pins.length > 0 ? <Board borders={view.settings.mapBorders} zoom={view.settings.mapZoom} box={v.view} interactive locked pins={pins} className="short" /> : null}
      {voting ? (
        <section className="map-foot" aria-labelledby="map-vote-title">
          <h2 id="map-vote-title" className="lbl section-lbl">
            {S.map.voteTitle}
          </h2>
          <p className="muted small">{S.map.voteBody}</p>
          <div className="map-picks" role="radiogroup" aria-labelledby="map-vote-title">
            {v.pins.map((x) => (
              <button key={x.player} type="button" role="radio" aria-checked={v.mine === x.player} className={`btn ${v.mine === x.player ? "primary" : "ghost"} map-pick`} onClick={() => room.mapPick(v.round, x.player)}>
                <Face view={view} id={x.player} size={28} />
                {x.player === view.you ? S.map.voteYours : S.map.voteFor(playerName(view, x.player))}
              </button>
            ))}
          </div>
          <Progress done={v.voted.length} total={v.voters.length} />
        </section>
      ) : (
        <div className="map-foot">
          <p className="muted center-text">{teamOf(v.teams, view.you) >= 0 ? S.map.voteNothing : S.map.voteWatching}</p>
          <Progress done={v.voted.length} total={v.voters.length} />
        </div>
      )}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/** The big screen while teams vote: no pins (they are each team's own business), only who has voted. */
export function BigMapTeamVote({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const v = view.map?.vote;
  if (!v) return <main className="big-game" />;
  return (
    <main className="big-game map-big">
      <header className="big-head">
        <span className="big-label">{S.map.roundOf(v.round + 1, v.totalRounds)}</span>
        <Countdown deadline={v.deadline} totalMs={VOTE_MS} serverNow={serverNow} size={96} />
      </header>
      <Prompt prompt={v.prompt} big />
      <Board borders={view.settings.mapBorders} zoom={view.settings.mapZoom} box={v.view} interactive={false} />
      <div className="map-big-foot">
        <span className="big-status muted">{S.map.voteBig}</span>
        <Progress done={v.voted.length} total={v.voters.length} big />
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ bets */

/** Bets: every pin on the map, no answer yet, and a button for each to back it as the closest. */
export function MapBetScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const b = view.map?.bets;
  const pins = useMemo(() => (b ? b.pins.map((x) => markerOf(view, x)) : []), [b?.pins, view.players]);
  if (!b) return <main className="page game" />;
  const betting = view.you !== null && b.players.includes(view.you);
  return (
    <main className="page game map-page open">
      <GameHeader label={S.map.roundOf(b.round + 1, b.totalRounds)} deadline={b.deadline} totalMs={BET_MS} serverNow={room.serverNow} />
      <Prompt prompt={b.prompt} />
      <Board borders={view.settings.mapBorders} zoom={view.settings.mapZoom} box={b.view} interactive locked pins={pins} className="short" />
      {betting ? (
        <section className="map-foot" aria-labelledby="map-bet-title">
          <h2 id="map-bet-title" className="lbl section-lbl">
            {S.map.betTitle}
          </h2>
          <p className="muted small">{S.map.betBody}</p>
          <div className="map-picks" role="radiogroup" aria-labelledby="map-bet-title">
            {b.pins.map((x) => (
              <button
                key={x.player}
                type="button"
                role="radio"
                aria-checked={b.mine === x.player}
                disabled={b.mine !== null}
                className={`btn ${b.mine === x.player ? "primary" : "ghost"} map-pick`}
                onClick={() => room.mapBet(b.round, x.player)}
              >
                <Face view={view} id={x.player} size={28} />
                {x.player === view.you ? S.map.betYours : S.map.betFor(playerName(view, x.player))}
              </button>
            ))}
          </div>
          <Progress done={b.done.length} total={b.players.length} />
        </section>
      ) : (
        <div className="map-foot">
          <p className="muted center-text">{S.map.betWatching}</p>
          <Progress done={b.done.length} total={b.players.length} />
        </div>
      )}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/** The big screen while everyone bets: every pin on the map, and who has bet. */
export function BigMapBet({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const b = view.map?.bets;
  const pins = useMemo(() => (b ? b.pins.map((x) => markerOf(view, x)) : []), [b?.pins, view.players]);
  if (!b) return <main className="big-game" />;
  return (
    <main className="big-game map-big">
      <header className="big-head">
        <span className="big-label">{S.map.roundOf(b.round + 1, b.totalRounds)}</span>
        <Countdown deadline={b.deadline} totalMs={BET_MS} serverNow={serverNow} size={96} />
      </header>
      <Prompt prompt={b.prompt} big />
      <Board borders={view.settings.mapBorders} zoom={view.settings.mapZoom} box={b.view} interactive={false} pins={pins} />
      <div className="map-big-foot">
        <span className="big-status muted">{S.map.betBig}</span>
        <Progress done={b.done.length} total={b.players.length} big />
      </div>
    </main>
  );
}

/** Who backed whose pin, and what it earned. */
function BetList({ view, reveal, big }: { view: RoomView; reveal: Reveal; big?: boolean }) {
  if (!reveal.bets || reveal.bets.length === 0) return null;
  return (
    <>
      <h2 className="lbl section-lbl">{S.map.betsTitle}</h2>
      <ul className={`map-guesses${big ? " big" : ""}`}>
        {reveal.bets.map((x) => (
          <li key={x.player} className={`map-guess${x.player === view.you ? " me" : ""}`}>
            <Face view={view} id={x.player} size={big ? 40 : 28} />
            <span className="grow">{x.on === x.player ? S.map.backedOwn(playerName(view, x.player)) : S.map.backed(playerName(view, x.player), S.map.betFor(playerName(view, x.on)))}</span>
            <strong>{S.game.points(x.points)}</strong>
          </li>
        ))}
      </ul>
    </>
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

/** Each team, best first: who is on it, what it scored this round (and whose pin that was), and its total. */
function TeamScoreList({ view, teams, scores, round, big }: { view: RoomView; teams: NonNullable<Teams>; scores: NonNullable<TeamScores>; round?: Reveal["teamRound"]; big?: boolean }) {
  const ranks: number[] = [];
  scores.forEach((s, i) => ranks.push(i > 0 && s.points === scores[i - 1]!.points ? ranks[i - 1]! : i + 1));
  const mine = teamOf(teams, view.you);
  return (
    <ol className="score-list">
      {scores.map((s, i) => {
        const now = round?.find((r) => r.team === s.team);
        return (
          <li key={s.team} className={`score-row team-row${ranks[i] === 1 && s.points > 0 ? " first" : ""}${s.team === mine ? " me" : ""}`}>
            <span className="rank">{ranks[i]}</span>
            <span className="grow team-main">
              <span className="score-name">{S.map.team(s.team)}</span>
              <span className="team-faces">
                {(teams[s.team] ?? []).map((p) => (
                  <span key={p} title={playerName(view, p)}>
                    <Face view={view} id={p} size={big ? 32 : 24} />
                  </span>
                ))}
              </span>
              {now ? <span className="muted small">{S.map.teamRound(now.points, now.pin ? playerName(view, now.pin) : null)}</span> : null}
            </span>
            <strong>{S.game.pts(s.points)}</strong>
          </li>
        );
      })}
    </ol>
  );
}

/** The scores: by team when teams play, by player otherwise. */
function Scores({ view, scores, teams, teamScores, round, big }: { view: RoomView; scores: readonly ScoreLine[]; teams: Teams; teamScores: TeamScores; round?: Reveal["teamRound"]; big?: boolean }) {
  if (teams && teamScores) return <TeamScoreList view={view} teams={teams} scores={teamScores} round={round} big={big} />;
  return <ScoreList view={view} scores={scores} big={big} />;
}

/** Every pin, closest first: who, how far off, and what it scored. */
function GuessList({ view, reveal, big }: { view: RoomView; reveal: Reveal; big?: boolean }) {
  if (reveal.guesses.length === 0) return <p className="muted">{S.map.noPins}</p>;
  return (
    <ol className={`map-guesses${big ? " big" : ""}`}>
      {reveal.guesses.map((x) => (
        <li key={x.player} className={`map-guess${x.player === view.you ? " me" : ""}`}>
          <Face view={view} id={x.player} size={big ? 40 : 28} />
          <span className="grow score-name">{playerName(view, x.player)}</span>
          {reveal.out.includes(x.player) ? <span className="tag imp-tag">{S.map.out}</span> : reveal.alive && !reveal.alive.includes(x.player) ? <span className="tag">{S.map.outEarlier}</span> : null}
          {/* A phone's row has no room for the team as well: the scores below show who is on which. */}
          {reveal.teams && big ? <span className="tag">{S.map.team(teamOf(reveal.teams, x.player))}</span> : null}
          {reveal.winner === x.player ? <span className="tag host">{S.map.wonRound}</span> : reveal.teamRound?.some((r) => r.pin === x.player) ? <span className="tag host">{S.map.counts}</span> : null}
          <span className="muted">{x.clue !== null && reveal.scoring === "distance" ? `${offText(x.km)} · ${S.map.onClue(x.clue)}` : offText(x.km)}</span>
          <strong title={x.speed > 0 ? S.map.speed(x.speed) : undefined}>{S.game.points(x.points)}</strong>
        </li>
      ))}
    </ol>
  );
}

const waitNextLine = (view: RoomView): string => (screenHosts(view) ? S.map.waitNextScreen : S.map.waitNext(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function MapRevealScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const reveal = view.map?.reveal;
  const markers = useMemo(() => (reveal ? markersOf(view, reveal) : []), [reveal, view.players]);
  if (!reveal) return <main className="page game" />;
  const mine = reveal.guesses.find((x) => x.player === view.you);
  const played = view.you !== null && reveal.scores.some((s) => s.player === view.you);
  return (
    <main className="page game">
      <GameHeader label={S.map.answerLabel(reveal.round + 1, reveal.totalRounds, reveal.prompt.title)} title={reveal.answer.name} serverNow={room.serverNow} />
      <Board borders={view.settings.mapBorders} zoom={view.settings.mapZoom} box={reveal.view} interactive locked answer={reveal.answer} markers={markers} className="short" />
      {played ? <p className="map-mine">{mine ? S.map.yourPin(offText(mine.km), mine.points) : S.map.noPin}</p> : null}
      <section aria-labelledby="map-round-title">
        <h2 id="map-round-title" className="lbl section-lbl">
          {S.map.roundTitle}
        </h2>
        <GuessList view={view} reveal={reveal} />
        <BetList view={view} reveal={reveal} />
      </section>
      <section aria-labelledby="map-scores-title">
        <h2 id="map-scores-title" className="lbl section-lbl">
          {S.map.scoresTitle}
        </h2>
        <Scores view={view} scores={reveal.scores} teams={reveal.teams} teamScores={reveal.teamScores} round={reveal.teamRound} />
      </section>
      <footer className="story-foot">
        {isHost(view) ? (
          <button type="button" className="btn primary big" onClick={room.mapNext}>
            {reveal.last ? S.map.toResults : S.map.next}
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
  const teams = view.map?.results?.teamScores;
  if (teams && teams.length > 0) return S.map.teamWinner(teams.filter((t) => t.points === teams[0]!.points).map((t) => t.team));
  const top = scores[0]?.points ?? 0;
  if (top <= 0) return S.game.resultsTitle;
  return S.map.winner(scores.filter((s) => s.points === top).map((s) => playerName(view, s.player)));
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function MapResultsScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const scores = view.map?.results?.scores ?? [];
  return (
    <main className="page game">
      <GameHeader label={S.game.gameOver} title={finalHeadline(view, scores)} serverNow={room.serverNow} />
      <Scores view={view} scores={scores} teams={view.map?.results?.teams ?? null} teamScores={view.map?.results?.teamScores ?? null} />
      <p className="muted small scoring-note">{S.map.scoringNote(view.settings)}</p>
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

/** The big screen while pins are dropped: the place to find over the map everyone starts from. */
export function BigMapGuess({ view, serverNow }: { view: RoomView; serverNow: () => number }) {
  const r = view.map?.round;
  const untilOpen = useTimeLeft(r?.openAt ?? null, serverNow);
  if (!r) return <main className="big-game" />;
  const waiting = (untilOpen ?? 0) > 0;
  return (
    <main className="big-game map-big">
      <header className="big-head">
        <span className="big-label">{S.map.roundOf(r.round + 1, r.totalRounds)}</span>
        {waiting ? <span className="big-status muted">{S.map.opensIn(Math.ceil((untilOpen ?? 0) / 1000))}</span> : <Countdown deadline={r.deadline} totalMs={view.settings.mapSeconds * 1000} serverNow={serverNow} size={96} />}
      </header>
      <Prompt prompt={r.prompt} big clueAt={r.clueAt} serverNow={serverNow} />
      <Board borders={view.settings.mapBorders} zoom={view.settings.mapZoom} box={r.view} interactive={false} />
      <div className="map-big-foot">
        <span className="big-status muted">{S.map.bigHint}</span>
        <Progress done={waitedFor(r).filter((p) => r.done.includes(p)).length} total={waitedFor(r).length} big />
      </div>
    </main>
  );
}

/** The big screen for an answer: the map zooms to it with every pin, beside who was closest and the scores. */
export function BigMapReveal({ view, onNext }: { view: RoomView; onNext: (() => void) | null }) {
  const reveal = view.map?.reveal;
  const markers = useMemo(() => (reveal ? markersOf(view, reveal) : []), [reveal, view.players]);
  if (!reveal) return <main className="big-game" />;
  return (
    <main className="big-game map-big">
      <header className="big-head">
        <span className="big-label">{S.map.answerLabel(reveal.round + 1, reveal.totalRounds, reveal.prompt.title)}</span>
        {onNext ? (
          <button type="button" className="btn primary big-next" onClick={onNext}>
            {reveal.last ? S.map.toResults : S.map.next}
          </button>
        ) : (
          <span className="big-status muted">{waitNextLine(view)}</span>
        )}
      </header>
      <h1 className="big-title pr-big-title">{reveal.answer.name}</h1>
      <div className="map-big-split">
        <Board borders={view.settings.mapBorders} zoom={view.settings.mapZoom} box={reveal.view} interactive={false} answer={reveal.answer} markers={markers} />
        <aside className="map-side">
          <h2 className="lbl section-lbl">{S.map.roundTitle}</h2>
          <GuessList view={view} reveal={reveal} big />
          <BetList view={view} reveal={reveal} big />
          <h2 className="lbl section-lbl">{S.map.scoresTitle}</h2>
          <Scores view={view} scores={reveal.scores} teams={reveal.teams} teamScores={reveal.teamScores} round={reveal.teamRound} big />
        </aside>
      </div>
    </main>
  );
}

export function BigMapResults({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const scores = view.map?.results?.scores ?? [];
  return (
    <main className="big-game">
      <header className="big-head">
        <h1 className="big-title">{finalHeadline(view, scores)}</h1>
        <RuleBookButton game="map" className="btn ghost big-rules" />
        {onPlayAgain ? (
          <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
            {S.game.playAgain}
          </button>
        ) : (
          <span className="big-status muted">{playAgainLine(view)}</span>
        )}
      </header>
      <div className="results big">
        <Scores view={view} scores={scores} teams={view.map?.results?.teams ?? null} teamScores={view.map?.results?.teamScores ?? null} big />
        <p className="muted scoring-note">{S.map.scoringNote(view.settings)}</p>
      </div>
    </main>
  );
}
