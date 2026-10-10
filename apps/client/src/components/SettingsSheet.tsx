import { useEffect, useRef, type ReactNode } from "react";
import { LIMITS, PROMPT_PACKS, PROMPT_SOURCES, VOTING_MODES, type Settings } from "@dtg/protocol";
import { S } from "../strings.js";
import { Icon } from "./Icon.js";

/** Timer choices offered (all inside the server's limits). */
const PROMPT_TIMES = [30, 45, 60, 90] as const;
const DRAW_TIMES = [60, 90, 120, 180] as const;
const GUESS_TIMES = [20, 30, 40, 60] as const;

/**
 * The host's settings, changed live: each tap is sent to the room at once and everyone's lobby (and
 * the big screen) updates. What is shown always comes from the room, so it is never out of date.
 */
export function SettingsSheet({ settings, playing, onChange, onClose }: { settings: Settings; playing: number; onChange: (s: Partial<Settings>) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // The server caps a game at one round per player (a chain can't come back to someone), minimum 3.
  const cap = Math.max(LIMITS.minGenerations, Math.min(LIMITS.maxGenerations, playing));
  const rounds = Math.min(settings.generations, cap);

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet settings-sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="settings-title" className="card-title">
            {S.settings.title}
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" aria-label={S.lobby.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        <Field label={S.settings.roundsLabel} hint={settings.generations > cap ? S.settings.roundsCapped(rounds, playing) : S.settings.roundsHint}>
          <div className="stepper">
            <button type="button" className="step-btn" aria-label={S.settings.fewer} disabled={settings.generations <= LIMITS.minGenerations} onClick={() => onChange({ generations: settings.generations - 1 })}>
              −
            </button>
            <output className="step-value" aria-live="polite">
              {settings.generations}
            </output>
            <button type="button" className="step-btn" aria-label={S.settings.more} disabled={settings.generations >= LIMITS.maxGenerations} onClick={() => onChange({ generations: settings.generations + 1 })}>
              +
            </button>
          </div>
        </Field>

        <Field label={S.settings.promptsLabel}>
          <Choice name="promptSource" value={settings.promptSource} options={PROMPT_SOURCES.map((v) => ({ value: v, label: S.settings.promptSource[v] }))} onChange={(v) => onChange({ promptSource: v })} />
          <p className="muted small">{S.settings.promptSourceHint[settings.promptSource]}</p>
        </Field>

        {settings.promptSource !== "players" ? (
          <Field label={S.settings.packLabel}>
            <Choice name="pack" value={settings.pack} options={PROMPT_PACKS.map((v) => ({ value: v, label: S.settings.pack[v] }))} onChange={(v) => onChange({ pack: v })} />
          </Field>
        ) : null}

        <Field label={S.settings.timersLabel}>
          {settings.promptSource !== "packs" ? (
            <TimerRow label={S.settings.promptTime} value={settings.promptSeconds} options={PROMPT_TIMES} onChange={(v) => onChange({ promptSeconds: v })} />
          ) : null}
          <TimerRow label={S.settings.drawTime} value={settings.drawSeconds} options={DRAW_TIMES} onChange={(v) => onChange({ drawSeconds: v })} />
          <TimerRow label={S.settings.guessTime} value={settings.guessSeconds} options={GUESS_TIMES} onChange={(v) => onChange({ guessSeconds: v })} />
        </Field>

        <Field label={S.settings.votingLabel}>
          <Choice name="voting" value={settings.voting} options={VOTING_MODES.map((v) => ({ value: v, label: S.settings.votingShort[v] }))} onChange={(v) => onChange({ voting: v })} />
        </Field>

        <label className="switch-row">
          <span>
            <span className="switch-title">{S.settings.family}</span>
            <span className="muted small switch-hint">{S.settings.familyHint}</span>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={settings.familyMode} onChange={(e) => onChange({ familyMode: e.target.checked })} />
        </label>

        <button type="button" className="btn primary big" onClick={onClose}>
          {S.settings.done}
        </button>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <section className="field" aria-label={label}>
      <h3 className="lbl">{label}</h3>
      {children}
      {hint ? <p className="muted small">{hint}</p> : null}
    </section>
  );
}

function Choice<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented wrap" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className="seg" onClick={() => o.value !== value && onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function TimerRow({ label, value, options, onChange }: { label: string; value: number; options: readonly number[]; onChange: (v: number) => void }) {
  // A value set some other way (older room) still shows, as an extra choice.
  const all = options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
  return (
    <div className="timer-row">
      <span className="timer-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {all.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={s === value} className="seg" onClick={() => s !== value && onChange(s)}>
            {S.settings.seconds(s)}
          </button>
        ))}
      </div>
    </div>
  );
}
