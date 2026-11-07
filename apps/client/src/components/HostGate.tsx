import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { hostLogin, hostSession, type HostSession } from "../api.js";
import { S } from "../strings.js";
import { Message, Splash, goHome } from "./Screens.js";

/**
 * In front of the host page and the big screen: when the server has a host passcode and this device hasn't
 * given it yet, asks for it once (the server then remembers the device with a cookie). Without a passcode set,
 * or once signed in, it shows what it wraps straight away.
 */
export function HostGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<HostSession | "checking">("checking");
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void hostSession().then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, []);

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (passcode.trim() === "") return;
    setBusy(true);
    setError(null);
    const result = await hostLogin(passcode);
    setBusy(false);
    if (result === "ok") return setState("ok");
    setError(result === "wrong" ? S.hostGate.wrong : result === "rateLimited" ? S.hostGate.rateLimited : S.hostGate.failed);
  };

  if (state === "ok") return <>{children}</>;
  if (state === "checking") return <Splash text={S.hostGate.checking} />;
  if (state === "forbidden") return <Message title={S.hostGate.forbiddenTitle} body={S.hostGate.forbiddenBody} action={{ label: S.join.home, onClick: goHome }} />;
  if (state === "unreachable") return <Message title={S.hostGate.unreachableTitle} body={S.hostGate.unreachableBody} action={{ label: S.hostGate.retry, onClick: () => window.location.reload() }} />;
  return (
    <main className="page center">
      <form className="shell card" onSubmit={(e) => void submit(e)}>
        <h1 className="card-title">{S.hostGate.title}</h1>
        <p className="muted">{S.hostGate.body}</p>
        <label className="lbl" htmlFor="host-passcode">
          {S.hostGate.label}
        </label>
        <input
          id="host-passcode"
          className="input"
          type="password"
          autoComplete="current-password"
          value={passcode}
          aria-invalid={error !== null}
          autoFocus
          onChange={(e) => setPasscode(e.target.value)}
        />
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="btn primary" disabled={busy || passcode.trim() === ""}>
          {busy ? S.hostGate.checking : S.hostGate.submit}
        </button>
        <button type="button" className="linkish centered" onClick={goHome}>
          {S.hostGate.back}
        </button>
      </form>
    </main>
  );
}
