import { useState, type FormEvent } from "react";
import { GAMES, GAME_MIN_PLAYERS, type GameId } from "@dtg/protocol";
import { createRoom } from "../api.js";
import { cleanCodeInput, navigate, playerPath, screenPath } from "../route.js";
import { S } from "../strings.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/** Bots that join a "try it on your own" room: enough for the game to start and feel like a game. */
const SOLO_BOTS: Record<GameId, number> = { telephone: 3, tiles: 2, imposter: 3, probe: 2, bluff: 3, things: 3, patch: 3, map: 3, mind: 2, codes: 3 };

/** The front page: join a room, start one, or try any of the games alone. Which game a room plays is voted on in its lobby. */
export function Home() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"play" | "screen" | GameId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = code.length === 4;

  const create = async (as: "play" | "screen" | GameId): Promise<void> => {
    setBusy(as);
    setError(null);
    const result = await createRoom();
    if (!result.ok) {
      setBusy(null);
      setError(result.reason === "rateLimited" ? S.home.createRateLimited : S.home.createFailed);
      return;
    }
    if (as === "screen") navigate(screenPath(result.code));
    else if (as === "play") navigate(playerPath(result.code));
    else navigate(`${playerPath(result.code)}?game=${as}&bots=${SOLO_BOTS[as]}`);
  };

  const join = (e: FormEvent): void => {
    e.preventDefault();
    if (ready) navigate(playerPath(code));
  };

  return (
    <main className="page">
      <div className="shell">
        <header className="brand">
          <span className="mark" aria-hidden="true">
            <Icon name="pen" size={26} />
          </span>
          <div>
            <h1 className="title">{S.appName}</h1>
          </div>
        </header>
        <p className="tagline">{S.tagline}</p>

        <form className="card" onSubmit={join}>
          <h2 className="card-title">{S.home.joinTitle}</h2>
          <label className="lbl" htmlFor="room-code">
            {S.home.codeLabel}
          </label>
          <input
            id="room-code"
            className="input code-input"
            value={code}
            inputMode="text"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={9}
            placeholder="ABCD"
            aria-describedby="room-code-hint"
            onChange={(e) => setCode(cleanCodeInput(e.target.value))}
          />
          <p id="room-code-hint" className="muted small">
            {S.home.codeHint}
          </p>
          <div className="stack">
            <button type="submit" className="btn primary" disabled={!ready}>
              {S.home.join}
            </button>
            <button type="button" className="btn ghost" disabled={!ready} onClick={() => navigate(screenPath(code))}>
              {S.home.joinBigScreen}
            </button>
          </div>
        </form>

        <section className="card">
          <h2 className="card-title">{S.home.hostTitle}</h2>
          <p className="muted">{S.home.hostBody}</p>
          <div className="stack">
            <button type="button" className="btn primary" disabled={busy !== null} onClick={() => void create("play")}>
              {busy === "play" ? S.home.creating : S.home.hostPlay}
            </button>
            <button type="button" className="btn ghost" disabled={busy !== null} onClick={() => void create("screen")}>
              {busy === "screen" ? S.home.creating : S.home.hostScreen}
            </button>
          </div>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
        </section>

        <section className="card" aria-labelledby="games-title">
          <h2 id="games-title" className="card-title">
            {S.games.title}
          </h2>
          <ul className="game-menu">
            {GAMES.map((g) => (
              <li key={g} className="game-item">
                <span className="game-item-name">{S.games.names[g]}</span>
                <span className="muted small">{S.games.blurbs[g]}</span>
                <span className="lbl">{S.games.players(GAME_MIN_PLAYERS[g])}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">{S.games.voteHint}</p>
          <RuleBookButton game={GAMES[0]} />
        </section>

        <section className="card" aria-labelledby="test-title">
          <h2 id="test-title" className="card-title">
            {S.games.testTitle}
          </h2>
          <p className="muted">{S.games.testBody}</p>
          <div className="stack">
            {GAMES.map((g) => (
              <button key={g} type="button" className="btn ghost" disabled={busy !== null} onClick={() => void create(g)}>
                <Icon name="bot" />
                {busy === g ? S.home.creating : S.games.test(S.games.names[g])}
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
