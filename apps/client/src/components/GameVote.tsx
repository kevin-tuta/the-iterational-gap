import { GAMES, GAME_MAX_PLAYERS, GAME_MIN_PLAYERS, LIMITS, type GameId } from "@dtg/protocol";
import { gameVotes, leadingGamesOf, myVote, playersNeeded, playersOver, playingPlayers, voteCounts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";

/**
 * The lobby's game menu: every game with its votes and who cast them. Players vote with `onVote`
 * (tapping their own vote takes it back); a big screen passes null and only shows the tally.
 */
export function GameVote({ view, onVote, big }: { view: RoomView; onVote: ((game: GameId | null) => void) | null; big?: boolean }) {
  const counts = voteCounts(view);
  const leaders = leadingGamesOf(view);
  const anyVotes = gameVotes(view).length > 0;
  const mine = myVote(view);
  const voters = playingPlayers(view);

  return (
    <section className={`vote${big ? " big" : ""}`} aria-labelledby="vote-title">
      <h2 id="vote-title" className="lbl section-lbl">
        {S.games.voteTitle}
      </h2>
      <ul className="vote-list">
        {GAMES.map((g) => {
          const name = S.games.names[g];
          const lead = anyVotes && leaders.includes(g);
          const voted = mine === g;
          return (
            <li key={g} className={`vote-card${lead ? " lead" : ""}`} data-game={g}>
              <div className="vote-main">
                <span className="vote-name">{name}</span>
                {big ? null : <span className="muted small">{S.games.blurbs[g]}</span>}
                <span className="vote-meta">
                  <span className="vote-count" aria-live="polite" aria-label={S.games.votes(counts[g])}>
                    {big ? counts[g] : S.games.votes(counts[g])}
                  </span>
                  {lead ? <span className="tag host">{leaders.length > 1 ? S.games.tied : S.games.leading}</span> : null}
                  <span className="vote-faces">
                    {voters
                      .filter((p) => p.vote === g)
                      .map((p) => (
                        <span key={p.id} title={p.name}>
                          <Avatar player={p} size={big ? 32 : 24} />
                        </span>
                      ))}
                  </span>
                </span>
                {big ? null : <span className="lbl">{S.games.players(GAME_MIN_PLAYERS[g], GAME_MAX_PLAYERS[g] < LIMITS.maxPlayers ? GAME_MAX_PLAYERS[g] : null)}</span>}
              </div>
              {onVote ? (
                <button
                  type="button"
                  className={`btn compact vote-btn ${voted ? "primary" : "ghost"}`}
                  aria-pressed={voted}
                  aria-label={voted ? S.games.unvote(name) : S.games.voteFor(name)}
                  onClick={() => onVote(voted ? null : g)}
                >
                  {voted ? <Icon name="check" size={16} /> : null}
                  {voted ? S.games.voted : S.games.vote}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {big ? null : <p className="muted small">{S.games.voteHint}</p>}
    </section>
  );
}

/** One line on what Start will do: which game is next, that it's a tie, or how many more players that game needs. */
export function startNote(view: RoomView): string {
  const leaders = leadingGamesOf(view);
  const need = playersNeeded(view);
  if (need > 0) {
    const easiest = leaders.reduce((a, b) => (GAME_MIN_PLAYERS[b] < GAME_MIN_PLAYERS[a] ? b : a));
    return S.games.needMore(need, S.games.names[easiest]);
  }
  if (playersOver(view) > 0) {
    const roomiest = leaders.reduce((a, b) => (GAME_MAX_PLAYERS[b] > GAME_MAX_PLAYERS[a] ? b : a));
    return S.games.tooMany(S.games.names[roomiest], GAME_MAX_PLAYERS[roomiest]);
  }
  return leaders.length > 1 ? S.games.willStartTie : S.games.willStart(S.games.names[leaders[0]!]);
}
