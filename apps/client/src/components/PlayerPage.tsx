import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { GAMES, LIMITS, type GameId } from "@dtg/protocol";
import { botCount, isHost, owesWork } from "../room-state.js";
import { lookupRoom, type LookupResult } from "../api.js";
import { navigate } from "../route.js";
import { forgetSeat, loadLastName, recallSeat, rememberSeat, saveLastName, sessionSeat } from "../seat.js";
import { S } from "../strings.js";
import { useJoinBase } from "../use-join-base.js";
import { useRoom, type UseRoom } from "../use-room.js";
import { useWakeLock } from "../use-wake-lock.js";
import { ImposterResultScreen, ImposterResultsScreen, ImposterRoundScreen, ImposterWordsScreen } from "./ImposterScreens.js";
import { Lobby } from "./Lobby.js";
import { ProbeResultsScreen, ProbeScreen, ProbeWordsScreen } from "./ProbeScreens.js";
import { FavouriteScreen, ResultsScreen, StoryFlow } from "./RevealScreens.js";
import { SetupScreen } from "./SetupScreen.js";
import { DrawScreen, GuessScreen, PromptScreen, WaitScreen } from "./TaskScreens.js";
import { TilesResultsScreen, TilesScreen } from "./TilesScreens.js";
import { BluffResultsScreen, BluffRevealScreen, BluffVoteScreen, BluffWriteScreen } from "./BluffScreens.js";
import { ReconnectBanner, Toast } from "./Feedback.js";
import { ThingsGuessScreen, ThingsResultsScreen, ThingsRevealScreen, ThingsWriteScreen } from "./ThingsScreens.js";
import { MapBetScreen, MapGuessScreen, MapResultsScreen, MapRevealScreen, MapTeamVoteScreen } from "./MapScreens.js";
import { CodesScreen, CodesTeamsScreen } from "./CodesScreens.js";
import { ShadeClueScreen, ShadePickScreen, ShadeResultsScreen, ShadeRevealScreen } from "./ShadeScreens.js";
import { HarvestScreen } from "./HarvestScreens.js";
import { TownsResultsScreen, TownsTurnScreen } from "./TownsScreens.js";
import { DialClueScreen, DialGuessScreen, DialResultsScreen, DialRevealScreen } from "./DialScreens.js";
import { TimelineBetScreen, TimelineGuessScreen, TimelineResultsScreen, TimelineRevealScreen } from "./TimelineScreens.js";
import { MindLevelScreen, MindResultsScreen, MindScreen } from "./MindScreens.js";
import { PatchDrawScreen, PatchPromptScreen, PatchResultsScreen, PatchSheetScreen } from "./PatchScreens.js";
import { YourTurn } from "./TurnCues.js";
import { TimerSounds, usePhoneSounds } from "./SoundControl.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Icon } from "./Icon.js";
import { FatalScreen, Message, Page, Splash, goHome } from "./Screens.js";

/**
 * A player's page for one room. It first checks the room exists, then asks for a name, then runs the live
 * connection. The name is only asked for once on a device: a tab that already joined goes straight back to
 * its seat, and a new room takes the name this device used last (it can be changed in the lobby).
 */
