import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { EMOJI, EMOJI_GLYPHS, isAnimated, LIMITS, type Emoji, type PlayerId, type StoryStep } from "@dtg/protocol";
import { timerRingSvg } from "@dtg/ui";
import { clock, useTimeLeft } from "../game-hooks.js";
import type { EmojiBurst } from "../room-state.js";
import { S } from "../strings.js";
import { DrawingCanvas } from "./DrawingCanvas.js";
import { FullscreenButton } from "./FullscreenButton.js";
import { TimerSounds, useCountdownTicks } from "./SoundControl.js";

/** The countdown ring from the mockups, with the time in the middle. Turns red for the last ten seconds. */
export function Countdown({ deadline, totalMs, serverNow, size = 52 }: { deadline: number | null; totalMs: number; serverNow: () => number; size?: number }) {
  const left = useTimeLeft(deadline, serverNow);
  useCountdownTicks(deadline, serverNow, useContext(TimerSounds));
  if (left === null) return null;
  const sec = Math.ceil(left / 1000);
  return (
    <div className={`ring${sec <= 10 ? " low" : ""}`} style={{ width: size, height: size }} role="timer" aria-label={S.game.timeLeft(sec)}>
      {/* The ring is our own constant SVG, never user input. */}
      <span className="ring-svg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: timerRingSvg(totalMs > 0 ? left / totalMs : 0, size) }} />
      <span className="ring-text">{clock(left)}</span>
    </div>
  );
}

/** The top line of every game screen: what to do, which round, and the timer. */
export function GameHeader(props: { label: string; title?: ReactNode; deadline?: number | null; totalMs?: number; serverNow: () => number }) {
  return (
    <header className="game-head">
      <div className="game-head-text">
        <div className="lbl">{props.label}</div>
        {props.title ? <h1 className="game-title">{props.title}</h1> : null}
      </div>
      <FullscreenButton />
      {props.deadline !== undefined ? <Countdown deadline={props.deadline} totalMs={props.totalMs ?? 0} serverNow={props.serverNow} /> : null}
    </header>
  );
}

export function Progress({ done, total, big }: { done: number; total: number; big?: boolean }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className={`progress${big ? " big" : ""}`}>
      <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={S.game.progress(done, total)}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="progress-text">{S.game.progress(done, total)}</span>
    </div>
  );
}

/** One step of a story: the prompt, a drawing (playing if `playFrom` is given) or a guess. */
export function StepCard(props: {
  step: StoryStep;
  playFrom?: number | null;
  author?: string | null;
  current?: boolean;
  big?: boolean;
  children?: ReactNode;
}) {
  const { step } = props;
  const kindLabel = step.kind === "prompt" ? S.game.prompt : step.kind === "drawing" ? S.game.drew : S.game.guessed;
  return (
    <article className={`step-card ${step.kind}${props.current ? " current" : ""}${props.big ? " big" : ""}`}>
      <div className="step-meta">
        <span className="lbl">
          {kindLabel}
          {step.kind === "drawing" && isAnimated(step.drawing) ? <span className="frames-tag">{S.game.frames((step.drawing.frames?.length ?? 0) + 1)}</span> : null}
        </span>
        {props.author ? <span className="step-author">{props.author}</span> : null}
      </div>
      {step.kind === "drawing" ? (
        <DrawingCanvas drawing={step.drawing} playFrom={props.playFrom ?? null} className="step-drawing" label={props.author ? `Drawing by ${props.author}` : "A drawing"} />
      ) : (
        <p className={`step-text${step.kind === "prompt" ? " prompt" : ""}`}>{step.text.trim() === "" ? S.game.noGuess : `“${step.text}”`}</p>
      )}
      {props.children}
    </article>
  );
}

/**
 * Emoji reactions: taps are sent at once when allowed, otherwise batched until the rate limit allows
 * (the server takes one bundle per player every two seconds).
 */
export function EmojiBar({ send }: { send: (counts: Partial<Record<Emoji, number>>) => void }) {
  const pending = useRef<Partial<Record<Emoji, number>>>({});
  const lastSent = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const flush = (): void => {
    timer.current = null;
    const counts = pending.current;
    pending.current = {};
    if (Object.keys(counts).length === 0) return;
    lastSent.current = Date.now();
    send(counts);
  };

  const tap = (e: Emoji): void => {
    pending.current[e] = Math.min(50, (pending.current[e] ?? 0) + 1);
    const wait = lastSent.current + LIMITS.reactionGapMs + 50 - Date.now();
    if (wait <= 0) flush();
    else if (!timer.current) timer.current = setTimeout(flush, wait);
  };

  return (
    <div className="emoji-bar" role="group" aria-label={S.game.emojiBar}>
      {EMOJI.map((e) => (
        <button key={e} type="button" className="emoji-btn" aria-label={e} onClick={() => tap(e)}>
          {EMOJI_GLYPHS[e]}
        </button>
      ))}
    </div>
  );
}

interface Floater {
  id: number;
  glyph: string;
  left: number;
  delay: number;
}

/** Emoji from everyone, floating up the screen. Purely decorative. */
export function EmojiRain({ burst }: { burst: EmojiBurst | null }) {
  const [items, setItems] = useState<Floater[]>([]);
  const seq = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    if (!burst) return;
    const added: Floater[] = [];
    for (const e of EMOJI) {
      const n = Math.min(8, burst.counts[e] ?? 0);
      for (let i = 0; i < n; i++) added.push({ id: ++seq.current, glyph: EMOJI_GLYPHS[e], left: 5 + Math.random() * 90, delay: Math.random() * 600 });
    }
    if (added.length === 0) return;
    setItems((cur) => [...cur.slice(-40), ...added]);
    const ids = new Set(added.map((a) => a.id));
    const t = setTimeout(() => {
      timers.current.delete(t);
      setItems((cur) => cur.filter((x) => !ids.has(x.id)));
    }, 3200);
    timers.current.add(t);
  }, [burst]);
  return (
    <div className="emoji-rain" aria-hidden="true">
      {items.map((f) => (
        <span key={f.id} className="floater" style={{ left: `${f.left}%`, animationDelay: `${f.delay}ms` }}>
          {f.glyph}
        </span>
      ))}
    </div>
  );
}

/** Name lookups for authors, with the same "Someone" fallback everywhere. */
export type NameOf = (id: PlayerId | null | undefined) => string;
