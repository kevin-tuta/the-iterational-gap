import { createContext, useEffect, useRef, useState } from "react";
import { parseLibrary, type ListChoice } from "../audio/library.js";
import { sound, THEMES } from "../audio/sound.js";
import type { RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { FullscreenButton } from "./FullscreenButton.js";
import { Icon } from "./Icon.js";

/** Re-renders when the sound settings change. */
function useSoundState(): void {
  const [, force] = useState(0);
  useEffect(() => sound.subscribe(() => force((n) => n + 1)), []);
}

/**
 * The big screen's music control, top right: the note mutes and unmutes everything; the music button
 * picks a built-in theme (lofi, classical, jazz or party) or a playlist from the music folder, with shuffle
 * and next song. Browsers only allow sound after a click, so the first click or key
 * press anywhere on the page turns it on.
 */
export function SoundControl({ onEndGame }: { onEndGame?: (() => void) | null }) {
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

  // The songs in the music folder, as the build listed them (none when the list is missing).
  useEffect(() => {
    let live = true;
    fetch("/music/index.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: unknown) => {
        if (live) sound.setLibrary(parseLibrary(j));
      })
      .catch(() => undefined);
    return () => {
      live = false;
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

  const pick = (choose: () => void): void => {
    choose();
    if (!sound.on) sound.setOn(true);
    setOpen(false);
  };

  return (
    <div className="sound-ctl" ref={menuRef}>
      {sound.waitingForClick ? <span className="sound-hint">{S.sound.clickForSound}</span> : null}
      {onEndGame ? (
        <ConfirmButton
          className="sound-theme end-game"
          label={<><Icon name="leave" size={18} /> {S.screen.endGame}</>}
          armedLabel={S.screen.endGameConfirm}
          ariaLabel={S.screen.endGameLabel}
          armedAriaLabel={S.screen.endGameConfirmLabel}
          onConfirm={onEndGame}
        />
      ) : null}
      <button type="button" className="sound-theme" aria-haspopup="true" aria-expanded={open} title={sound.nowPlaying ?? undefined} onClick={() => setOpen(!open)}>
        <span className="sound-theme-name">{listName(sound.list) ?? S.sound.themes[sound.theme]}</span> <span aria-hidden="true">▾</span>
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
        <div className="sound-menu">
          <div role="radiogroup" aria-label={S.sound.themeLabel}>
            {sound.songs.length ? <p className="sound-menu-head">{S.sound.builtIn}</p> : null}
            {THEMES.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={sound.list === null && t === sound.theme} onClick={() => pick(() => sound.setTheme(t))}>
                {S.sound.themes[t]}
              </button>
            ))}
            {sound.songs.map((g) => (
              <div key={g.name} className="sound-menu-genre">
                <p className="sound-menu-head">{g.name}</p>
                {g.playlists.length > 1 ? (
                  <button type="button" role="radio" aria-checked={same(sound.list, { genre: g.name, playlist: null })} onClick={() => pick(() => sound.setList({ genre: g.name, playlist: null }))}>
                    {S.sound.allOf(g.name)}
                  </button>
                ) : null}
                {g.playlists.map((p) => (
                  <button key={p.name} type="button" role="radio" aria-checked={same(sound.list, { genre: g.name, playlist: p.name })} onClick={() => pick(() => sound.setList({ genre: g.name, playlist: p.name }))}>
                    {p.name} <span className="sound-menu-count">{p.tracks.length}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
          {sound.list ? (
            <div className="sound-menu-player">
              {sound.nowPlaying ? (
                <p className="sound-now" aria-live="polite">
                  {S.sound.nowPlaying(sound.nowPlaying)}
                </p>
              ) : null}
              <div className="sound-menu-row">
                <button type="button" role="switch" aria-checked={sound.shuffle} className="sound-shuffle" onClick={() => sound.setShuffle(!sound.shuffle)}>
                  {sound.shuffle ? S.sound.shuffled : S.sound.inOrder}
                </button>
                <button type="button" className="sound-next" onClick={() => sound.next()}>
                  {S.sound.next}
                </button>
              </div>
            </div>
          ) : sound.songs.length === 0 ? (
            <p className="sound-menu-tip">{S.sound.addYourOwn}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const same = (a: ListChoice | null, b: ListChoice): boolean => a !== null && a.genre === b.genre && a.playlist === b.playlist;
const listName = (l: ListChoice | null): string | null => (l ? (l.playlist ?? S.sound.allOf(l.genre)) : null);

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
  // The room's own timer ticks even while no countdown is on screen; every on-screen countdown ticks too (see Countdown).
  useCountdownTicks(view.deadline, serverNow, { on: true, always: false });
}

/** Whether countdowns on this page tick: the big screen's do (with its mute switch); a phone's only when there is no big screen. */
export const TimerSounds = createContext<{ on: boolean; always: boolean }>({ on: false, always: false });

/** Ticks for the last ten seconds before a server-time deadline. */
export function useCountdownTicks(deadline: number | null, serverNow: () => number, mode: { on: boolean; always: boolean }): void {
  const { on, always } = mode;
  useEffect(() => {
    if (!on || deadline === null) return;
    const t = setInterval(() => sound.countdown(deadline, deadline - serverNow(), always), 50);
    return () => clearInterval(t);
  }, [on, always, deadline, serverNow]);
}

/**
 * Imposter's countdown, heard: a tick each second for the last ten seconds, every half second for the
 * last three, and a bell when the round is over. `always` plays it whatever the mute switch says.
 */
function useImposterSounds(view: RoomView, serverNow: () => number, enabled: boolean, always: boolean): void {
  const deadline = view.phase === "imposterRound" ? (view.imposter?.round?.deadline ?? null) : null;
  useCountdownTicks(deadline, serverNow, { on: enabled, always });

  const phase = useRef(view.phase);
  useEffect(() => {
    if (enabled && phase.current === "imposterRound" && view.phase === "imposterResult") sound.play("bell", always);
    phase.current = view.phase;
  }, [enabled, always, view.phase]);
}

/** Tile Towns: a ding (and a buzz, where the phone can) when the turn comes round to you. */
function useTownsTurnDing(view: RoomView): void {
  const st = view.towns?.state;
  const mine = view.phase === "townsTurn" && st !== undefined && st !== null && st.current === view.you;
  const turn = mine ? st.turn : null;
  useEffect(() => {
    if (turn === null) return;
    sound.play("ding", true);
    try {
      navigator.vibrate?.(120);
    } catch {
      // Not every phone can buzz.
    }
  }, [turn]);
}

/**
 * Sound on a phone: Imposter's countdown and bell when no big screen is there to play them, and Tile Towns'
 * ding when it's your turn. Effects only, never the music. The first tap on the page lets the browser play sound.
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
  useTownsTurnDing(view);
}