export function PlayerPage({ code }: { code: string }) {
  const seat = useMemo(() => sessionSeat(code), [code]);
  const [check, setCheck] = useState<LookupResult | "checking">("checking");
  const [attempt, setAttempt] = useState(0);
  // A seat this device had in the room before (tab closed, or Leave pressed by mistake).
  const [returning, setReturning] = useState(() => (seat.loadName() === null ? recallSeat(code) : null));
  const [name, setName] = useState<string | null>(() => {
    const here = seat.loadName();
    if (here !== null || returning) return here;
    const known = loadLastName().trim() || null;
    if (known) seat.saveName(known);
    return known;
  });

  useEffect(() => {
    let alive = true;
    setCheck("checking");
    void lookupRoom(code).then((result) => {
      if (alive) setCheck(result);
    });
    return () => {
      alive = false;
    };
  }, [code, attempt]);

  if (check === "checking") return <Splash text={S.join.checking(code)} />;
  if (check === "missing") {
    return <Message title={S.join.missingTitle} body={S.join.missingBody(code)} action={{ label: S.join.home, onClick: goHome }} />;
  }
  if (check === "unreachable") {
    return <Message title={S.join.unreachableTitle} body={S.join.unreachableBody} action={{ label: S.join.retry, onClick: () => setAttempt((n) => n + 1) }} />;
  }
  if (name === null && returning) {
    return (
      <ReturnPrompt
        code={code}
        name={returning.name}
        onReturn={() => {
          seat.saveToken(returning.token);
          seat.saveName(returning.name);
          setName(returning.name);
        }}
        onNew={() => {
          forgetSeat(code);
          setReturning(null);
        }}
      />
    );
  }
  if (name === null) {
    return (
      <NameForm
        code={code}
        onSubmit={(chosen) => {
          seat.saveName(chosen);
          saveLastName(chosen);
          setName(chosen);
        }}
      />
    );
  }
  return <PlayerSeat code={code} name={name} />;
}

function ReturnPrompt({ code, name, onReturn, onNew }: { code: string; name: string; onReturn: () => void; onNew: () => void }) {
  return (
    <Page>
      <div className="shell card">
        <h1 className="card-title large">{S.join.welcomeBack(name)}</h1>
        <p className="muted">{S.join.returnBody(code)}</p>
        <button type="button" className="btn primary big" autoFocus onClick={onReturn}>
          {S.join.returnTo}
        </button>
        <button type="button" className="btn ghost" onClick={onNew}>
          {S.join.joinAsNew}
        </button>
      </div>
    </Page>
  );
}

function NameForm({ code, onSubmit }: { code: string; onSubmit: (name: string) => void }) {
  const [text, setText] = useState(loadLastName);
  const name = text.trim();

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (name !== "") onSubmit(name);
  };

  return (
    <Page>
      <form className="shell card" onSubmit={submit}>
        <h1 className="card-title large">{S.join.title(code)}</h1>
        <label className="lbl" htmlFor="player-name">
          {S.join.nameLabel}
        </label>
        <input
          id="player-name"
          className="input"
          value={text}
          maxLength={LIMITS.nameMax}
          placeholder={S.join.namePlaceholder}
          autoComplete="nickname"
          autoFocus
          enterKeyHint="go"
          aria-describedby="player-name-hint"
          onChange={(e) => setText(e.target.value)}
        />
        <p id="player-name-hint" className="muted small">
          {S.join.nameHint}
        </p>
        <button type="submit" className="btn primary" disabled={name === ""}>
          {S.join.submit}
        </button>
        <button type="button" className="linkish centered" onClick={goHome}>
          {S.join.home}
        </button>
      </form>
    </Page>
  );
}

/**
 * `/ABCD?game=tiles&bots=2` (from "Try … with bots" on the home page): once this device is the
 * host of the lobby it picks that game and adds that many bots. Each happens once.
 */
function useSoloSetup(room: UseRoom): void {
  const want = useRef<{ bots: number; game: GameId | null } | null>(null);
  if (want.current === null) {
    const q = new URLSearchParams(window.location.search);
    const game = GAMES.find((g) => g === q.get("game")) ?? null;
    want.current = { bots: Math.min(8, Number(q.get("bots")) || 0), game };
  }
  const { view } = room;
  useEffect(() => {
    const w = want.current;
    if (!w || !view.welcomed || view.phase !== "lobby" || view.you === null) return;
    if (w.game !== null && isHost(view)) {
      if (view.pick !== w.game) room.pickGame(w.game);
      w.game = null;
    }
    if (w.bots > 0 && isHost(view)) {
      const missing = w.bots - botCount(view);
      w.bots = 0;
      for (let i = 0; i < missing; i++) room.addBot();
    }
    if (w.game === null && w.bots <= 0 && window.location.search !== "") window.history.replaceState(null, "", window.location.pathname);
  }, [view, room]);
}

