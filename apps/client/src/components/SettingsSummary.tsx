import { resolveModes, type GameId } from "@dtg/protocol";
import { playingPlayers, type RoomView } from "../room-state.js";
import { S, settingsLabels } from "../strings.js";

/** One game's settings as a row of short labels, as the game will play them. They follow the room, so a change by the host shows up here at once. */
export function SettingsSummary({ view, game, className }: { view: RoomView; game: GameId; className?: string }) {
  const labels = settingsLabels(resolveModes(game, view.settings, playingPlayers(view).length).settings, game);
  return (
    <section className={className ?? "settings"} aria-label={S.settings.title}>
      <ul className="chips">
        {labels.map((label) => (
          <li key={label} className="chip-label">
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
