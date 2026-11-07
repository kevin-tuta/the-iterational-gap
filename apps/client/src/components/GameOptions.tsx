import { useState, type ReactNode } from "react";
import { BLUFF, CODES, DIAL, TOWNS, SHADE, TIMELINE, GAME_MODES, MAP, MAP_CONTINENTS, MAP_KINDS, MIND, ZOOM_COUNTRIES, dealTeams, isSwitch, teamCount, mindLevels, mindLives, PATCH, PATCH_GRIDS, THINGS, IMPOSTER, IMPOSTER_CATEGORIES, LIMITS, PROMPT_PACKS, imposterWordsEach, resolveModes, type GameId, type Mode, type ModeKey, type ModeLock, type ModeValue, type Settings } from "@dtg/protocol";
import { botCount, playingPlayers, presentPlayers, type RoomView } from "../room-state.js";
import { MODE_TEXT, S, modeValueName } from "../strings.js";
import { Icon } from "./Icon.js";
import { TownsArtPreview } from "./TownsScreens.js";

/** Timer choices, inside the ranges the server accepts. */
const PROMPT_TIMES = [15, 30, 45, 60, 90, 120, 180];
const DRAW_TIMES = [30, 45, 60, 90, 120, 180, 240, 300, 420, 600];
const GUESS_TIMES = [15, 20, 30, 40, 60, 90, 120, 180];
const PATCH_TIMES = [30, 45, 60, 75, 90, 120];
const MAP_TIMES = [10, 15, 20, 25, 30, 40, 50, 60];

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

