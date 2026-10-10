import { useEffect, useRef, useState } from "react";
import { PRESET_AVATARS, type Avatar } from "@dtg/protocol";
import { DrawingEngine, avatarDrawing, type EngineState, type Tool } from "@dtg/drawing";
import { PRESET_LABELS } from "../preset-avatars.js";
import { S } from "../strings.js";
import { AvatarImage } from "./Avatar.js";
import { Icon } from "./Icon.js";

/** Colours offered when drawing an avatar (a short list keeps it quick on a phone). */
const COLORS = ["#111214", "#ffffff", "#d93b3b", "#f5a524", "#f7e14b", "#3fb950", "#2f81f7", "#8957e5", "#8b5a2b", "#f48fb1"] as const;
/** Brush sizes in engine units (thousandths of the canvas width): thin, medium, thick. */
const SIZES = [{ px: 8, label: S.avatar.thin }, { px: 18, label: S.avatar.medium }, { px: 36, label: S.avatar.thick }] as const;
const TOOLS: { tool: Tool; icon: "pen" | "fill" | "eraser"; label: string }[] = [
  { tool: "pen", icon: "pen", label: S.avatar.pen },
  { tool: "fill", icon: "fill", label: S.avatar.fill },
  { tool: "eraser", icon: "eraser", label: S.avatar.eraser },
];

/**
 * Choose an avatar: one of the ready-made ones, or draw your own with the game's drawing tools.
 * `onPick` gets the avatar the moment it is chosen; the sheet then closes.
 */
export function AvatarPicker({ current, name, onPick, onClose }: { current: Avatar | null; name: string; onPick: (a: Avatar) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"pick" | "draw">(current?.kind === "drawn" ? "draw" : "pick");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet avatar-sheet" role="dialog" aria-modal="true" aria-labelledby="avatar-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="avatar-title" className="card-title">
            {S.avatar.title}
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" aria-label={S.lobby.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="segmented" role="tablist" aria-label={S.avatar.title}>
          <button type="button" role="tab" aria-selected={tab === "pick"} className="seg" onClick={() => setTab("pick")}>
            {S.avatar.pickTab}
          </button>
          <button type="button" role="tab" aria-selected={tab === "draw"} className="seg" onClick={() => setTab("draw")}>
            {S.avatar.drawTab}
          </button>
        </div>
        {tab === "pick" ? (
          <ul className="preset-grid" role="tabpanel">
            {PRESET_AVATARS.map((id) => {
              const selected = current?.kind === "preset" && current.id === id;
              return (
                <li key={id}>
                  <button type="button" className="preset" aria-pressed={selected} aria-label={PRESET_LABELS[id]} onClick={() => onPick({ kind: "preset", id })}>
                    <AvatarImage avatar={{ kind: "preset", id }} name={name} colorKey={id} size={64} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <AvatarDrawer initial={current?.kind === "drawn" ? current : null} onUse={onPick} />
        )}
      </div>
    </div>
  );
}

function AvatarDrawer({ initial, onUse }: { initial: Extract<Avatar, { kind: "drawn" }> | null; onUse: (a: Avatar) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<DrawingEngine | null>(null);
  const [state, setState] = useState<EngineState | null>(null);
  const [tooBusy, setTooBusy] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const engine = new DrawingEngine(host, { margin: 0 });
    engineRef.current = engine;
    if (initial) engine.load(initial.drawing);
    engine.setSize(SIZES[1].px);
    const off = engine.on((s) => {
      setState({ ...s });
      setTooBusy(false);
    });
    setState({ ...engine.state });
    return () => {
      off();
      engine.destroy();
      engineRef.current = null;
    };
  }, [initial]);

  const use = (): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const drawing = avatarDrawing(engine.getDrawing());
    if (!drawing) {
      setTooBusy(true);
      return;
    }
    onUse({ kind: "drawn", drawing });
  };

  const e = engineRef.current;
  return (
    <div className="drawer" role="tabpanel">
      <div className="avatar-canvas" ref={hostRef} />
      <div className="draw-tools" role="toolbar" aria-label={S.avatar.tools}>
        {TOOLS.map((t) => (
          <button key={t.tool} type="button" className="tool-btn" aria-label={t.label} aria-pressed={state?.tool === t.tool} onClick={() => e?.setTool(t.tool)}>
            <Icon name={t.icon} />
          </button>
        ))}
        <span className="tool-gap" />
        {SIZES.map((s) => (
          <button key={s.px} type="button" className="tool-btn" aria-label={s.label} aria-pressed={state?.sizePx === s.px} onClick={() => e?.setSize(s.px)}>
            <span className="dot" style={{ width: 4 + s.px / 3, height: 4 + s.px / 3 }} />
          </button>
        ))}
        <span className="tool-gap" />
        <button type="button" className="tool-btn" aria-label={S.avatar.undo} disabled={!state?.canUndo} onClick={() => e?.undo()}>
          <Icon name="undo" />
        </button>
        <button type="button" className="tool-btn" aria-label={S.avatar.clear} disabled={state?.empty ?? true} onClick={() => e?.clear()}>
          <Icon name="trash" />
        </button>
      </div>
      <div className="swatches" role="radiogroup" aria-label={S.avatar.colour}>
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            className="swatch"
            aria-checked={state?.color === c}
            aria-label={c}
            style={{ background: c }}
            onClick={() => {
              e?.setColor(c);
              if (state?.tool === "eraser") e?.setTool("pen");
            }}
          />
        ))}
      </div>
      {tooBusy ? (
        <p className="error small" role="alert">
          {S.avatar.tooBusy}
        </p>
      ) : null}
      <button type="button" className="btn primary big" disabled={state?.empty ?? true} onClick={use}>
        {S.avatar.useDrawing}
      </button>
    </div>
  );
}
