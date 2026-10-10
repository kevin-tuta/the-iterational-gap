import { useEffect, useState } from "react";
import { fullscreenSupported, isFullscreen, onFullscreenChange, toggleFullscreen } from "../fullscreen.js";
import { S } from "../strings.js";
import { Icon } from "./Icon.js";

/** Enter or leave full screen. Renders nothing where the browser can't do it (iPhone). */
export function FullscreenButton({ className }: { className?: string }) {
  const [on, setOn] = useState(isFullscreen);
  useEffect(() => onFullscreenChange(() => setOn(isFullscreen())), []);
  if (!fullscreenSupported()) return null;
  const label = on ? S.fullscreen.exit : S.fullscreen.enter;
  return (
    <button type="button" className={className ?? "icon-btn fs-btn"} aria-label={label} title={label} onClick={() => void toggleFullscreen()}>
      <Icon name={on ? "fullscreenExit" : "fullscreen"} size={22} />
    </button>
  );
}