function Segmented<T extends string>(props: { label: string; options: readonly T[]; names: Partial<Record<T, string>>; value: T; disabled?: boolean; onPick: (v: T) => void }) {
  return (
    <fieldset className="field">
      <legend className="lbl">{props.label}</legend>
      <div className="segmented" role="radiogroup" aria-label={props.label}>
        {props.options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={props.value === o} className="seg-opt" disabled={props.disabled} onClick={() => props.onPick(o)}>
            {props.names[o] ?? o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Several of a list can be on at once; the last one on can't be turned off. */
function Toggles<T extends string>(props: { label: string; options: readonly T[]; names: Record<T, string>; value: readonly T[]; locked?: boolean; onChange: (v: T[]) => void }) {
  return (
    <fieldset className="field">
      <legend className="lbl">{props.label}</legend>
      <div className={`segmented${props.locked ? " locked" : ""}`} role="group" aria-label={props.label}>
        {props.options.map((o) => {
          const on = props.value.includes(o);
          return (
            <button
              key={o}
              type="button"
              role="checkbox"
              aria-checked={on}
              className="seg-opt"
              disabled={props.locked || (on && props.value.length === 1)}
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

/** Imposter's settings besides its modes: how many rounds, and which of the list's categories are in play. */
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

    </>
  );
}

/** The players' votes on one mode: a button per value with its count, pressed for this player's own. A big screen only shows the counts. */
function ModeVotes({ view, mode, onVote }: { view: RoomView; mode: Mode; onVote: ((key: ModeKey, value: ModeValue | null) => void) | null }) {
  const label = MODE_TEXT[mode.key].label;
  return (
    <div className="mode-votes" role="group" aria-label={S.setup.votesFor(label)}>
      {mode.values.map((value) => {
        const voters = view.modeVotes.find((v) => v.key === mode.key && v.value === value)?.players ?? [];
        const mine = view.you !== null && voters.includes(view.you);
        const name = modeValueName(mode.key, value);
        const text = S.setup.tally(name, voters.length);
        if (!onVote) return voters.length > 0 ? <span key={String(value)} className="mode-vote">{text}</span> : null;
        return (
          <button key={String(value)} type="button" className="mode-vote" aria-pressed={mine} aria-label={mine ? S.setup.unvote(label, name) : S.setup.voteFor(label, name)} onClick={() => onVote(mode.key, mine ? null : value)}>
            {mine ? <Icon name="check" size={14} /> : null}
            {text}
          </button>
        );
      })}
    </div>
  );
}

/** One mode: the host's control (a switch, or a row of choices), what it does or why it is locked, and the players' votes on it. */
function ModeRow(props: { view: RoomView; mode: Mode; value: ModeValue; lock: ModeLock | undefined; onSet: ((value: ModeValue) => void) | null; onVote: ((key: ModeKey, value: ModeValue | null) => void) | null }) {
  const { mode, value, lock } = props;
  const text = MODE_TEXT[mode.key];
  const note = lock ? S.setup.locked[lock] : text.hint?.(value);
  const off = lock !== undefined || !props.onSet;
  return (
    <div className={`mode${lock ? " locked" : ""}`} data-mode={mode.key}>
      {isSwitch(mode) ? (
        <label className="toggle-row">
          <span className="grow">
            <span className="toggle-title">{text.label}</span>
            {note ? <span className="muted small block">{note}</span> : null}
          </span>
          <input type="checkbox" role="switch" className="switch" checked={value === true} disabled={off} onChange={(e) => props.onSet?.(e.target.checked)} />
        </label>
      ) : (
        <>
          <Segmented label={text.label} options={mode.values as readonly string[]} names={text.names ?? {}} value={String(value)} disabled={off} onPick={(v) => props.onSet?.(v)} />
          {note ? <p className="muted small">{note}</p> : null}
        </>
      )}
      <ModeVotes view={props.view} mode={mode} onVote={props.onVote} />
    </div>
  );
}

/** Pinpoint with teams: how many, who is on each as things stand, and the host's reshuffle. */
function TeamsSection({ view, s, onChange }: { view: RoomView; s: Settings; onChange: (s: Partial<Settings>) => void }) {
  const players = playingPlayers(view);
  const teams = dealTeams(players.map((p) => p.id), s.mapTeamCount, s.mapTeamSeed);
  const most = teamCount(players.length, MAP.maxTeams);
  const name = (id: string): string => players.find((p) => p.id === id)?.name ?? "";
  return (
    <Section title={S.settings.mapTeamsLabel}>
      <Stepper
        label={S.settings.mapTeamCountLabel}
        what={S.settings.mapTeamCountLabel.toLowerCase()}
        value={String(teams.length)}
        onLess={teams.length > MAP.minTeams ? () => onChange({ mapTeamCount: teams.length - 1 }) : null}
        onMore={teams.length < most ? () => onChange({ mapTeamCount: teams.length + 1 }) : null}
      />
      <ul className="team-preview">
        {teams.map((t, i) => (
          <li key={i}>
            <strong>{S.map.team(i)}</strong> <span className="muted">{t.map(name).join(", ")}</span>
          </li>
        ))}
      </ul>
      <p className="muted small">{S.settings.mapTeamsDealt}</p>
      <button type="button" className="btn ghost compact" onClick={() => onChange({ mapTeamSeed: (s.mapTeamSeed + 1) % 1_000_000 })}>
        {S.settings.mapShuffleTeams}
      </button>
    </Section>
  );
}

/**
 * One game's options as the setup screen shows them: its modes (which the players vote on), its other
 * settings, then the room's own. Everyone sees the same thing; `onChange` is the host's, so without it the
 * controls are locked. Modes show as the game will play them, with the rules for modes that don't go together
 * applied. Every change goes to the room at once and this shows the room's settings (not a local copy).
 */
export function GameOptions(props: { view: RoomView; game: GameId; onChange: ((s: Partial<Settings>) => void) | null; onVote: ((key: ModeKey, value: ModeValue | null) => void) | null }) {
  const { view, game } = props;
  const playing = playingPlayers(view).length;
  const { settings: s, locked } = resolveModes(game, view.settings, playing);
  const onChange = props.onChange ?? (() => undefined);
  const modes = GAME_MODES[game];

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
      <div className="options">
        {modes.length > 0 ? (
          <section className="field modes" aria-labelledby="modes-title">
            <h3 id="modes-title" className="lbl">
              {S.setup.modes}
            </h3>
            {props.onVote ? <p className="muted small">{S.setup.modesHint}</p> : null}
            {modes.map((mode) => (
              <ModeRow key={mode.key} view={view} mode={mode} value={s[mode.key]} lock={locked[mode.key]} onSet={props.onChange ? (value) => onChange({ [mode.key]: value }) : null} onVote={props.onVote} />
            ))}
          </section>
        ) : null}

        <fieldset className="options-lock" disabled={!props.onChange}>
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

        {s.promptSource !== "players" ? <Segmented label={S.settings.packLabel} options={PROMPT_PACKS} names={S.settings.packs} value={s.pack} onPick={(pack) => onChange({ pack })} /> : null}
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
        ) : game === "shade" ? (
          <>
            <Section title={S.settings.shadeRoundsLabel}>
              <Stepper
                label={S.settings.shadeRounds(s.shadeRounds)}
                what={S.settings.shadeRoundsLabel.toLowerCase()}
                value={String(s.shadeRounds)}
                onLess={s.shadeRounds > SHADE.minRounds ? () => onChange({ shadeRounds: s.shadeRounds - 1 }) : null}
                onMore={s.shadeRounds < SHADE.maxRounds ? () => onChange({ shadeRounds: s.shadeRounds + 1 }) : null}
              />
              <p className="muted small">{S.settings.shadeRoundsHint}</p>
            </Section>
            <Segmented
              label={S.settings.shadeSecondsLabel}
              options={SHADE.secondsOptions.map(String)}
              names={Object.fromEntries(SHADE.secondsOptions.map((o) => [String(o), S.settings.seconds(o)]))}
              value={String(SHADE.secondsOptions.reduce((best, o) => (Math.abs(o - s.shadeSeconds) < Math.abs(best - s.shadeSeconds) ? o : best), SHADE.secondsOptions[0]))}
              onPick={(v) => onChange({ shadeSeconds: Number(v) })}
            />
          </>
        ) : game === "harvest" ? (
          <p className="muted small">{S.settings.harvestNote}</p>
        ) : game === "dial" ? (
          <>
            <Section title={S.settings.dialRoundsLabel}>
              <Stepper
                label={S.settings.dialRounds(s.dialRounds)}
                what={S.settings.dialRoundsLabel.toLowerCase()}
                value={String(s.dialRounds)}
                onLess={s.dialRounds > DIAL.minRounds ? () => onChange({ dialRounds: s.dialRounds - 1 }) : null}
                onMore={s.dialRounds < DIAL.maxRounds ? () => onChange({ dialRounds: s.dialRounds + 1 }) : null}
              />
              <p className="muted small">{S.settings.dialRoundsHint}</p>
            </Section>
            <Segmented
              label={S.settings.dialSecondsLabel}
              options={DIAL.secondsOptions.map(String)}
              names={Object.fromEntries(DIAL.secondsOptions.map((o) => [String(o), S.settings.seconds(o)]))}
              value={String(DIAL.secondsOptions.reduce((best, o) => (Math.abs(o - s.dialSeconds) < Math.abs(best - s.dialSeconds) ? o : best), DIAL.secondsOptions[0]))}
              onPick={(v) => onChange({ dialSeconds: Number(v) })}
            />
          </>
        ) : game === "timeline" ? (
          <>
            <Section title={S.settings.timelineRoundsLabel}>
              <Stepper
                label={S.settings.timelineRounds(s.timelineRounds)}
                what={S.settings.timelineRoundsLabel.toLowerCase()}
                value={String(s.timelineRounds)}
                onLess={s.timelineRounds > TIMELINE.minRounds ? () => onChange({ timelineRounds: s.timelineRounds - 1 }) : null}
                onMore={s.timelineRounds < TIMELINE.maxRounds ? () => onChange({ timelineRounds: s.timelineRounds + 1 }) : null}
              />
              <p className="muted small">{S.settings.timelineRoundsHint}</p>
            </Section>
            <Segmented
              label={S.settings.timelineSecondsLabel}
              options={TIMELINE.secondsOptions.map(String)}
              names={Object.fromEntries(TIMELINE.secondsOptions.map((o) => [String(o), S.settings.seconds(o)]))}
              value={String(TIMELINE.secondsOptions.reduce((best, o) => (Math.abs(o - s.timelineSeconds) < Math.abs(best - s.timelineSeconds) ? o : best), TIMELINE.secondsOptions[0]))}
              onPick={(v) => onChange({ timelineSeconds: Number(v) })}
            />
          </>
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
                onLess={!locked.mapRounds && s.mapRounds > MAP.minRounds ? () => onChange({ mapRounds: s.mapRounds - 1 }) : null}
                onMore={!locked.mapRounds && s.mapRounds < MAP.maxRounds ? () => onChange({ mapRounds: s.mapRounds + 1 }) : null}
              />
              {locked.mapRounds ? <p className="muted small">{S.setup.locked[locked.mapRounds]}</p> : null}
            </Section>
            {s.mapTeams !== "off" ? <TeamsSection view={view} s={s} onChange={onChange} /> : null}
            <Toggles label={S.settings.mapKindsLabel} options={MAP_KINDS} names={S.settings.mapKinds} value={s.mapKinds} locked={locked.mapKinds !== undefined} onChange={(mapKinds) => onChange({ mapKinds })} />
            <p className="muted small">{locked.mapKinds ? S.setup.locked[locked.mapKinds] : ZOOM_COUNTRIES[s.mapZoom] ? S.settings.mapZoomKindsHint : S.settings.mapKindsHint}</p>
            <Toggles label={S.settings.mapContinentsLabel} options={MAP_CONTINENTS} names={S.settings.mapContinents} value={s.mapContinents} locked={locked.mapContinents !== undefined} onChange={(mapContinents) => onChange({ mapContinents })} />
            <p className="muted small">{locked.mapContinents ? S.setup.locked[locked.mapContinents] : S.settings.mapContinentsHint}</p>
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
        ) : game === "towns" ? (
          <>
            <TownsArtPreview theme={s.townsTheme} river={s.townsRiver} />
            <Section title={S.settings.townsScaleLabel}>
              <Stepper
                label={S.settings.townsScale(s.townsScale)}
                what={S.settings.townsScaleLabel.toLowerCase()}
                value={`${s.townsScale}×`}
                onLess={s.townsScale > TOWNS.scales[0] ? () => onChange({ townsScale: stepIn(TOWNS.scales, s.townsScale, -1) }) : null}
                onMore={s.townsScale < TOWNS.scales[TOWNS.scales.length - 1]! ? () => onChange({ townsScale: stepIn(TOWNS.scales, s.townsScale, 1) }) : null}
              />
              <p className="muted small">{S.settings.townsScaleHint(s.townsScale)}</p>
            </Section>
          </>
        ) : null}

        <h3 className="lbl settings-room">{S.settings.roomLabel}</h3>
        <label className="toggle-row">
          <span className="grow">
            <span className="toggle-title">{S.settings.familyLabel}</span>
            <span className="muted small block">{S.settings.familyHint}</span>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={s.familyMode} onChange={(e) => onChange({ familyMode: e.target.checked })} />
        </label>
        </fieldset>
      </div>
  );
}

/** The host's testing bots: add one, or clear them all. */
export function BotControls({ view, onAddBot, onRemoveBots }: { view: RoomView; onAddBot: () => void; onRemoveBots: () => void }) {
  const bots = botCount(view);
  const full = presentPlayers(view).length >= LIMITS.maxPlayers;
  return (
    <div className="row bot-controls">
      <button type="button" className="btn ghost compact grow" disabled={full} onClick={onAddBot}>
        <Icon name="plus" size={18} />
        {S.settings.addBot}
      </button>
      {bots > 0 ? (
        <button type="button" className="btn ghost compact grow" onClick={onRemoveBots}>
          {S.settings.removeBots(bots)}
        </button>
      ) : null}
    </div>
  );
}
