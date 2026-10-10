import { useEffect, useRef, useState } from "react";
import { joinUrl, readableJoinUrl } from "../join-url.js";
import { S } from "../strings.js";
import type { JoinBase } from "../use-join-base.js";
import { AddressFix } from "./AddressFix.js";
import { Icon } from "./Icon.js";
import { QrCode } from "./QrCode.js";

/** A bottom sheet with the QR code and link, so any player can invite more people from their phone. */
export function InviteSheet({ code, joinBase, onClose }: { code: string; joinBase: JoinBase; onClose: () => void }) {
  const url = joinUrl(joinBase.base, code);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const canShare = typeof navigator.share === "function";

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard needs https; the link is shown on screen to copy by hand.
    }
  };
  const share = async (): Promise<void> => {
    try {
      await navigator.share({ title: S.appName, url });
    } catch {
      // Cancelled.
    }
  };

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="invite-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="invite-title" className="card-title">
            {S.lobby.inviteTitle}
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" aria-label={S.lobby.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <p className="muted">{S.lobby.inviteBody}</p>
        <QrCode text={url} label={`QR code to join room ${code}`} className="qr sheet-qr" />
        <p className="join-url" aria-live="polite">
          {readableJoinUrl(joinBase.base, code)}
        </p>
        <div className="row">
          <button type="button" className="btn ghost grow" onClick={() => void copy()}>
            <Icon name={copied ? "check" : "link"} />
            {copied ? S.lobby.copied : S.lobby.copyLink}
          </button>
          {canShare ? (
            <button type="button" className="btn primary grow" onClick={() => void share()}>
              <Icon name="share" />
              {S.lobby.share}
            </button>
          ) : null}
        </div>
        <AddressFix joinBase={joinBase} />
      </div>
    </div>
  );
}
