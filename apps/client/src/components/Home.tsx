import { useState, type FormEvent } from "react";
import { GAMES } from "@dtg/protocol";
import { HOST_PATH, cleanCodeInput, goToHostOnly, navigate, playerPath, screenPath } from "../route.js";
import { S } from "../strings.js";
import { playerRange } from "./GamePicker.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/** The front page: join a room, or open the host page to start one. The host picks the game in the room's lobby. */
export function Home() {
  const [code, setCode] = useState("");
  const ready = code.length === 4;

  const join = (e: FormEvent): void => {
    e.preventDefault();
    if (ready) navigate(playerPath(code));
  };

  return (
    <main className="page">
      <div className="shell home">
        <header className="brand">
          <span className="mark" aria-hidden="true">
            <Icon name="pen" size={26} />
          </span>
          <div>
            <h1 className="title">{S.appName}</h1>
          </div>
        </header>
        <p className="tagline">{S.tagline}</p>

        <div className="home-start">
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
              <button type="button" className="btn ghost" disabled={!ready} onClick={() => goToHostOnly(screenPath(code))}>
                {S.home.joinBigScreen}
              </button>
            </div>
          </form>

          <section className="card">
            <h2 className="card-title">{S.home.hostTitle}</h2>
            <p className="muted">{S.home.hostIntro}</p>
            <div className="stack">
              <button type="button" className="btn primary" onClick={() => goToHostOnly(HOST_PATH)}>
                {S.home.hostOpen}
              </button>
            </div>
          </section>
        </div>

        <section className="card" aria-labelledby="games-title">
          <h2 id="games-title" className="card-title">
            {S.games.title}
          </h2>
          <ul className="game-menu">
            {GAMES.map((g) => (
              <li key={g} className="game-item">
                <span className="game-item-name">{S.games.names[g]}</span>
                <span className="muted small">{S.games.blurbs[g]}</span>
                <span className="lbl">{playerRange(g)}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">{S.games.pickHint}</p>
          <RuleBookButton game={GAMES[0]} />
        </section>
      </div>
    </main>
  );
}
