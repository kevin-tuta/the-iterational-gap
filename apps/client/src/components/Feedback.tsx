import { useEffect } from "react";
import type { ConnectionStatus } from "../net/connection.js";
import type { Notice } from "../room-state.js";
import { S } from "../strings.js";

/** A strip across the top while the socket is down. It says so in words as well as colour. */
export function ReconnectBanner({ status, welcomed }: { status: ConnectionStatus; welcomed: boolean }) {
  if (!welcomed || (status !== "reconnecting" && status !== "connecting")) return null;
  return (
    <div className="banner" role="status">
      <span className="spinner" aria-hidden="true" />
      {S.join.reconnecting}
    </div>
  );
}

/** A refused request, shown for a few seconds. */
export function Toast({ notice, onDismiss }: { notice: Notice | null; onDismiss: () => void }) {
  const id = notice?.id;
  useEffect(() => {
    if (id === undefined) return;
    const t = setTimeout(onDismiss, 5000);
    return () => clearTimeout(t);
  }, [id, onDismiss]);
  if (!notice) return null;
  return (
    <div className="toast" role="status">
      <span>{notice.message}</span>
      <button type="button" className="toast-x" aria-label={S.notices.dismiss} onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}
