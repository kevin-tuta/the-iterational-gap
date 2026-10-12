import { useCallback, useState } from "react";
import type { GameId, PlayerId, PublicPlayer, Settings } from "@dtg/protocol";
import { hostOf, isHost, playersNeeded, playersOver, presentPlayers, screenHosts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { JoinBase } from "../use-join-base.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Icon } from "./Icon.js";
import { FullscreenButton } from "./FullscreenButton.js";
import { GameVote, startNote } from "./GameVote.js";
import { InviteSheet } from "./InviteSheet.js";
import { SettingsSheet } from "./SettingsSheet.js";
import { SettingsSummary } from "./SettingsSummary.js";

interface LobbyProps {
  code: string;
  view: RoomView;
  joinBase: JoinBase;
  onStart: () => void;
  onVote: (game: GameId | null) => void;
  onKick: (player: PlayerId) => void;
  onLeave: () => void;
  onSettings: (settings: Partial<Settings>) => void;
  onAddBot: () => void;
  onRemoveBots: () => void;
}

/** The player's lobby: who is here (live), the vote for the next game, the settings, and either Start (host) or a waiting note. */
export function Lobby({ code, view, joinBase, onStart, onVote, onKick, onLeave, onSettings, onAddBot, onRemoveBots }: LobbyProps) {
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState(false);
  // Stable callbacks: the sheets focus their close button when these change, which must not happen on every roster update.
  const closeInvite = useCallback(() => setInviting(false), []);
  const closeSettings = useCallback(() => setEditing(false), []);
  const imHost = isHost(view);
  const host = hostOf(view);
  const present = presentPlayers(view);
  const need = playersNeeded(view);
  const over = playersOver(view);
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
        <span className="grow" />
        <FullscreenButton />
        <button type="button" className="btn ghost compact" onClick={() => setInviting(true)}>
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
            <PlayerRow key={p.id} player={p} isYou={p.id === view.you} isHost={p.id === view.hostId} canKick={imHost && p.id !== view.you} onKick={onKick} />
          ))}
        </ul>
      </section>

      <GameVote view={view} onVote={onVote} />

      <section className="settings-block" aria-label={S.settings.title}>
        <SettingsSummary view={view} />
        {imHost ? (
          <button type="button" className="btn ghost compact settings-btn" onClick={() => setEditing(true)}>
            <Icon name="sliders" size={18} />
            {S.settings.edit}
          </button>
        ) : null}
      </section>

      <footer className="lobby-foot">
        {imHost ? (
          <>
            <button type="button" className="btn primary big" disabled={need > 0 || over > 0} onClick={onStart}>
              {S.lobby.start}
            </button>
            <p className="muted small foot-note" aria-live="polite">
              {need > 0 || over > 0 ? startNote(view) : offline > 0 ? S.lobby.offlineNote(offline) : startNote(view)}
            </p>
          </>
        ) : (
          <p className="waiting" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            {screenHosts(view) ? S.lobby.waitingForScreen : host ? S.lobby.waitingForHost(host.name) : S.lobby.waitingForHostUnknown}
          </p>
        )}
        <ConfirmButton className="linkish centered" label={<><Icon name="leave" size={16} /> {S.lobby.leave}</>} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
      </footer>

      {inviting ? <InviteSheet code={code} joinBase={joinBase} onClose={closeInvite} /> : null}
      {editing && imHost ? (
        <SettingsSheet view={view} onChange={onSettings} onAddBot={onAddBot} onRemoveBots={onRemoveBots} onClose={closeSettings} />
      ) : null}
    </main>
  );
}

function PlayerRow(props: { player: PublicPlayer; isYou: boolean; isHost: boolean; canKick: boolean; onKick: (id: PlayerId) => void }) {
  const { player } = props;
  return (
    <li className={`player-row${player.connected ? "" : " offline"}`}>
      <Avatar player={player} size={44} />
      <div className="player-main">
        <span className="player-name">{player.name}</span>
        <span className="tags">
          {props.isYou ? <span className="tag you">{S.lobby.you}</span> : null}
          {player.bot ? <span className="tag bot">{S.lobby.bot}</span> : null}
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
