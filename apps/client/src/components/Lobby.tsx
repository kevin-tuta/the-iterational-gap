import { useState, type ReactNode } from "react";
import { LIMITS, type Avatar as AvatarData, type PlayerId, type PublicPlayer, type Settings } from "@dtg/protocol";
import { hostOf, isHost, playingPlayers, presentPlayers, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { JoinBase } from "../use-join-base.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Icon } from "./Icon.js";
import { AvatarPicker } from "./AvatarPicker.js";
import { InviteSheet } from "./InviteSheet.js";
import { SettingsSheet } from "./SettingsSheet.js";
import { SettingsSummary } from "./SettingsSummary.js";

interface LobbyProps {
  code: string;
  view: RoomView;
  joinBase: JoinBase;
  onStart: () => void;
  onKick: (player: PlayerId) => void;
  onLeave: () => void;
  onSettings: (settings: Partial<Settings>) => void;
  onAvatar: (avatar: AvatarData) => void;
  /** Shown above Leave in the footer (the full-screen button). */
  extra?: ReactNode;
}

/** The player's lobby: who is here (live), the settings, and either Start (host) or a waiting note. */
export function Lobby({ code, view, joinBase, onStart, onKick, onLeave, onSettings, onAvatar, extra }: LobbyProps) {
  const [sheet, setSheet] = useState<"invite" | "settings" | "avatar" | null>(null);
  const close = (): void => setSheet(null);
  const me = view.players.find((p) => p.id === view.you) ?? null;
  const imHost = isHost(view);
  const host = hostOf(view);
  const present = presentPlayers(view);
  const need = Math.max(0, LIMITS.minPlayers - playingPlayers(view).length);
  const offline = present.filter((p) => !p.connected).length;

  return (
    <main className="page lobby">
      <header className="lobby-head">
        <div>
          <div className="lbl">{S.lobby.room}</div>
          <div className="room-code" aria-label={`${S.lobby.room} ${code.split("").join(" ")}`}>
            {code}
          </div>
        </div>
        <button type="button" className="btn ghost compact" onClick={() => setSheet("invite")}>
          <Icon name="qr" />
          {S.lobby.invite}
        </button>
      </header>

      <section aria-labelledby="players-title">
        <h2 id="players-title" className="lbl section-lbl">
          {S.lobby.players} · <span aria-live="polite">{present.length}</span>
        </h2>
        <ul className="roster-list">
          {present.map((p) => (
            <PlayerRow
              key={p.id}
              player={p}
              isYou={p.id === view.you}
              isHost={p.id === view.hostId}
              canKick={imHost && p.id !== view.you}
              onKick={onKick}
              onEditAvatar={() => setSheet("avatar")}
            />
          ))}
        </ul>
      </section>

      <div className="settings-line">
        <SettingsSummary view={view} />
        {imHost ? (
          <button type="button" className="btn ghost compact" onClick={() => setSheet("settings")}>
            <Icon name="sliders" />
            {S.settings.edit}
          </button>
        ) : null}
      </div>

      <footer className="lobby-foot">
        {imHost ? (
          <>
            <button type="button" className="btn primary big" disabled={need > 0} onClick={onStart}>
              {S.lobby.start}
            </button>
            <p className="muted small foot-note" aria-live="polite">
              {need > 0 ? S.lobby.needMore(need) : offline > 0 ? S.lobby.offlineNote(offline) : "\u00A0"}
            </p>
          </>
        ) : (
          <p className="waiting" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            {host ? S.lobby.waitingForHost(host.name) : S.lobby.waitingForHostUnknown}
          </p>
        )}
        {extra}
        <ConfirmButton className="linkish centered" label={<><Icon name="leave" size={16} /> {S.lobby.leave}</>} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
      </footer>

      {sheet === "invite" ? <InviteSheet code={code} joinBase={joinBase} onClose={close} /> : null}
      {sheet === "settings" && imHost ? <SettingsSheet settings={view.settings} playing={playingPlayers(view).length} onChange={onSettings} onClose={close} /> : null}
      {sheet === "avatar" && me ? (
        <AvatarPicker
          current={me.avatar}
          name={me.name}
          onPick={(a) => {
            onAvatar(a);
            close();
          }}
          onClose={close}
        />
      ) : null}
    </main>
  );
}

function PlayerRow(props: { player: PublicPlayer; isYou: boolean; isHost: boolean; canKick: boolean; onKick: (id: PlayerId) => void; onEditAvatar: () => void }) {
  const { player } = props;
  return (
    <li className={`player-row${player.connected ? "" : " offline"}`}>
      {props.isYou ? (
        <button type="button" className="avatar-edit" aria-label={S.avatar.change} onClick={props.onEditAvatar}>
          <Avatar player={player} size={44} />
          <span className="avatar-edit-badge" aria-hidden="true">
            <Icon name="pencil" size={12} />
          </span>
        </button>
      ) : (
        <Avatar player={player} size={44} />
      )}
      <div className="player-main">
        <span className="player-name">{player.name}</span>
        <span className="tags">
          {props.isYou ? <span className="tag you">{S.lobby.you}</span> : null}
          {props.isHost ? (
            <span className="tag host">
              <Icon name="crown" size={13} />
              {S.lobby.host}
            </span>
          ) : null}
          {!player.connected ? <span className="tag off">{S.lobby.offline}</span> : null}
          {player.status === "waiting" ? <span className="tag">{S.lobby.waitingToPlay}</span> : null}
        </span>
      </div>
      {props.canKick ? (
        <ConfirmButton
          className="kick"
          label={S.lobby.remove}
          armedLabel={S.lobby.removeConfirm}
          ariaLabel={S.lobby.removeLabel(player.name)}
          armedAriaLabel={S.lobby.removeConfirmLabel(player.name)}
          onConfirm={() => props.onKick(player.id)}
        />
      ) : null}
    </li>
  );
}
