import type { ReactNode } from "react";
import { navigate } from "../route.js";
import type { Fatal } from "../room-state.js";
import { S, fatalText } from "../strings.js";

/** A centred message with an optional action: loading, not found, connection ended. */
export function Message(props: { title: string; body?: string; action?: { label: string; onClick: () => void }; busy?: boolean; big?: boolean }) {
  return (
    <main className={`page center${props.big ? " big" : ""}`}>
      <div className="message" role="alert" aria-live="polite">
        {props.busy ? <span className="spinner large" aria-hidden="true" /> : null}
        <h1 className="message-title">{props.title}</h1>
        {props.body ? <p className="muted">{props.body}</p> : null}
        {props.action ? (
          <button type="button" className="btn primary" onClick={props.action.onClick}>
            {props.action.label}
          </button>
        ) : null}
      </div>
    </main>
  );
}

export const goHome = (): void => navigate("/");

/** The full-page message for a connection that ended for good (kicked, room full, room closed, old version…). */
export function FatalScreen({ fatal, big }: { fatal: Fatal; big?: boolean }) {
  const text = fatalText(fatal.code);
  // Refreshing re-runs the join: for an old version it loads the new code, for "open somewhere else" it takes the seat back.
  const reload = fatal.code === "version" || fatal.code === "notAllowed" || fatal.code === "badToken";
  return <Message big={big ?? false} title={text.title} body={text.body} action={{ label: text.action, onClick: reload ? () => window.location.reload() : goHome }} />;
}

export function Splash({ text, showExit, big }: { text: string; showExit?: boolean; big?: boolean }) {
  return (
    <Message
      big={big ?? false}
      busy
      title={text}
      {...(showExit ? { action: { label: S.join.home, onClick: goHome } } : {})}
    />
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={`page ${className ?? ""}`}>{children}</main>;
}
