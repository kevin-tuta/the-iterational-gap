import { GAMES, GAME_MAX_PLAYERS, GAME_MIN_PLAYERS, LIMITS, gameFits, type GameId } from "@dtg/protocol";
import { playersNeeded, playersOver, playingPlayers, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { Icon } from "./Icon.js";

/** How many can play a game, in words: the most only when it is fewer than a room holds. */
export const playerRange = (g: GameId): string => S.games.players(GAME_MIN_PLAYERS[g], GAME_MAX_PLAYERS[g] < LIMITS.maxPlayers ? GAME_MAX_PLAYERS[g] : null);

/**
 * The lobby's game menu, with the game the host has picked marked. The host (a phone or the big screen)
 * passes `onPick` and each game is a button; everyone else sees the same list without the buttons.
 */
export function GamePicker({ view, onPick, big }: { view: RoomView; onPick: ((game: GameId) => void) | null; big?: boolean }) {
  const count = playingPlayers(view).length;
  return (
    <section className={`pick${big ? " big" : ""}`} aria-labelledby="pick-title">
      <h2 id="pick-title" className="lbl section-lbl">
        {onPick ? S.games.pickTitle : S.games.title}
      </h2>
      <ul className="pick-list">
        {GAMES.map((g) => {
          const on = view.pick === g;
          const cls = `pick-card${on ? " on" : ""}${gameFits(g, count) ? "" : " unfit"}`;
          const body = (
            <>
              <span className="pick-main">
                <span className="pick-name">{S.games.names[g]}</span>
                {big ? null : <span className="muted small">{S.games.blurbs[g]}</span>}
                {big ? null : <span className="lbl">{playerRange(g)}</span>}
              </span>
              {on ? (
                <span className="pick-mark">
                  <Icon name="check" size={18} />
                </span>
              ) : null}
            </>
          );
          return (
            <li key={g} data-game={g}>
              {onPick ? (
                <button type="button" className={cls} aria-pressed={on} aria-label={S.games.pick(S.games.names[g])} title={playerRange(g)} onClick={() => onPick(g)}>
                  {body}
                </button>
              ) : (
                <div className={cls} aria-current={on || undefined}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One line on what comes next: the picked game, or why it can't start with the players here. */
export function startNote(view: RoomView): string {
  const name = S.games.names[view.pick];
  const need = playersNeeded(view);
  if (need > 0) return S.games.needMore(need, name);
  if (playersOver(view) > 0) return S.games.tooMany(name, GAME_MAX_PLAYERS[view.pick]);
  return S.games.willStart(name);
}
