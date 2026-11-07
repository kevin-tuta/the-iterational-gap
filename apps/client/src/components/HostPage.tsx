import { useState } from "react";
import { GAMES, type GameId } from "@dtg/protocol";
import { createRoom } from "../api.js";
import { navigate, playerPath, screenPath } from "../route.js";
import { S } from "../strings.js";
import { Icon } from "./Icon.js";

/** Bots that join a "try it on your own" room: enough for the game to start and feel like a game. */
const SOLO_BOTS: Record<GameId, number> = { telephone: 3, tiles: 2, imposter: 3, probe: 2, bluff: 3, things: 3, patch: 3, map: 3, mind: 2, codes: 3, timeline: 3, dial: 3, shade: 3, harvest: 3, towns: 2 };

/**
 * /host: start a room, as its host on this device, as its big screen, or with bots to try a game alone.
 * Host only (behind the host passcode or Cloudflare Access), so whoever sees this page is already signed in, and moving on to the
 * big screen from here needs no new sign-in.
 */
export function HostPage() {
  const [busy, setBusy] = useState<"play" | "screen" | GameId | null>(null);
  const [error, setError] = useState<string | null>(null);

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

        <button type="button" className="btn ghost" onClick={() => navigate("/suggestions")}>
          💡 {S.suggest.seeAll}
        </button>

        <button type="button" className="btn ghost" onClick={() => navigate("/")}>
          {S.home.hostBack}
        </button>
      </div>
    </main>
  );
}
