import { useEffect, useRef, useState } from "react";
import { sound, THEMES } from "../audio/sound.js";
import type { RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { FullscreenButton } from "./FullscreenButton.js";
import { Icon } from "./Icon.js";

/** Re-renders when the sound settings change. */
function useSoundState(): void {
  const [, force] = useState(0);
  useEffect(() => sound.subscribe(() => force((n) => n + 1)), []);
}

/**
 * The big screen's music control, top right: the note mutes and unmutes everything; the theme button
 * picks lofi, classical, jazz or party. Browsers only allow sound after a click, so the first click or key
 * press anywhere on the page turns it on.
 */
export function SoundControl() {
  useSoundState();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unlock = (): void => sound.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event): void => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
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

  return (
    <div className="sound-ctl" ref={menuRef}>
      {sound.waitingForClick ? <span className="sound-hint">{S.sound.clickForSound}</span> : null}
      <button type="button" className="sound-theme" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        {S.sound.themes[sound.theme]} <span aria-hidden="true">▾</span>
      </button>
      <FullscreenButton className="sound-btn fs" />
      <button
        type="button"
        className={`sound-btn${sound.on ? "" : " off"}`}
        aria-pressed={sound.on}
        aria-label={sound.on ? S.sound.mute : S.sound.unmute}
        title={sound.on ? S.sound.mute : S.sound.unmute}
        onClick={() => sound.setOn(!sound.on)}
      >
        <Icon name={sound.on ? "music" : "musicOff"} size={26} />
      </button>
      {open ? (
        <div className="sound-menu" role="radiogroup" aria-label={S.sound.themeLabel}>
          {THEMES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={t === sound.theme}
              onClick={() => {
                sound.setTheme(t);
                if (!sound.on) sound.setOn(true);
                setOpen(false);
              }}
            >
              {S.sound.themes[t]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Sound effects that follow the room: round starts, the last seconds, each reveal step, unmasks, results. */
export function useRoomSounds(view: RoomView, serverNow: () => number): void {
  const prev = useRef<{ phase: string; round: number; story: number; steps: number; unmask: number; results: boolean }>({
    phase: view.phase,
    round: view.round,
    story: -1,
    steps: 0,
    unmask: -1,
    results: false,
  });

  useEffect(() => {
    const p = prev.current;
    const inRound = view.phase === "prompts" || view.phase === "draw" || view.phase === "guess";
    if (inRound && (p.phase !== view.phase || p.round !== view.round)) sound.play("roundStart");
    const story = view.story;
    if (story) {
      const shown = Math.min(story.steps.length, story.stepAts.length);
      if (story.index !== p.story || shown > p.steps) {
        const newest = story.steps[shown - 1];
        sound.play(newest?.kind === "drawing" ? "drawing" : "step");
      }
      p.story = story.index;
      p.steps = shown;
    }
    if (view.unmask && view.unmask.story !== p.unmask) {
      p.unmask = view.unmask.story;
      sound.play("unmask");
      if (Object.values(view.unmask.reactions).some((r) => r.matched)) setTimeout(() => sound.play("match"), 600);
    }
    if (view.results && !p.results) sound.play("results");
    p.results = view.results !== null;
    p.phase = view.phase;
    p.round = view.round;
    sound.duck(view.phase === "reveal" || view.phase === "unmask");
  }, [view]);
  useImposterSounds(view, serverNow, true, false);

  // Ticks for the last five seconds of a round.
  useEffect(() => {
    if (view.deadline === null || !["prompts", "draw", "guess", "favourite"].includes(view.phase)) return;
    const deadline = view.deadline;
    let last = -1;
    const t = setInterval(() => {
      const sec = Math.ceil((deadline - serverNow()) / 1000);
      if (sec >= 1 && sec <= 5 && sec !== last) {
        last = sec;
        sound.play("tick");
      }
    }, 100);
    return () => clearInterval(t);
  }, [view.deadline, view.phase, serverNow]);
}

/**
 * Imposter's countdown, heard: a tick each second for the last ten seconds, every half second for the
 * last three, and a bell when the round is over. `always` plays it whatever the mute switch says.
 */
function useImposterSounds(view: RoomView, serverNow: () => number, enabled: boolean, always: boolean): void {
  const deadline = view.phase === "imposterRound" ? (view.imposter?.round?.deadline ?? null) : null;
  // The last tick played, kept across a countdown that is shortened so the same moment never ticks twice.
  const last = useRef("");
  useEffect(() => {
    if (!enabled || deadline === null) return;
    const t = setInterval(() => {
      const left = deadline - serverNow();
      if (left <= 0 || left > 10_000) return;
      const slot = left <= 3000 ? `h${Math.ceil(left / 500)}` : `s${Math.ceil(left / 1000)}`;
      if (slot === last.current) return;
      last.current = slot;
      sound.play("tick", always);
    }, 50);
    return () => clearInterval(t);
  }, [enabled, always, deadline, serverNow]);

  const phase = useRef(view.phase);
  useEffect(() => {
    if (enabled && phase.current === "imposterRound" && view.phase === "imposterResult") sound.play("bell", always);
    if (view.phase !== "imposterRound") last.current = "";
    phase.current = view.phase;
  }, [enabled, always, view.phase]);
}

/**
 * Sound on a phone: only Imposter's countdown and bell, and only when no big screen is there to play
 * them. Effects only, never the music. The first tap on the page lets the browser play sound.
 */
export function usePhoneSounds(view: RoomView, serverNow: () => number): void {
  useEffect(() => {
    const unlock = (): void => sound.unlock(false);
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  useImposterSounds(view, serverNow, view.hostScreen === null, true);
}
