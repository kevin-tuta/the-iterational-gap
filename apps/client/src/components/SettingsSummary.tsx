import type { RoomView } from "../room-state.js";
import { playingPlayers } from "../room-state.js";
import { S, settingsLabels } from "../strings.js";

/** The host's settings as a row of short labels. They follow the room, so a change by the host shows up here at once. */
export function SettingsSummary({ view, className }: { view: RoomView; className?: string }) {
  const labels = settingsLabels(view.settings, playingPlayers(view).length);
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
