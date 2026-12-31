import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LIMITS, type GameId, type PlayerId, type PublicPlayer } from "@dtg/protocol";
import { hostOf, isHost, playersNeeded, playersOver, presentPlayers, screenHosts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { JoinBase } from "../use-join-base.js";
import { Avatar, PALETTE, initialOf } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Icon } from "./Icon.js";
import { FullscreenButton } from "./FullscreenButton.js";
import { GamePicker, startNote } from "./GamePicker.js";
import { SuggestSheet } from "./Suggestions.js";
import { InviteSheet } from "./InviteSheet.js";
import { BotControls } from "./GameOptions.js";

interface LobbyProps {
  code: string;
  view: RoomView;
  joinBase: JoinBase;
  onStart: () => void;
  onPick: (game: GameId) => void;
  onKick: (player: PlayerId) => void;
  onLeave: () => void;
  onRename: (name: string) => void;
  onColour: (colour: number) => void;
  onAddBot: () => void;
  onRemoveBots: () => void;
}

/** The player's lobby: who is here (live), the games, which only the host can pick from, and either going on (host) or a waiting note. A game's options come after that, in setup. */
export function Lobby({ code, view, joinBase, onStart, onPick, onKick, onLeave, onRename, onColour, onAddBot, onRemoveBots }: LobbyProps) {
  const [inviting, setInviting] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const closeSuggest = useCallback(() => setSuggesting(false), []);
  // Stable callbacks: the sheets focus their close button when these change, which must not happen on every roster update.
  const closeInvite = useCallback(() => setInviting(false), []);
  const closeRename = useCallback(() => setRenaming(false), []);
  const imHost = isHost(view);
  const host = hostOf(view);
  const present = presentPlayers(view);
  const need = playersNeeded(view);
  const over = playersOver(view);
  const offline = present.filter((p) => !p.connected).length;
  const me = present.find((p) => p.id === view.you);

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
            <PlayerRow key={p.id} player={p} isYou={p.id === view.you} isHost={p.id === view.hostId} canKick={imHost && p.id !== view.you} onKick={onKick} onRename={p.id === view.you ? () => setRenaming(true) : null} />
          ))}
        </ul>
      </section>

      <GamePicker view={view} onPick={imHost ? onPick : null} />
      <button type="button" className="btn ghost suggest-open" onClick={() => setSuggesting(true)}>
        {S.suggest.open}
      </button>

      {imHost ? (
        <section className="settings-block" aria-labelledby="testing-title">
          <h2 id="testing-title" className="lbl section-lbl">
            {S.lobby.testing}
          </h2>
          <p className="muted small">{S.settings.testingHint}</p>
          <BotControls view={view} onAddBot={onAddBot} onRemoveBots={onRemoveBots} />
        </section>
      ) : null}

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
            {host ? S.lobby.waitingForPick(host.name, S.games.names[view.pick]) : screenHosts(view) ? S.lobby.waitingForPickScreen(S.games.names[view.pick]) : S.lobby.waitingForHostUnknown}
          </p>
        )}
        <ConfirmButton className="linkish centered" label={<><Icon name="leave" size={16} /> {S.lobby.leave}</>} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
      </footer>

      {inviting ? <InviteSheet code={code} joinBase={joinBase} onClose={closeInvite} /> : null}
      {suggesting ? <SuggestSheet name={me?.name ?? null} room={code} onClose={closeSuggest} /> : null}
      {renaming && me ? <RenameSheet me={me} players={present} onSave={onRename} onColour={onColour} onClose={closeRename} /> : null}
    </main>
  );
}

function PlayerRow(props: { player: PublicPlayer; isYou: boolean; isHost: boolean; canKick: boolean; onKick: (id: PlayerId) => void; onRename: (() => void) | null }) {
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
      {props.onRename ? (
        <button type="button" className="linkish" onClick={props.onRename}>
          {S.lobby.changeName}
        </button>
      ) : null}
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

/**
 * A bottom sheet to change your own name and colour. The room may adjust the name (to keep names apart), so the
 * lobby shows what it became. A colour is picked with a tap; colours other players have are greyed out.
 */
function RenameSheet({ me, players, onSave, onColour, onClose }: { me: PublicPlayer; players: readonly PublicPlayer[]; onSave: (name: string) => void; onColour: (colour: number) => void; onClose: () => void }) {
  const name = me.name;
  const [text, setText] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);
  const next = text.trim();

  useEffect(() => {
    inputRef.current?.select();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (next === "") return;
    if (next !== name) onSave(next);
    onClose();
  };

  return (
    <div className="scrim" onClick={onClose}>
      <form className="sheet" role="dialog" aria-modal="true" aria-labelledby="rename-title" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="sheet-head">
          <h2 id="rename-title" className="card-title">
            {S.lobby.changeNameTitle}
          </h2>
          <button type="button" className="icon-btn" aria-label={S.lobby.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <label className="lbl" htmlFor="rename-input">
          {S.join.nameLabel}
        </label>
        <input ref={inputRef} id="rename-input" className="input" value={text} maxLength={LIMITS.nameMax} autoComplete="nickname" enterKeyHint="done" onChange={(e) => setText(e.target.value)} />
        <fieldset className="colour-pick">
          <legend className="lbl">{S.lobby.colourLabel}</legend>
          <p className="muted small">{S.lobby.colourHint}</p>
          <div className="colour-grid" role="radiogroup" aria-label={S.lobby.colourLabel}>
            {PALETTE.map((c, i) => {
              const owner = players.find((p) => p.id !== me.id && p.colour === i);
              const mine = me.colour === i;
              return (
                <button
                  key={c.name}
                  type="button"
                  role="radio"
                  aria-checked={mine}
                  aria-label={S.lobby.colourName(c.name, mine, owner?.name ?? null)}
                  title={S.lobby.colourName(c.name, mine, owner?.name ?? null)}
                  className={`colour-swatch${mine ? " on" : ""}${owner ? " taken" : ""}`}
                  style={{ background: c.bg, color: c.fg }}
                  disabled={!!owner}
                  onClick={() => onColour(i)}
                >
                  {owner ? initialOf(owner.name) : mine ? <Icon name="check" size={18} /> : null}
                </button>
              );
            })}
          </div>
        </fieldset>
        <button type="submit" className="btn primary" disabled={next === ""}>
          {S.lobby.saveName}
        </button>
      </form>
    </div>
  );
}
