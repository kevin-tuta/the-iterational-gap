import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { GAMES, type GameId } from "@dtg/protocol";
import { checkWord } from "../api.js";
import { findRules } from "../rules.js";
import { S } from "../strings.js";
import { Icon } from "./Icon.js";

/**
 * The rule book, as a sheet: every rule of one game, or (once something is typed) every rule of any game
 * that mentions all the words typed. For Word Tiles it can also ask the room's server whether a word is
 * in the word list, which is what most arguments are about.
 */
export function RuleBook({ game: first, onClose }: { game: GameId; onClose: () => void }) {
  const [game, setGame] = useState<GameId>(first);
  const [query, setQuery] = useState("");
  const [word, setWord] = useState("");
  const [verdict, setVerdict] = useState<{ word: string; result: "valid" | "unknown" | "failed" } | null>(null);
  const [checking, setChecking] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const searching = query.trim() !== "";
  const rules = findRules(query, game);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const check = (e: FormEvent): void => {
    e.preventDefault();
    const asked = word.trim().toUpperCase();
    if (asked === "" || checking) return;
    setChecking(true);
    void checkWord(asked).then((result) => {
      setChecking(false);
      setVerdict({ word: asked, result });
    });
  };

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet rules-sheet" role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="rules-title" className="card-title">
            {S.rules.title}
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" aria-label={S.lobby.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <p className="muted small">{S.rules.body}</p>

        <div className="segmented" role="radiogroup" aria-label={S.games.title}>
          {GAMES.map((g) => (
            <button key={g} type="button" role="radio" aria-checked={game === g} className="seg-opt" onClick={() => setGame(g)}>
              {S.games.names[g]}
            </button>
          ))}
        </div>

        <label className="lbl" htmlFor="rules-search">
          {S.rules.searchLabel}
        </label>
        <input id="rules-search" className="input compact rules-search" type="search" value={query} placeholder={S.rules.searchPlaceholder} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />

        {game === "tiles" ? (
          <form className="rules-check" onSubmit={check}>
            <label className="lbl" htmlFor="rules-word">
              {S.rules.checkTitle}
            </label>
            <div className="row">
              <input
                id="rules-word"
                className="input compact"
                value={word}
                maxLength={15}
                placeholder={S.rules.checkPlaceholder}
                aria-label={S.rules.checkLabel}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                onChange={(e) => setWord(e.target.value.replace(/[^A-Za-z]/g, ""))}
              />
              <button type="submit" className="btn ghost compact" disabled={word.trim() === "" || checking}>
                {S.rules.check}
              </button>
            </div>
            {verdict ? (
              <p className={`rules-verdict ${verdict.result}`} role="status">
                {verdict.result === "valid" ? S.rules.valid(verdict.word) : verdict.result === "unknown" ? S.rules.unknown(verdict.word) : S.rules.failed}
              </p>
            ) : null}
          </form>
        ) : null}

        {searching ? (
          <p className="muted small" role="status" aria-live="polite">
            {rules.length === 0 ? S.rules.none : S.rules.results(rules.length)}
          </p>
        ) : null}
        <ul className="rules-list">
          {rules.map((r) => (
            <li key={r.id} className="rule">
              <h3 className="rule-title">
                {r.title}
                {searching ? <span className="tag">{S.games.names[r.game]}</span> : null}
              </h3>
              {r.option ? <p className="rule-option small">{r.option}</p> : null}
              {r.text.map((line, i) => (
                <p key={i} className="rule-text">
                  {line}
                </p>
              ))}
              {r.house ? (
                <p className="rule-house small">
                  <strong>{S.rules.house}.</strong> {r.house}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** A button that opens the rule book at one game's rules. */
export function RuleBookButton({ game, className }: { game: GameId; className?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" className={className ?? "btn ghost"} onClick={() => setOpen(true)}>
        {S.rules.open}
      </button>
      {open ? <RuleBook game={game} onClose={close} /> : null}
    </>
  );
}
