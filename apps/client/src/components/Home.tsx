import { useState, type FormEvent } from "react";
import { createRoom } from "../api.js";
import { cleanCodeInput, navigate, playerPath, screenPath } from "../route.js";
import { S } from "../strings.js";
import { Icon } from "./Icon.js";

export function Home() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"play" | "screen" | "solo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = code.length === 4;

  const create = async (as: "play" | "screen" | "solo"): Promise<void> => {
    setBusy(as);
    setError(null);
    const result = await createRoom();
    if (!result.ok) {
      setBusy(null);
      setError(result.reason === "rateLimited" ? S.home.createRateLimited : S.home.createFailed);
      return;
    }
    navigate(as === "screen" ? screenPath(result.code) : as === "solo" ? `${playerPath(result.code)}?bots=3` : playerPath(result.code));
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

        <section className="card">
          <h2 className="card-title">{S.home.soloTitle}</h2>
          <p className="muted">{S.home.soloBody}</p>
          <button type="button" className="btn ghost" disabled={busy !== null} onClick={() => void create("solo")}>
            <Icon name="bot" />
            {busy === "solo" ? S.home.creating : S.home.soloPlay}
          </button>
        </section>
      </div>
    </main>
  );
}
