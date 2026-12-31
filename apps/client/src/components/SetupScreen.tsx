import { GAME_MAX_PLAYERS, GAME_MIN_PLAYERS, type GameId } from "@dtg/protocol";
import { hostOf, isHost, isScreenHost, playingPlayers, screenHosts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { GameOptions } from "./GameOptions.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";
import { SettingsSummary } from "./SettingsSummary.js";

/** Why the chosen game can't start with the players now here, or null when it can. */
function blocked(view: RoomView, game: GameId): string | null {
  const playing = playingPlayers(view).length;
  if (playing < GAME_MIN_PLAYERS[game]) return S.games.needMore(GAME_MIN_PLAYERS[game] - playing, S.games.names[game]);
  if (playing > GAME_MAX_PLAYERS[game]) return S.games.tooMany(S.games.names[game], GAME_MAX_PLAYERS[game]);
  return null;
}

/** The options themselves: everyone sees them, the host changes them, and players vote on the modes. */
function Options({ room, game, canEdit }: { room: UseRoom; game: GameId; canEdit: boolean }) {
  const { view } = room;
  return (
    <section aria-label={S.setup.optionsLabel(S.games.names[game])}>
      <GameOptions view={view} game={game} onChange={canEdit ? room.updateSettings : null} onVote={view.you !== null ? room.voteMode : null} />
    </section>
  );
}

/** The host's shortcut: set every mode to what most players voted for. Only there once someone has voted. */
function UsePicks({ room }: { room: UseRoom }) {
  if (room.view.modeVotes.length === 0) return null;
  return (
    <button type="button" className="btn ghost compact use-picks" onClick={room.applyModeVotes}>
      {S.setup.usePicks}
    </button>
  );
}

/**
 * A player's screen between picking a game and playing it: the chosen game and its options. Everyone sees them;
 * only the host can change them, start the game, or go back to the games.
 */
export function SetupScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const game = view.game;
  if (!game) return null;
  const imHost = isHost(view);
  const host = hostOf(view);
  const why = blocked(view, game);

  return (
    <main className="page lobby setup">
      <header className="setup-head">
        <div className="lbl">{S.setup.label}</div>
        <h1 className="card-title large">{S.games.names[game]}</h1>
        <p className="muted small">{imHost ? S.setup.hostBody : screenHosts(view) ? S.setup.playerBodyScreen : S.setup.playerBody(host?.name ?? null)}</p>
        <RuleBookButton game={game} className="linkish" />
      </header>

      <SettingsSummary view={view} game={game} />
      {imHost ? <UsePicks room={room} /> : null}
      <Options room={room} game={game} canEdit={imHost} />

      <footer className="lobby-foot">
        {imHost ? (
          <>
            <button type="button" className="btn primary big" disabled={why !== null} onClick={room.beginGame}>
              {S.setup.begin}
            </button>
            {why ? (
              <p className="muted small foot-note" aria-live="polite">
                {why}
              </p>
            ) : null}
            <button type="button" className="btn ghost" onClick={room.backToGames}>
              {S.setup.back}
            </button>
          </>
        ) : (
          <p className="waiting" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            {screenHosts(view) ? S.lobby.waitingForScreen : host ? S.lobby.waitingForHost(host.name) : S.lobby.waitingForHostUnknown}
          </p>
        )}
        <ConfirmButton className="linkish centered" label={<><Icon name="leave" size={16} /> {S.lobby.leave}</>} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
      </footer>
    </main>
  );
}

/** The big screen's side of setup: the chosen game and its options, with the host's controls when this screen hosts. */
export function BigSetup({ room }: { room: UseRoom }) {
  const { view } = room;
  const game = view.game;
  if (!game) return null;
  const hosting = isScreenHost(view);
  const why = blocked(view, game);

  return (
    <section className="screen-roster screen-setup" aria-labelledby="screen-setup-title">
      <header className="screen-roster-head">
        <div>
          <div className="lbl big">{S.setup.label}</div>
          <h2 id="screen-setup-title" className="screen-heading">
            {S.games.names[game]}
          </h2>
        </div>
        <span className="count">{S.screen.countOf(playingPlayers(view).length)}</span>
      </header>
      <SettingsSummary view={view} game={game} className="settings screen-settings" />
      <div className="screen-options">
        <Options room={room} game={game} canEdit={hosting} />
      </div>
      <footer className="screen-foot">
        <p className="screen-status" aria-live="polite">
          {why ?? (hosting ? S.setup.screenHost : S.setup.screenWaiting)}
        </p>
        {hosting ? (
          <div className="screen-host-actions">
            <button type="button" className="btn ghost" onClick={room.backToGames}>
              {S.setup.back}
            </button>
            <UsePicks room={room} />
            <button type="button" className="btn primary screen-start" disabled={why !== null} onClick={room.beginGame}>
              {S.setup.begin}
            </button>
          </div>
        ) : null}
      </footer>
    </section>
  );
}
