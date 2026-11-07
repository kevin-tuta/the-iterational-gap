import { useEffect, useRef, useState, type FormEvent } from "react";
import { deleteSuggestion, listSuggestions, sendSuggestion, type Suggestion, type SuggestionKind } from "../api.js";
import { S } from "../strings.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Icon } from "./Icon.js";
import { Page } from "./Screens.js";

const KINDS: SuggestionKind[] = ["game", "feature", "bug"];
const TEXT_MAX = 600;

/** A bottom sheet in the lobby: pick game idea, feature or bug, write it, send. The owner reads them all later at /suggestions. */
export function SuggestSheet({ name, room, onClose }: { name: string | null; room: string | null; onClose: () => void }) {
  const [kind, setKind] = useState<SuggestionKind>("game");
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "rateLimited" | "failed">("idle");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const ready = text.trim().length >= 3;

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!ready || state === "sending") return;
    setState("sending");
    const result = await sendSuggestion({ kind, text: text.trim(), name, room });
    if (result === "ok") {
      setState("sent");
      setText("");
    } else setState(result);
  };

  return (
    <div className="scrim" onClick={onClose}>
      <form className="sheet" role="dialog" aria-modal="true" aria-labelledby="suggest-title" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)}>
        <div className="sheet-head">
          <h2 id="suggest-title" className="card-title">
            {S.suggest.title}
          </h2>
          <button type="button" className="icon-btn" aria-label={S.lobby.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <p className="muted small">{S.suggest.body}</p>
        <div className="suggest-kinds" role="radiogroup" aria-label={S.suggest.kindLabel}>
          {KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={`chip${kind === k ? " on" : ""}`} onClick={() => setKind(k)}>
              {S.suggest.kinds[k]}
            </button>
          ))}
        </div>
        <textarea
          ref={inputRef}
          className="input suggest-text"
          value={text}
          maxLength={TEXT_MAX}
          rows={4}
          placeholder={S.suggest.placeholder[kind]}
          aria-label={S.suggest.kinds[kind]}
          onChange={(e) => {
            setText(e.target.value);
            if (state !== "sending") setState("idle");
          }}
        />
        {state === "sent" ? (
          <p className="suggest-thanks" role="status">
            {S.suggest.thanks}
          </p>
        ) : state === "rateLimited" || state === "failed" ? (
          <p className="error" role="alert">
            {state === "rateLimited" ? S.suggest.rateLimited : S.suggest.failed}
          </p>
        ) : null}
        <button type="submit" className="btn primary" disabled={!ready || state === "sending"}>
          {state === "sending" ? S.suggest.sending : S.suggest.send}
        </button>
      </form>
    </div>
  );
}

/** The owner's page (host only): every suggestion ever sent, newest first, filterable, each deletable once dealt with. */
export function SuggestionsPage() {
  const [items, setItems] = useState<Suggestion[] | null | "loading">("loading");
  const [filter, setFilter] = useState<SuggestionKind | "all">("all");

  const load = (): void => {
    setItems("loading");
    void listSuggestions().then(setItems);
  };
  useEffect(load, []);

  const remove = async (id: number): Promise<void> => {
    if (await deleteSuggestion(id)) setItems((cur) => (Array.isArray(cur) ? cur.filter((s) => s.id !== id) : cur));
  };

  const shown = Array.isArray(items) ? items.filter((s) => filter === "all" || s.kind === filter) : [];
  const count = (k: SuggestionKind): number => (Array.isArray(items) ? items.filter((s) => s.kind === k).length : 0);

  return (
    <Page className="suggestions-page">
      <div className="shell wide">
        <header className="suggest-page-head">
          <h1 className="card-title large">{S.suggest.pageTitle}</h1>
          <button type="button" className="btn ghost compact" onClick={load}>
            {S.suggest.refresh}
          </button>
        </header>
        <div className="suggest-kinds" role="radiogroup" aria-label={S.suggest.kindLabel}>
          <button type="button" role="radio" aria-checked={filter === "all"} className={`chip${filter === "all" ? " on" : ""}`} onClick={() => setFilter("all")}>
            {S.suggest.all} · {Array.isArray(items) ? items.length : 0}
          </button>
          {KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={filter === k} className={`chip${filter === k ? " on" : ""}`} onClick={() => setFilter(k)}>
              {S.suggest.kinds[k]} · {count(k)}
            </button>
          ))}
        </div>
        {items === "loading" ? (
          <p className="muted">{S.suggest.loading}</p>
        ) : items === null ? (
          <p className="error" role="alert">
            {S.suggest.loadFailed}
          </p>
        ) : shown.length === 0 ? (
          <p className="muted">{S.suggest.empty}</p>
        ) : (
          <ul className="suggest-list">
            {shown.map((s) => (
              <li key={s.id} className={`suggest-item ${s.kind}`}>
                <div className="suggest-meta">
                  <span className={`tag suggest-tag ${s.kind}`}>{S.suggest.kinds[s.kind]}</span>
                  <span className="muted small">
                    {new Date(s.at).toLocaleString()}
                    {s.name ? ` · ${s.name}` : ""}
                    {s.room ? ` · ${s.room}` : ""}
                  </span>
                  <span className="grow" />
                  <ConfirmButton className="linkish" label={S.suggest.remove} armedLabel={S.suggest.removeConfirm} onConfirm={() => void remove(s.id)} />
                </div>
                <p className="suggest-body">{s.text}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}
