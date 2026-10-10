import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { LIMITS } from "@dtg/protocol";
import { lookupRoom, type LookupResult } from "../api.js";
import { navigate } from "../route.js";
import { loadLastName, saveLastName, roomSeat, type RememberedSeat } from "../seat.js";
import { seatHeldElsewhere } from "../seat-presence.js";
import { S } from "../strings.js";
import { useJoinBase } from "../use-join-base.js";
import { useRoom } from "../use-room.js";
import { useFocusMode } from "../use-focus-mode.js";
import { useLeaveGuard } from "../use-leave-guard.js";
import { useWakeLock } from "../use-wake-lock.js";
import { FullscreenReturnBar, FullscreenToggle, HomeScreenTip, LeaveSheet } from "./FocusControls.js";
import { browserFocusEnv, focusOption } from "../focus.js";
import { loadAvatar, saveAvatar } from "../avatar-store.js";
import { AvatarImage } from "./Avatar.js";
import { AvatarPicker } from "./AvatarPicker.js";
import type { Avatar } from "@dtg/protocol";
import { InGame } from "./InGame.js";
import { Lobby } from "./Lobby.js";
import { ReconnectBanner, Toast } from "./Feedback.js";
import { FatalScreen, Message, Page, Splash, goHome } from "./Screens.js";

/**
 * A player's page for one room. It first checks the room exists, then asks for a name, then runs the
 * live connection. No name is asked when this tab already joined (a refresh), or when this device has a
 * seat in the room that no other open tab is using (the tab was closed, or the QR code was scanned
 * again): the player goes straight back to their seat as themselves.
 */
export function PlayerPage({ code }: { code: string }) {
  const seat = useMemo(() => roomSeat(code), [code]);
  const [check, setCheck] = useState<LookupResult | "checking">("checking");
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState<string | null>(() => seat.loadName());
  // A seat this device remembers: "deciding" while asking other tabs, then the seat if another tab holds it.
  const [remembered, setRemembered] = useState<RememberedSeat | "deciding" | null>(() =>
    name === null && seat.remembered() ? "deciding" : null,
  );

  useEffect(() => {
    if (remembered !== "deciding") return;
    const found = seat.remembered();
    if (!found) {
      setRemembered(null);
      return;
    }
    let alive = true;
    void seatHeldElsewhere(found.token).then((held) => {
      if (!alive) return;
      if (held) {
        setRemembered(found);
      } else {
        seat.adopt();
        setName(found.name);
        setRemembered(null);
      }
    });
    return () => {
      alive = false;
    };
  }, [seat, remembered]);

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

  if (check === "checking" || remembered === "deciding") return <Splash text={S.join.checking(code)} />;
  if (check === "missing") {
    return <Message title={S.join.missingTitle} body={S.join.missingBody(code)} action={{ label: S.join.home, onClick: goHome }} />;
  }
  if (check === "unreachable") {
    return <Message title={S.join.unreachableTitle} body={S.join.unreachableBody} action={{ label: S.join.retry, onClick: () => setAttempt((n) => n + 1) }} />;
  }
  if (name === null) {
    return (
      <NameForm
        code={code}
        elsewhere={remembered}
        onTakeOver={() => {
          if (!remembered) return;
          seat.adopt();
          setName(remembered.name);
          setRemembered(null);
        }}
        onSubmit={(chosen) => {
          // A new player in this tab: the device's seat now belongs to them (the other tab keeps its own copy).
          seat.saveToken(null);
          seat.saveName(chosen);
          saveLastName(chosen);
          setName(chosen);
        }}
      />
    );
  }
  return <PlayerSeat code={code} name={name} />;
}

function NameForm({
  code,
  elsewhere,
  onTakeOver,
  onSubmit,
}: {
  code: string;
  /** This device's seat, in use by another open tab. */
  elsewhere: RememberedSeat | null;
  onTakeOver: () => void;
  onSubmit: (name: string) => void;
}) {
  const [text, setText] = useState(loadLastName);
  const [iphone] = useState(() => focusOption(browserFocusEnv()) === "homeScreen");
  // The avatar this device used last time, offered again; it is what the join sends (see use-room).
  const [avatar, setAvatar] = useState<Avatar | null>(loadAvatar);
  const [picking, setPicking] = useState(false);
  const name = text.trim();

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (name !== "") onSubmit(name);
  };

  return (
    <Page>
      <form className="shell card" onSubmit={submit}>
        <h1 className="card-title large">{S.join.title(code)}</h1>
        {elsewhere ? (
          <div className="stack">
            <p className="muted small">{S.join.otherTab(elsewhere.name)}</p>
            <button type="button" className="btn ghost" onClick={onTakeOver}>
              {S.join.takeOver(elsewhere.name)}
            </button>
          </div>
        ) : null}
        <button type="button" className="avatar-choose" onClick={() => setPicking(true)}>
          <AvatarImage avatar={avatar} name={name || "?"} colorKey={name || "?"} size={64} />
          <span className="avatar-choose-text">
            <strong>{avatar ? S.avatar.change : S.avatar.choose}</strong>
            <span className="muted small">{S.join.avatarHint}</span>
          </span>
        </button>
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
        {iphone ? <HomeScreenTip code={code} /> : null}
        {picking ? (
          <AvatarPicker
            current={avatar}
            name={name || "?"}
            onPick={(a) => {
              saveAvatar(a);
              setAvatar(a);
              setPicking(false);
            }}
            onClose={() => setPicking(false)}
          />
        ) : null}
        <button type="button" className="linkish centered" onClick={goHome}>
          {S.join.home}
        </button>
      </form>
    </Page>
  );
}

function PlayerSeat({ code, name }: { code: string; name: string }) {
  const room = useRoom({ code, role: "player", name });
  const joinBase = useJoinBase();
  const { view } = room;
  const focus = useFocusMode();
  const inGame = view.welcomed && !view.fatal && view.phase !== "lobby";
  const [askingToLeave, setAskingToLeave] = useState(false);
  const askToLeave = useCallback(() => setAskingToLeave(true), []);
  const stay = useCallback(() => setAskingToLeave(false), []);
  // During a game: back asks first, closing warns, stray gestures are ignored, and the screen stays on
  // (a phone that falls asleep is the most common way to drop out).
  useLeaveGuard(inGame, askToLeave);
  useWakeLock(inGame);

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
          onAvatar={room.setAvatar}
          extra={<FullscreenToggle focus={focus} className="btn ghost" />} />
      ) : (
        <>
          <FullscreenReturnBar focus={focus} />
          <InGame view={view} onPlayAgain={room.playAgain} onLeave={leave} />
        </>
      )}
      {askingToLeave && inGame ? (
        <LeaveSheet
          onStay={stay}
          onLeave={() => {
            setAskingToLeave(false);
            leave();
          }}
        />
      ) : null}
      <Toast notice={view.notice} onDismiss={room.dismissNotice} />
    </>
  );
}
