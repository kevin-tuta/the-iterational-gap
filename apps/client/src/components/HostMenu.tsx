import { useEffect, useRef, useState } from "react";
import type { PlayerId } from "@dtg/protocol";
import { hostOf, presentPlayers, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";

/**
 * The big screen's host menu, there in the lobby and all through a game: who holds the host crown, and
 * everyone who could take it (people who are connected; never bots). One tap hands it over.
 */
export function HostMenu({ view, onMakeHost }: { view: RoomView; onMakeHost: (player: PlayerId) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const host = hostOf(view);
  const active = presentPlayers(view).filter((p) => p.connected && !p.bot);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (active.length === 0) return null;
  return (
    <div className="host-menu" ref={ref}>
      <button type="button" className="sound-theme host-menu-btn" aria-haspopup="true" aria-expanded={open} aria-label={S.screen.hostMenu(host?.name ?? null)} onClick={() => setOpen(!open)}>
        <Icon name="crown" size={18} />
        <span className="sound-theme-name">{host?.name ?? S.screen.pickHost}</span> <span aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className="sound-menu">
          <p className="sound-menu-head">{S.screen.pickHost}</p>
          <div role="radiogroup" aria-label={S.screen.pickHost}>
            {active.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={p.id === view.hostId}
                onClick={() => {
                  if (p.id !== view.hostId) onMakeHost(p.id);
                  setOpen(false);
                }}
              >
                <span className="host-menu-who">
                  <Avatar player={p} size={28} />
                  <span>{p.name}</span>
                </span>
                {p.id === view.hostId ? <Icon name="crown" size={18} /> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
