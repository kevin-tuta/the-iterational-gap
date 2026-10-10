import { useState, type FormEvent } from "react";
import type { JoinBase } from "../use-join-base.js";
import { S } from "../strings.js";

/**
 * Shown on a development machine, where the page is open at "localhost" and the QR code would be
 * useless to a phone. Lets the host type the computer's network address; it is remembered.
 */
export function AddressFix({ joinBase }: { joinBase: JoinBase }) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);

  if (!joinBase.needsAddress) {
    if (!joinBase.overridden) return null;
    return (
      <p className="muted small address-note">
        <button type="button" className="linkish" onClick={() => joinBase.setAddress("")}>
          {S.screen.fixAddressReset}
        </button>
      </p>
    );
  }

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    setBad(!joinBase.setAddress(text));
  };

  return (
    <form className="address-fix" onSubmit={submit}>
      <strong>{S.screen.fixAddressTitle}</strong>
      <p className="muted small">{S.screen.fixAddressBody}</p>
      <label className="sr-only" htmlFor="join-address">
        {S.screen.fixAddressLabel}
      </label>
      <div className="row">
        <input
          id="join-address"
          className="input compact"
          value={text}
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="192.168.1.20:8787"
          aria-invalid={bad}
          onChange={(e) => {
            setText(e.target.value);
            setBad(false);
          }}
        />
        <button type="submit" className="btn ghost compact">
          {S.screen.fixAddressSet}
        </button>
      </div>
      {bad ? (
        <p className="error small" role="alert">
          {S.screen.fixAddressBad}
        </p>
      ) : null}
    </form>
  );
}
