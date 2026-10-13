import type { GameId } from "@dtg/protocol";
import type { RoomView } from "../room-state.js";
import { S, settingsLabels } from "../strings.js";

/** One game's settings as a row of short labels. They follow the room, so a change by the host shows up here at once. */
export function SettingsSummary({ view, game, className }: { view: RoomView; game: GameId; className?: string }) {
  const labels = settingsLabels(view.settings, game);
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
