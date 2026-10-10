import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { LIMITS } from "@dtg/protocol";
import { botCount, isHost, owesWork } from "../room-state.js";
import { lookupRoom, type LookupResult } from "../api.js";
import { navigate } from "../route.js";
import { forgetSeat, loadLastName, recallSeat, saveLastName, sessionSeat } from "../seat.js";
import { S } from "../strings.js";
import { useJoinBase } from "../use-join-base.js";
import { useRoom, type UseRoom } from "../use-room.js";
import { useWakeLock } from "../use-wake-lock.js";
import { Lobby } from "./Lobby.js";
import { FavouriteScreen, ResultsScreen, StoryFlow } from "./RevealScreens.js";
import { DrawScreen, GuessScreen, PromptScreen, WaitScreen } from "./TaskScreens.js";
import { ReconnectBanner, Toast } from "./Feedback.js";
import { FatalScreen, Message, Page, Splash, goHome } from "./Screens.js";

/**
 * A player's page for one room. It first checks the room exists, then asks for a name (unless this
 * tab already joined: a refresh goes straight back to the seat), then runs the live connection.
 */
export function PlayerPage({ code }: { code: string }) {
  const seat = useMemo(() => sessionSeat(code), [code]);
  const [check, setCheck] = useState<LookupResult | "checking">("checking");
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState<string | null>(() => seat.loadName());
  // A seat this device had in the room before (tab closed, or Leave pressed by mistake).
  const [returning, setReturning] = useState(() => (seat.loadName() === null ? recallSeat(code) : null));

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

/** `/ABCD?bots=3` (from "Play solo with bots"): once this device is the host in the lobby, add that many bots, once. */
function useSoloBots(room: UseRoom): void {
  const want = useRef<number>(Math.min(8, Number(new URLSearchParams(window.location.search).get("bots")) || 0));
  const { view } = room;
  useEffect(() => {
    if (want.current <= 0 || !view.welcomed || view.phase !== "lobby" || !isHost(view)) return;
    const missing = want.current - botCount(view);
    want.current = 0;
    for (let i = 0; i < missing; i++) room.addBot();
    window.history.replaceState(null, "", window.location.pathname);
  }, [view, room]);
}

function PlayerSeat({ code, name }: { code: string; name: string }) {
  const room = useRoom({ code, role: "player", name });
  const joinBase = useJoinBase();
  const { view } = room;
  useWakeLock(view.welcomed && view.phase !== "lobby");
  useSoloBots(room);

  if (view.fatal) return <FatalScreen fatal={view.fatal} />;
  if (!view.welcomed) {
    return <Splash text={view.status === "reconnecting" ? S.join.reconnecting : S.join.connecting} showExit />;
  }

  const leave = (): void => {
    room.leave();
    navigate("/");
  };

  return (
    <>
      <ReconnectBanner status={view.status} welcomed={view.welcomed} />
      {view.phase === "lobby" ? (
        <Lobby
          code={code}
          view={view}
          joinBase={joinBase}
          onStart={room.startGame}
          onKick={room.kick}
          onLeave={leave}
          onSettings={room.updateSettings}
          onAddBot={room.addBot}
          onRemoveBots={room.removeBots}
        />
      ) : (
        <GameScreen room={room} onLeave={leave} />
      )}
      <Toast notice={view.notice} onDismiss={room.dismissNotice} />
    </>
  );
}

/** The screen for whatever the room is doing now. Task screens are keyed by round so each round starts fresh. */
function GameScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const task = view.task;
  switch (view.phase) {
    case "lobby":
      return null;
    case "prompts":
    case "draw":
    case "guess":
      if (task && owesWork(view)) {
        if (task.kind === "prompt") return <PromptScreen key={`prompt-${view.round}`} room={room} allowSurprise={task.allowSurprise} />;
        if (task.kind === "draw") return <DrawScreen key={`draw-${view.round}`} room={room} prompt={task.text} />;
        if (task.kind === "guess") return <GuessScreen key={`guess-${view.round}`} room={room} drawing={task.drawing} />;
      }
      return <WaitScreen room={room} onLeave={onLeave} />;
    case "reveal":
    case "unmask":
      return view.story ? <StoryFlow key={`story-${view.story.index}`} room={room} /> : <Splash text={S.game.counting} />;
    case "favourite":
      return <FavouriteScreen room={room} />;
    case "results":
      return <ResultsScreen room={room} onLeave={onLeave} />;
  }
}
