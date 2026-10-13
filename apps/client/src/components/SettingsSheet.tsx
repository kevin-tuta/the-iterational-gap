import { useEffect, useRef, useState, type ReactNode } from "react";
import { BLUFF, CODES, MAP, MAP_CONTINENTS, MAP_KINDS, MIND, mindLevels, mindLives, PATCH, PATCH_GRIDS, THINGS, IMPOSTER, IMPOSTER_CATEGORIES, IMPOSTER_CATEGORY_MODES, IMPOSTER_SOURCES, LIMITS, PROMPT_PACKS, imposterWordsEach, type GameId, type PromptSource, type Settings, type VotingMode } from "@dtg/protocol";
import { botCount, leadingGamesOf, playingPlayers, presentPlayers, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { Icon } from "./Icon.js";

/** Timer choices, inside the ranges the server accepts. */
const PROMPT_TIMES = [15, 30, 45, 60, 90, 120, 180];
const DRAW_TIMES = [30, 45, 60, 90, 120, 180, 240, 300, 420, 600];
const GUESS_TIMES = [15, 20, 30, 40, 60, 90, 120, 180];
const PATCH_TIMES = [30, 45, 60, 75, 90, 120];
const MAP_TIMES = [10, 15, 20, 25, 30, 40, 50, 60];
/** From "everyone writes" to "nobody writes". */
const SOURCES: readonly PromptSource[] = ["players", "mix", "packs"];
const VOTINGS: readonly VotingMode[] = ["reactions", "both", "favourite", "none"];

/** The next or previous value in a list of choices, starting from the closest one to `value`. */
function stepIn(list: readonly number[], value: number, dir: 1 | -1): number {
  let i = 0;
  for (let k = 1; k < list.length; k++) if (Math.abs(list[k]! - value) < Math.abs(list[i]! - value)) i = k;
  return list[Math.max(0, Math.min(list.length - 1, i + dir))]!;
}

function Stepper(props: { label: string; value: string; what: string; onLess: (() => void) | null; onMore: (() => void) | null }) {
  return (
    <div className="stepper">
      <span className="stepper-label">{props.label}</span>
      <div className="stepper-ctl">
        <button type="button" className="icon-btn ring-btn" aria-label={S.settings.less(props.what)} disabled={!props.onLess} onClick={props.onLess ?? undefined}>
          <Icon name="minus" />
        </button>
        <output className="stepper-value" aria-live="polite">
          {props.value}
        </output>
        <button type="button" className="icon-btn ring-btn" aria-label={S.settings.more(props.what)} disabled={!props.onMore} onClick={props.onMore ?? undefined}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

function Segmented<T extends string>(props: { label: string; options: readonly T[]; names: Record<T, string>; value: T; onPick: (v: T) => void }) {
  return (
    <fieldset className="field">
      <legend className="lbl">{props.label}</legend>
      <div className="segmented" role="radiogroup" aria-label={props.label}>
        {props.options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={props.value === o} className="seg-opt" onClick={() => props.onPick(o)}>
            {props.names[o]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Several of a list can be on at once; the last one on can't be turned off. */
function Toggles<T extends string>(props: { label: string; options: readonly T[]; names: Record<T, string>; value: readonly T[]; onChange: (v: T[]) => void }) {
  return (
    <fieldset className="field">
      <legend className="lbl">{props.label}</legend>
      <div className="segmented" role="group" aria-label={props.label}>
        {props.options.map((o) => {
          const on = props.value.includes(o);
          return (
            <button
              key={o}
              type="button"
              role="checkbox"
              aria-checked={on}
              className="seg-opt"
              disabled={on && props.value.length === 1}
              title={on && props.value.length === 1 ? S.settings.mapKeepOne : undefined}
              // Kept in the list's own order, whatever order they were tapped in.
              onClick={() => props.onChange(props.options.filter((x) => (x === o ? !on : props.value.includes(x))))}
            >
              {props.names[o]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="field">
      <h3 className="lbl">{title}</h3>
      {children}
    </section>
  );
}

/** Imposter's settings: how many rounds, where categories come from (and which are in play), and the live vote. */
function ImposterSettings({ s, playing, onChange }: { s: Settings; playing: number; onChange: (s: Partial<Settings>) => void }) {
  const [listOpen, setListOpen] = useState(false);
  const off = new Set(s.imposterCategoriesOff);
  const on = IMPOSTER_CATEGORIES.filter((c) => !off.has(c));
  const atMin = on.length <= IMPOSTER.minCategories;
  // With a word grid the room deals the words, so there are no categories to choose.
  const grid = s.imposterSource === "grid";
  const toggle = (category: string, keep: boolean): void => {
    if (!keep && atMin) return;
    onChange({ imposterCategoriesOff: IMPOSTER_CATEGORIES.filter((c) => (c === category ? !keep : off.has(c))) });
  };
  return (
    <>
      <Segmented label={S.settings.imposterSourceLabel} options={IMPOSTER_SOURCES} names={S.settings.imposterSources} value={s.imposterSource} onPick={(imposterSource) => onChange({ imposterSource })} />
      <p className="muted small">{S.settings.imposterSourceHint[s.imposterSource]}</p>

      <Section title={S.settings.imposterRoundsLabel}>
        <Stepper
          label={S.settings.imposterRounds(s.imposterRounds)}
          what={S.settings.imposterRoundsLabel.toLowerCase()}
          value={String(s.imposterRounds)}
          onLess={s.imposterRounds > IMPOSTER.minRounds ? () => onChange({ imposterRounds: s.imposterRounds - 1 }) : null}
          onMore={s.imposterRounds < IMPOSTER.maxRounds ? () => onChange({ imposterRounds: s.imposterRounds + 1 }) : null}
        />
        <p className="muted small">{grid ? S.settings.imposterRoundsGridHint : S.settings.imposterRoundsHint(imposterWordsEach(s.imposterRounds, Math.max(3, playing)))}</p>
      </Section>

      {grid ? (
        <label className="toggle-row">
          <span className="grow">
            <span className="toggle-title">{S.settings.imposterGuessLabel}</span>
            <span className="muted small block">{S.settings.imposterGuessHint}</span>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={s.imposterGuess} onChange={(e) => onChange({ imposterGuess: e.target.checked })} />
        </label>
      ) : (
        <>
          <Segmented
            label={S.settings.imposterCategoriesLabel}
            options={IMPOSTER_CATEGORY_MODES}
            names={S.settings.imposterCategoryModes}
            value={s.imposterCategories}
            onPick={(imposterCategories) => onChange({ imposterCategories })}
          />
          <p className="muted small">{S.settings.imposterCategoriesHint[s.imposterCategories]}</p>
        </>
      )}
      {!grid && s.imposterCategories === "list" ? (
        <div className="imp-list">
          <div className="row">
            <span className="grow small">{S.settings.imposterListLabel(on.length, IMPOSTER_CATEGORIES.length)}</span>
            {on.length < IMPOSTER_CATEGORIES.length ? (
              <button type="button" className="btn ghost compact" onClick={() => onChange({ imposterCategoriesOff: [] })}>
                {S.settings.imposterListAll}
              </button>
            ) : null}
            <button type="button" className="btn ghost compact" aria-expanded={listOpen} onClick={() => setListOpen((o) => !o)}>
              {listOpen ? S.settings.imposterListHide : S.settings.imposterListEdit}
            </button>
          </div>
          {listOpen ? (
            <>
              <ul className="imp-list-items">
                {IMPOSTER_CATEGORIES.map((c) => (
                  <li key={c}>
                    <label className={`imp-list-item${off.has(c) ? " off" : ""}`}>
                      <input type="checkbox" checked={!off.has(c)} disabled={!off.has(c) && atMin} onChange={(e) => toggle(c, e.target.checked)} />
                      {c}
                    </label>
                  </li>
                ))}
              </ul>
              <p className="muted small">{S.settings.imposterListMin(IMPOSTER.minCategories)}</p>
            </>
          ) : null}
        </div>
      ) : null}

      <label className="toggle-row">
        <span className="grow">
          <span className="toggle-title">{S.settings.imposterShowVotesLabel}</span>
          <span className="muted small block">{S.settings.imposterShowVotesHint}</span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={s.imposterShowVotes} onChange={(e) => onChange({ imposterShowVotes: e.target.checked })} />
      </label>
    </>
  );
}

/**
 * The host's settings, as a bottom sheet: those of the game that's next up (the one in the lead of the
 * vote; on a tie the host picks which tied game to set up), then the room's own. Every change goes to
 * the room at once and the sheet shows the room's settings (not a local copy), so what you see is what
 * everyone else sees.
 */
export function SettingsSheet(props: { view: RoomView; onChange: (s: Partial<Settings>) => void; onAddBot: () => void; onRemoveBots: () => void; onClose: () => void }) {
  const { view, onChange, onClose } = props;
  const s = view.settings;
  const closeRef = useRef<HTMLButtonElement>(null);
  const playing = playingPlayers(view).length;
  const bots = botCount(view);
  const full = presentPlayers(view).length >= LIMITS.maxPlayers;
  const leaders = leadingGamesOf(view);
  const [picked, setPicked] = useState<GameId | null>(null);
  const game = picked !== null && leaders.includes(picked) ? picked : leaders[0]!;

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const timer = (key: "promptSeconds" | "drawSeconds" | "guessSeconds", list: readonly number[], label: string) => {
    const v = s[key];
    const less = stepIn(list, v, -1);
    const more = stepIn(list, v, 1);
    const set = (n: number): void => {
      const patch: Partial<Settings> = {};
      patch[key] = n;
      onChange(patch);
    };
    return (
      <Stepper
        label={label}
        what={label.toLowerCase()}
        value={S.settings.seconds(v)}
        onLess={less < v ? () => set(less) : null}
        onMore={more > v ? () => set(more) : null}
      />
    );
  };

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet settings-sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="settings-title" className="card-title">
            {S.settings.editTitle}
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" aria-label={S.lobby.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <p className="muted small">
          {leaders.length > 1 ? S.settings.forTie : S.settings.forGame(S.games.names[game])} {S.settings.editBody}
        </p>
        {leaders.length > 1 ? <Segmented label={S.settings.gameLabel} options={leaders} names={S.games.names} value={game} onPick={setPicked} /> : null}

        {game === "telephone" ? (
          <>
        <Section title={S.settings.roundsLabel}>
          <Stepper
            label={S.settings.generations(s.generations)}
            what={S.settings.roundsLabel.toLowerCase()}
            value={String(s.generations)}
            onLess={s.generations > LIMITS.minGenerations ? () => onChange({ generations: s.generations - 1 }) : null}
            onMore={s.generations < LIMITS.maxGenerations ? () => onChange({ generations: s.generations + 1 }) : null}
          />
          <p className="muted small">{S.settings.roundsHint(s.generations, playing)}</p>
        </Section>

        <Section title={S.settings.timersLabel}>
          {s.promptSource !== "packs" ? timer("promptSeconds", PROMPT_TIMES, S.settings.promptTime) : null}
          {timer("drawSeconds", DRAW_TIMES, S.settings.drawTime)}
          {timer("guessSeconds", GUESS_TIMES, S.settings.guessTime)}
        </Section>

        <Segmented label={S.settings.promptSourceLabel} options={SOURCES} names={S.settings.promptSources} value={s.promptSource} onPick={(promptSource) => onChange({ promptSource })} />
        {s.promptSource !== "players" ? <Segmented label={S.settings.packLabel} options={PROMPT_PACKS} names={S.settings.packs} value={s.pack} onPick={(pack) => onChange({ pack })} /> : null}
        <Segmented label={S.settings.votingLabel} options={VOTINGS} names={S.settings.votings} value={s.voting} onPick={(voting) => onChange({ voting })} />
        <p className="muted small">{S.settings.votingHint}</p>
          </>
        ) : game === "imposter" ? (
          <ImposterSettings s={s} playing={playing} onChange={onChange} />
        ) : game === "bluff" ? (
          <Section title={S.settings.bluffRoundsLabel}>
            <Stepper
              label={S.settings.bluffRounds(s.bluffRounds)}
              what={S.settings.bluffRoundsLabel.toLowerCase()}
              value={String(s.bluffRounds)}
              onLess={s.bluffRounds > BLUFF.minRounds ? () => onChange({ bluffRounds: s.bluffRounds - 1 }) : null}
              onMore={s.bluffRounds < BLUFF.maxRounds ? () => onChange({ bluffRounds: s.bluffRounds + 1 }) : null}
            />
            <p className="muted small">{S.settings.bluffRoundsHint}</p>
          </Section>
        ) : game === "things" ? (
          <Section title={S.settings.thingsRoundsLabel}>
            <Stepper
              label={S.settings.thingsRounds(s.thingsRounds)}
              what={S.settings.thingsRoundsLabel.toLowerCase()}
              value={String(s.thingsRounds)}
              onLess={s.thingsRounds > THINGS.minRounds ? () => onChange({ thingsRounds: s.thingsRounds - 1 }) : null}
              onMore={s.thingsRounds < THINGS.maxRounds ? () => onChange({ thingsRounds: s.thingsRounds + 1 }) : null}
            />
            <p className="muted small">{S.settings.thingsRoundsHint}</p>
          </Section>
        ) : game === "codes" ? (
          <>
            <Segmented
              label={S.settings.codesClockLabel}
              options={CODES.turnSeconds.map(String)}
              names={S.settings.codesClocks}
              value={String(CODES.turnSeconds.reduce((best, o) => (Math.abs(o - s.codesTurnSeconds) < Math.abs(best - s.codesTurnSeconds) ? o : best), CODES.turnSeconds[0]))}
              onPick={(v) => onChange({ codesTurnSeconds: Number(v) })}
            />
            <p className="muted small">{S.settings.codesClockHint}</p>
          </>
        ) : game === "mind" ? (
          <>
            <Segmented
              label={S.settings.mindGraceLabel}
              options={MIND.graceOptions.map(String)}
              names={S.settings.mindGraces}
              value={String(MIND.graceOptions.reduce((best, o) => (Math.abs(o - s.mindGraceMs) < Math.abs(best - s.mindGraceMs) ? o : best), MIND.graceOptions[0]))}
              onPick={(v) => onChange({ mindGraceMs: Number(v) })}
            />
            <p className="muted small">{S.settings.mindGraceHint(s.mindGraceMs)}</p>
            <p className="muted small">{S.settings.mindLevels(mindLevels(playing), mindLives(playing))}</p>
          </>
        ) : game === "map" ? (
          <>
            <Section title={S.settings.mapRoundsLabel}>
              <Stepper
                label={S.settings.mapRounds(s.mapRounds)}
                what={S.settings.mapRoundsLabel.toLowerCase()}
                value={String(s.mapRounds)}
                onLess={s.mapRounds > MAP.minRounds ? () => onChange({ mapRounds: s.mapRounds - 1 }) : null}
                onMore={s.mapRounds < MAP.maxRounds ? () => onChange({ mapRounds: s.mapRounds + 1 }) : null}
              />
            </Section>
            <Toggles label={S.settings.mapKindsLabel} options={MAP_KINDS} names={S.settings.mapKinds} value={s.mapKinds} onChange={(mapKinds) => onChange({ mapKinds })} />
            <p className="muted small">{S.settings.mapKindsHint}</p>
            <Toggles label={S.settings.mapContinentsLabel} options={MAP_CONTINENTS} names={S.settings.mapContinents} value={s.mapContinents} onChange={(mapContinents) => onChange({ mapContinents })} />
            <p className="muted small">{S.settings.mapContinentsHint}</p>
            <Section title={S.settings.timersLabel}>
              <Stepper
                label={S.settings.mapSecondsLabel}
                what={S.settings.mapSecondsLabel.toLowerCase()}
                value={S.settings.seconds(s.mapSeconds)}
                onLess={s.mapSeconds > MAP.minSeconds ? () => onChange({ mapSeconds: stepIn(MAP_TIMES, s.mapSeconds, -1) }) : null}
                onMore={s.mapSeconds < MAP.maxSeconds ? () => onChange({ mapSeconds: stepIn(MAP_TIMES, s.mapSeconds, 1) }) : null}
              />
              <Stepper
                label={S.settings.mapPauseLabel}
                what={S.settings.mapPauseLabel.toLowerCase()}
                value={S.settings.seconds(s.mapPauseSeconds)}
                onLess={s.mapPauseSeconds > 0 ? () => onChange({ mapPauseSeconds: s.mapPauseSeconds - 1 }) : null}
                onMore={s.mapPauseSeconds < MAP.maxPauseSeconds ? () => onChange({ mapPauseSeconds: s.mapPauseSeconds + 1 }) : null}
              />
              <p className="muted small">{S.settings.mapPauseHint}</p>
            </Section>
            <label className="toggle-row">
              <span className="grow">
                <span className="toggle-title">{S.settings.mapSpeedLabel}</span>
                <span className="muted small block">{S.settings.mapSpeedHint}</span>
              </span>
              <input type="checkbox" role="switch" className="switch" checked={s.mapSpeedBonus} onChange={(e) => onChange({ mapSpeedBonus: e.target.checked })} />
            </label>
          </>
        ) : game === "patch" ? (
          <>
            <Segmented label={S.settings.patchGridLabel} options={PATCH_GRIDS} names={S.settings.patchGrids} value={s.patchGrid} onPick={(patchGrid) => onChange({ patchGrid })} />
            <p className="muted small">{S.settings.patchGridHint(s.patchGrid, s.patchDrawSeconds)}</p>
            <Section title={S.settings.patchDrawLabel}>
              <Stepper
                label={S.settings.drawTime}
                what={S.settings.patchDrawLabel.toLowerCase()}
                value={S.settings.seconds(s.patchDrawSeconds)}
                onLess={s.patchDrawSeconds > PATCH.minDrawSeconds ? () => onChange({ patchDrawSeconds: stepIn(PATCH_TIMES, s.patchDrawSeconds, -1) }) : null}
                onMore={s.patchDrawSeconds < PATCH.maxDrawSeconds ? () => onChange({ patchDrawSeconds: stepIn(PATCH_TIMES, s.patchDrawSeconds, 1) }) : null}
              />
            </Section>
            <Section title={S.settings.patchGamesLabel}>
              <Stepper
                label={S.settings.patchGames(s.patchGames)}
                what={S.settings.patchGamesLabel.toLowerCase()}
                value={String(s.patchGames)}
                onLess={s.patchGames > PATCH.minGames ? () => onChange({ patchGames: s.patchGames - 1 }) : null}
                onMore={s.patchGames < PATCH.maxGames ? () => onChange({ patchGames: s.patchGames + 1 }) : null}
              />
              <p className="muted small">{S.settings.patchGamesHint}</p>
            </Section>
            <Segmented label={S.settings.packLabel} options={PROMPT_PACKS} names={S.settings.packs} value={s.pack} onPick={(pack) => onChange({ pack })} />
          </>
        ) : game === "probe" ? (
          <label className="toggle-row">
            <span className="grow">
              <span className="toggle-title">{S.settings.probeHideAskedLabel}</span>
              <span className="muted small block">{S.settings.probeHideAskedHint}</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={s.probeHideAsked} onChange={(e) => onChange({ probeHideAsked: e.target.checked })} />
          </label>
        ) : (
          <>
          <label className="toggle-row">
            <span className="grow">
              <span className="toggle-title">{S.settings.scrabbleLabel}</span>
              <span className="muted small block">{S.settings.scrabbleHint}</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={s.tilesScrabble} onChange={(e) => onChange({ tilesScrabble: e.target.checked })} />
          </label>
          <label className="toggle-row">
            <span className="grow">
              <span className="toggle-title">{S.settings.showBoardsLabel}</span>
              <span className="muted small block">{S.settings.showBoardsHint}</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={s.tilesShowBoards} onChange={(e) => onChange({ tilesShowBoards: e.target.checked })} />
          </label>
          </>
        )}

        <h3 className="lbl settings-room">{S.settings.roomLabel}</h3>
        <label className="toggle-row">
          <span className="grow">
            <span className="toggle-title">{S.settings.familyLabel}</span>
            <span className="muted small block">{S.settings.familyHint}</span>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={s.familyMode} onChange={(e) => onChange({ familyMode: e.target.checked })} />
        </label>

        <Section title={S.settings.testingLabel}>
          <p className="muted small">{S.settings.testingHint}</p>
          <div className="row">
            <button type="button" className="btn ghost compact grow" disabled={full} onClick={props.onAddBot}>
              <Icon name="plus" size={18} />
              {S.settings.addBot}
            </button>
            {bots > 0 ? (
              <button type="button" className="btn ghost compact grow" onClick={props.onRemoveBots}>
                {S.settings.removeBots(bots)}
              </button>
            ) : null}
          </div>
        </Section>

        <button type="button" className="btn primary" onClick={onClose}>
          {S.settings.done}
        </button>
      </div>
    </div>
  );
}
