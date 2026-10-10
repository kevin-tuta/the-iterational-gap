import { useEffect, useState, type ReactNode } from "react";

/** A button that needs a second tap within three seconds, for actions that are annoying to do by accident. */
export function ConfirmButton(props: { label: ReactNode; armedLabel: ReactNode; ariaLabel?: string; armedAriaLabel?: string; className?: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={`${props.className ?? ""}${armed ? " armed" : ""}`}
      aria-label={armed ? (props.armedAriaLabel ?? props.ariaLabel) : props.ariaLabel}
      onClick={() => {
        if (armed) {
          setArmed(false);
          props.onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? props.armedLabel : props.label}
    </button>
  );
}