function PlayerSeat({ code, name }: { code: string; name: string }) {
  const room = useRoom({ code, role: "player", name });
  const joinBase = useJoinBase();
  const { view } = room;
  useWakeLock(view.welcomed && view.phase !== "lobby" && view.phase !== "setup");
  useSoloSetup(room);
  usePhoneSounds(view, room.serverNow);

  if (view.fatal) return <FatalScreen fatal={view.fatal} />;
  if (!view.welcomed) {
    return <Splash text={view.status === "reconnecting" ? S.join.reconnecting : S.join.connecting} showExit />;
  }

  const leave = (): void => {
    room.leave();
    navigate("/");
  };

  // The new name is this device's from now on: for a refresh, for coming back, and for the next room.
  const rename = (to: string): void => {
    room.rename(to);
    const seat = sessionSeat(code);
    seat.saveName(to);
    saveLastName(to);
    const token = seat.loadToken();
    if (token) rememberSeat(code, { token, name: to });
  };

  return (
    <>
      <ReconnectBanner status={view.status} welcomed={view.welcomed} />
      <YourTurn view={view} />
      {view.phase === "lobby" ? (
        <Lobby
          code={code}
          view={view}
          joinBase={joinBase}
          onStart={room.startGame}
          onPick={room.pickGame}
          onKick={room.kick}
          onLeave={leave}
          onRename={rename}
          onColour={room.setColour}
          onAddBot={room.addBot}
          onRemoveBots={room.removeBots}
        />
      ) : (
        <TimerSounds.Provider value={view.hostScreen === null ? PHONE_TICKS : NO_TICKS}>
          <GameScreen room={room} onLeave={leave} />
          {isHost(view) && view.phase !== "setup" && !BUSY_PHASES.has(view.phase) ? (
            <ConfirmButton
              className="phone-end-game"
              label={<><Icon name="crown" size={14} /> {S.screen.endGame}</>}
              armedLabel={S.screen.endGameConfirm}
              ariaLabel={S.screen.endGameLabel}
              armedAriaLabel={S.screen.endGameConfirmLabel}
              onConfirm={room.endGame}
            />
          ) : null}
        </TimerSounds.Provider>
      )}
      <Toast notice={view.notice} onDismiss={room.dismissNotice} />
    </>
  );
}

/** Without a big screen, a phone's countdowns tick (phones have no mute switch); with one, the big screen ticks for the room. */
const PHONE_TICKS = { on: true, always: true };
const NO_TICKS = { on: false, always: false };
/** Screens that fill the phone with a canvas, a board or a map: the host's "end game" button stays off them (the big screen has one too). */
const BUSY_PHASES = new Set<string>(["draw", "patchDraw", "tiles", "mapGuess", "mapTeamVote", "shadePick", "dialGuess", "codes", "harvest", "townsTurn"]);

