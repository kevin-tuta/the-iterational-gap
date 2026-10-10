import type { CSSProperties } from "react";
import { LIMITS } from "@dtg/protocol";
import { joinUrl, readableBase } from "../join-url.js";
import { hostOf, playingPlayers, presentPlayers, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { tileGrid } from "../tile-grid.js";
import { useJoinBase, type JoinBase } from "../use-join-base.js";
import { useRoom } from "../use-room.js";
import { useWakeLock } from "../use-wake-lock.js";
import { useFocusMode, type FocusMode } from "../use-focus-mode.js";
import { FullscreenToggle } from "./FocusControls.js";
import { AddressFix } from "./AddressFix.js";
import { Avatar } from "./Avatar.js";
import { ReconnectBanner } from "./Feedback.js";
import { Icon } from "./Icon.js";
import { phaseLine } from "./InGame.js";
import { QrCode } from "./QrCode.js";
import { FatalScreen, Splash } from "./Screens.js";
import { SettingsSummary } from "./SettingsSummary.js";

/** Column and row counts for the roster grid, handed to the stylesheet as CSS variables. */
const gridStyle = (count: number): CSSProperties => {
  const { cols, rows } = tileGrid(count);
  return { "--cols": cols, "--rows": rows } as CSSProperties;
};

/**
 * The big-screen view of a room: display only, never a player. In the lobby it shows the room code,
 * the QR code and everyone who has joined, live. If the screen drops, the game carries on and the
 * players use their own devices (design plan, failure handling).
 */
export function BigScreen({ code }: { code: string }) {
  const { view } = useRoom({ code, role: "display" });
  const joinBase = useJoinBase();
  const focus = useFocusMode();
  useWakeLock(true);

  if (view.fatal) return <FatalScreen fatal={view.fatal} big />;
  if (!view.welcomed) return <Splash big text={S.screen.connecting} showExit />;

  return (
    <>
      <ReconnectBanner status={view.status} welcomed={view.welcomed} />
      {view.phase === "lobby" ? <ScreenLobby code={code} view={view} joinBase={joinBase} focus={focus} /> : <ScreenInGame view={view} />}
    </>
  );
}

function ScreenLobby({ code, view, joinBase, focus }: { code: string; view: RoomView; joinBase: JoinBase; focus: FocusMode }) {
  const present = presentPlayers(view);
  const host = hostOf(view);
  const need = Math.max(0, LIMITS.minPlayers - playingPlayers(view).length);

  const status = !host ? S.screen.waitingForHostUnknown : need > 0 ? S.screen.needMore(need) : S.screen.waitingForHost(host.name);

  return (
    <main className="screen">
      <section className="screen-join" aria-label={S.screen.scan}>
        <div className="screen-join-text">
          <div className="lbl big">{S.screen.joinAt}</div>
          <div className="join-url big">{readableBase(joinBase.base)}</div>
          <div className="lbl big">{S.screen.roomCode}</div>
          <div className="big-code" role="img" aria-label={`${S.screen.roomCode} ${code.split("").join(" ")}`}>
            {code.split("").map((ch, i) => (
              <span key={i} className="big-letter" aria-hidden="true">
                {ch}
              </span>
            ))}
          </div>
        </div>
        <QrCode text={joinUrl(joinBase.base, code)} label={`QR code to join room ${code}`} className="qr screen-qr" />
        <AddressFix joinBase={joinBase} />
        <FullscreenToggle focus={focus} className="btn ghost compact screen-fs" />
      </section>

      <section className="screen-roster" aria-labelledby="screen-players">
        <header className="screen-roster-head">
          <h2 id="screen-players" className="screen-heading">
            {S.screen.players}
          </h2>
          <span className="count" aria-live="polite">
            {S.screen.countOf(present.length)}
          </span>
        </header>

        {present.length === 0 ? (
          <p className="screen-empty">{S.screen.emptyRoster}</p>
        ) : (
          <ul className={`tiles cols-${tileGrid(present.length).cols}`} style={gridStyle(present.length)}>
            {present.map((p) => (
              <li key={p.id} className={`tile${p.connected ? "" : " offline"}`}>
                <Avatar player={p} size={56} />
                <span className="tile-name" title={p.name}>
                  {p.name}
                </span>
                {p.id === view.hostId ? (
                  <span className="tile-badge">
                    <Icon name="crown" size={16} />
                    {S.lobby.host}
                  </span>
                ) : null}
                {!p.connected ? <span className="tile-off">{S.lobby.offline}</span> : null}
              </li>
            ))}
          </ul>
        )}

        <footer className="screen-foot">
          <p className="screen-status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            {status}
          </p>
          <SettingsSummary view={view} className="settings screen-settings" />
        </footer>
      </section>
    </main>
  );
}

/** Stand-in for the in-game big-screen views (milestones 4 and 5). */
function ScreenInGame({ view }: { view: RoomView }) {
  const present = presentPlayers(view);
  return (
    <main className="screen ingame">
      <div className="message big">
        <h1 className="message-title">{S.inGame.title}</h1>
        <p className="phase-line">{phaseLine(view)}</p>
        {view.progress ? <p className="muted">{`${view.progress.done} / ${view.progress.total}`}</p> : null}
        <ul className="tiles centered-tiles" style={gridStyle(present.length)}>
          {present.map((p) => (
            <li key={p.id} className={`tile${p.connected ? "" : " offline"}`}>
              <Avatar player={p} size={48} />
              <span className="tile-name">{p.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
