import { useEffect, useRef, useState } from "react";
import { S } from "../strings.js";
import type { FocusMode } from "../use-focus-mode.js";
import { Icon } from "./Icon.js";

/** "Play full screen" / "Exit full screen", where the browser has a full-screen mode. */
export function FullscreenToggle({ focus, className }: { focus: FocusMode; className?: string }) {
  if (focus.option !== "fullscreen") return null;
  return (
    <button type="button" className={className ?? "btn ghost"} onClick={focus.active ? focus.exit : focus.enter}>
      <Icon name={focus.active ? "shrink" : "expand"} />
      {focus.active ? S.focus.exit : S.focus.enter}
    </button>
  );
}

/**
 * During a game, when the page is not full screen (never entered, or the player swiped out of it):
 * a slim bar at the top that goes back in with one tap. It can be dismissed for the rest of the game.
 */
export function FullscreenReturnBar({ focus }: { focus: FocusMode }) {
  const [dismissed, setDismissed] = useState(false);
  if (focus.option !== "fullscreen" || focus.active || dismissed) return null;
  return (
    <div className="focus-bar" role="region" aria-label={S.focus.enter}>
      <button type="button" className="focus-bar-go" onClick={focus.enter}>
        <Icon name="expand" size={18} />
        {S.focus.returnBar}
      </button>
      <button type="button" className="focus-bar-x" aria-label={S.focus.dismiss} onClick={() => setDismissed(true)}>
        ×
      </button>
    </div>
  );
}

/** iPhone in Safari: how to get the game without browser bars (before joining, so the seat is made in the app). */
export function HomeScreenTip({ code }: { code: string }) {
  return (
    <details className="tip">
      <summary>{S.focus.iphoneTipTitle}</summary>
      <p className="muted small">{S.focus.iphoneTipBody(code)}</p>
    </details>
  );
}

/** Asked when the player presses back (or swipes back) during a game. */
export function LeaveSheet({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const stayRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    stayRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onStay();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onStay]);

  return (
    <div className="scrim" onClick={onStay}>
      <div className="sheet" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-body" onClick={(e) => e.stopPropagation()}>
        <h2 id="leave-title" className="card-title large">
          {S.focus.leaveTitle}
        </h2>
        <p id="leave-body" className="muted">
          {S.focus.leaveBody}
        </p>
        <button ref={stayRef} type="button" className="btn primary big" onClick={onStay}>
          {S.focus.stay}
        </button>
        <button type="button" className="btn ghost" onClick={onLeave}>
          <Icon name="leave" />
          {S.focus.leave}
        </button>
      </div>
    </div>
  );
}