/** The screen for whatever the room is doing now. Task screens are keyed by round so each round starts fresh. */
function GameScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const task = view.task;
  switch (view.phase) {
    case "lobby":
      return null;
    case "setup":
      return <SetupScreen room={room} onLeave={onLeave} />;
    case "prompts":
    case "draw":
    case "guess":
      if (task && owesWork(view)) {
        if (task.kind === "prompt") return <PromptScreen key={`prompt-${view.round}`} room={room} allowSurprise={task.allowSurprise} />;
        if (task.kind === "draw") return <DrawScreen key={`draw-${view.round}`} room={room} prompt={task.text} />;
        if (task.kind === "guess") return <GuessScreen key={`guess-${view.round}`} room={room} drawing={task.drawing} />;
      }
      return <WaitScreen room={room} onLeave={onLeave} />;
    case "tiles":
      return <TilesScreen room={room} onLeave={onLeave} />;
    case "imposterWords":
      return <ImposterWordsScreen room={room} onLeave={onLeave} />;
    case "imposterRound":
      return <ImposterRoundScreen key={`imposter-${view.imposter?.round?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "imposterResult":
      return <ImposterResultScreen room={room} onLeave={onLeave} />;
    case "bluffWrite":
      return <BluffWriteScreen key={`bluff-${view.bluff?.round?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "bluffVote":
      return <BluffVoteScreen room={room} onLeave={onLeave} />;
    case "bluffReveal":
      return <BluffRevealScreen room={room} onLeave={onLeave} />;
    case "thingsWrite":
      return <ThingsWriteScreen key={`things-${view.things?.round?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "thingsGuess":
      return <ThingsGuessScreen room={room} onLeave={onLeave} />;
    case "thingsReveal":
      return <ThingsRevealScreen room={room} onLeave={onLeave} />;
    case "mapGuess":
      return <MapGuessScreen key={`map-${view.map?.round?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "mapTeamVote":
      return <MapTeamVoteScreen key={`map-vote-${view.map?.vote?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "mapBet":
      return <MapBetScreen room={room} onLeave={onLeave} />;
    case "mapReveal":
      return <MapRevealScreen key={`map-reveal-${view.map?.reveal?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "codesTeams":
      return <CodesTeamsScreen room={room} onLeave={onLeave} />;
    case "codes":
      return <CodesScreen room={room} onLeave={onLeave} />;
    case "shadeClue":
      return <ShadeClueScreen key={`sc-${view.shade?.round?.round ?? 0}-${view.shade?.round?.stage ?? 1}`} room={room} onLeave={onLeave} />;
    case "shadePick":
      return <ShadePickScreen key={`sp-${view.shade?.round?.round ?? 0}-${view.shade?.round?.stage ?? 1}`} room={room} onLeave={onLeave} />;
    case "shadeReveal":
      return <ShadeRevealScreen room={room} onLeave={onLeave} />;
    case "harvest":
      return <HarvestScreen room={room} onLeave={onLeave} />;
    case "townsTurn":
      return <TownsTurnScreen room={room} onLeave={onLeave} />;
    case "dialClue":
      return <DialClueScreen key={`dc-${view.dial?.round?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "dialGuess":
      return <DialGuessScreen key={`dg-${view.dial?.round?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "dialReveal":
      return <DialRevealScreen room={room} onLeave={onLeave} />;
    case "timelineGuess":
      return <TimelineGuessScreen key={`tl-${view.timeline?.round?.round ?? 0}`} room={room} onLeave={onLeave} />;
    case "timelineBet":
      return <TimelineBetScreen room={room} onLeave={onLeave} />;
    case "timelineReveal":
      return <TimelineRevealScreen room={room} onLeave={onLeave} />;
    case "mind":
      return <MindScreen room={room} onLeave={onLeave} />;
    case "mindLevel":
      return <MindLevelScreen room={room} onLeave={onLeave} />;
    case "patchPrompts":
      return <PatchPromptScreen key={`patch-${view.patch?.prompts?.game ?? 0}`} room={room} onLeave={onLeave} />;
    case "patchDraw":
      return <PatchDrawScreen room={room} onLeave={onLeave} />;
    case "patchReveal":
    case "patchVote":
    case "patchScore":
      return <PatchSheetScreen key={`sheet-${view.patch?.sheet?.game ?? 0}-${view.patch?.sheet?.index ?? 0}`} room={room} onLeave={onLeave} />;
    case "probeWords":
      return <ProbeWordsScreen room={room} onLeave={onLeave} />;
    case "probe":
      return <ProbeScreen room={room} onLeave={onLeave} />;
    case "reveal":
    case "unmask":
      return view.story ? <StoryFlow key={`story-${view.story.index}`} room={room} /> : <Splash text={S.game.counting} />;
    case "favourite":
      return <FavouriteScreen room={room} />;
    case "results":
      if (view.game === "tiles") return <TilesResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "imposter") return <ImposterResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "probe") return <ProbeResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "bluff") return <BluffResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "things") return <ThingsResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "patch") return <PatchResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "map") return <MapResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "mind") return <MindResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "codes") return <CodesScreen room={room} onLeave={onLeave} />;
      if (view.game === "timeline") return <TimelineResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "dial") return <DialResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "shade") return <ShadeResultsScreen room={room} onLeave={onLeave} />;
      if (view.game === "harvest") return <HarvestScreen room={room} onLeave={onLeave} />;
      if (view.game === "towns") return <TownsResultsScreen room={room} onLeave={onLeave} />;
      return <ResultsScreen room={room} onLeave={onLeave} />;
  }
}
