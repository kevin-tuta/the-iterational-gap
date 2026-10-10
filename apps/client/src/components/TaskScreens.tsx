import { useEffect, useRef, useState, type FormEvent } from "react";
import { isAnimated, isBlankDrawing, LIMITS, type Drawing } from "@dtg/protocol";
import { mountDrawSurface, type DrawSurface } from "../draw/draw-surface.js";
import { useDeadline } from "../game-hooks.js";
import { presentPlayers, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { Avatar } from "./Avatar.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { DrawingCanvas } from "./DrawingCanvas.js";
import { GameHeader, Progress } from "./GameBits.js";
import { Icon } from "./Icon.js";

const roundLabel = (v: RoomView, what: string): string => `${S.game.roundOf(v.round + 1, v.totalRounds)} · ${what}`;

/** Round 0 (or a late joiner's first round): write the prompt that starts a story. */
export function PromptScreen({ room, allowSurprise }: { room: UseRoom; allowSurprise: boolean }) {
  const { view } = room;
  const [text, setText] = useState("");
  const textRef = useRef(text);
  textRef.current = text;
  const trimmed = text.trim();

  // At the deadline, send whatever is typed. Empty is fine: the room deals a prompt from the pack.
  useDeadline(view.deadline, room.serverNow, () => room.submitPrompt(textRef.current.trim()));

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (trimmed) room.submitPrompt(trimmed);
  };

  return (
    <main className="page game">
      <GameHeader
        label={roundLabel(view, S.game.writePrompt)}
        deadline={view.deadline}
        // A late joiner writes their prompt during a guessing round, which has the guessing time.
        totalMs={(view.phase === "guess" ? view.settings.guessSeconds : view.settings.promptSeconds) * 1000}
        serverNow={room.serverNow}
      />
      <form className="task-card" onSubmit={submit}>
        <label className="game-title" htmlFor="prompt-text">
          {S.game.writePrompt}
        </label>
        <p className="muted">{S.game.writePromptHint}</p>
        <textarea
          id="prompt-text"
          className="input textarea"
          value={text}
          maxLength={LIMITS.promptMax}
          placeholder={S.game.promptPlaceholder}
          autoFocus
          rows={2}
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value.replace(/\n/g, " "))}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit(e);
          }}
        />
        <div className="char-count muted small">{`${text.length} / ${LIMITS.promptMax}`}</div>
        <button type="submit" className="btn primary big" disabled={!trimmed}>
          {S.game.send}
        </button>
        {allowSurprise ? (
          <button type="button" className="btn ghost big" onClick={() => room.submitPrompt("", true)}>
            {S.game.surprise}
          </button>
        ) : null}
      </form>
    </main>
  );
}

/** A drawing round: the full drawing screen, with the server's countdown and an auto-submit at zero. */
export function DrawScreen({ room, prompt }: { room: UseRoom; prompt: string }) {
  const { view } = room;
  const host = useRef<HTMLDivElement>(null);
  const surface = useRef<DrawSurface | null>(null);
  const handed = useRef(false);
  const actions = useRef(room);
  actions.current = room;
  const totalMs = view.settings.drawSeconds * 1000;
  const deadline = view.deadline;

  const handIn = (): void => {
    const s = surface.current;
    if (!s || handed.current) return;
    handed.current = true;
    s.setBusy(true);
    const drawing: Drawing = s.getDrawing();
    actions.current.submitDrawing(drawing);
  };
  const handInRef = useRef(handIn);
  handInRef.current = handIn;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const s = mountDrawSurface(el, {
      label: `${S.game.roundOf(view.round + 1, view.totalRounds)} · ${S.game.drawThis}`,
      prompt,
      onDone: () => handInRef.current(),
    });
    surface.current = s;
    return () => {
      surface.current = null;
      s.destroy();
    };
    // Mounted once per round (the parent keys this screen by round), so the label and prompt are fixed.
  }, []);

  useEffect(() => {
    const tick = (): void => surface.current?.setTime(deadline === null ? totalMs : deadline - actions.current.serverNow(), totalMs);
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [deadline, totalMs]);

  useDeadline(deadline, room.serverNow, () => handInRef.current());

  return <div ref={host} className="draw-host" />;
}

/** A guessing round: the previous player's drawing and a box for what it shows. */
export function GuessScreen({ room, drawing }: { room: UseRoom; drawing: Drawing }) {
  const { view } = room;
  const [text, setText] = useState("");
  const [replayAt, setReplayAt] = useState<number | null>(null);
  const textRef = useRef(text);
  textRef.current = text;
  const trimmed = text.trim();
  const blank = isBlankDrawing(drawing);
  const animated = isAnimated(drawing);

  useDeadline(view.deadline, room.serverNow, () => room.submitGuess(textRef.current.trim()));

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (trimmed) room.submitGuess(trimmed);
  };

  return (
    <main className="page game">
      <GameHeader label={roundLabel(view, S.game.guessThis)} deadline={view.deadline} totalMs={view.settings.guessSeconds * 1000} serverNow={room.serverNow} />
      <div className="guess-layout">
        <div className="guess-art">
          <DrawingCanvas drawing={drawing} playFrom={replayAt} className="guess-drawing" label="The drawing to guess" />
          {blank ? (
            <p className="muted small center-text">{S.game.blankDrawing}</p>
          ) : animated ? (
            <p className="muted small center-text">{S.game.animatedHint}</p>
          ) : (
            <button type="button" className="linkish centered" onClick={() => setReplayAt(performance.now())}>
              <Icon name="play" size={16} /> {S.game.watchDrawn}
            </button>
          )}
        </div>
        <form className="task-card" onSubmit={submit}>
          <label className="game-title" htmlFor="guess-text">
            {S.game.guessThis}
          </label>
          <p className="muted">{S.game.guessHint}</p>
          <input
            id="guess-text"
            className="input"
            value={text}
            maxLength={LIMITS.guessMax}
            placeholder={S.game.guessPlaceholder}
            autoComplete="off"
            enterKeyHint="send"
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="btn primary big" disabled={!trimmed}>
            {S.game.send}
          </button>
        </form>
      </div>
    </main>
  );
}

/** After handing in, or a round with nothing to do: who's done so far. */
export function WaitScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const task = view.task;
  const reason = task?.kind === "wait" ? task.reason : null;
  const title = reason === "lateJoin" ? S.game.lateJoin : reason === "sittingOut" ? S.game.sittingOut : reason === "spectator" ? S.game.spectator : S.game.sent;
  const phaseName = S.inGame.phase[view.phase];
  const totalSec = view.phase === "draw" ? view.settings.drawSeconds : view.phase === "guess" ? view.settings.guessSeconds : view.settings.promptSeconds;
  const players = presentPlayers(view);

  return (
    <main className="page game">
      <GameHeader label={roundLabel(view, phaseName)} deadline={view.deadline} totalMs={totalSec * 1000} serverNow={room.serverNow} />
      <div className="wait-body">
        <div className={`wait-badge${reason ? "" : " done"}`} aria-hidden="true">
          <Icon name={reason ? "pause" : "check"} size={40} />
        </div>
        <h1 className="message-title">{title}</h1>
        <p className="muted">{S.game.waitingOthers}</p>
        {view.progress ? <Progress done={view.progress.done} total={view.progress.total} /> : null}
        <ul className="avatar-row" aria-label={S.lobby.players}>
          {players.map((p) => (
            <li key={p.id} title={p.name}>
              <Avatar player={p} size={36} />
            </li>
          ))}
        </ul>
      </div>
      <ConfirmButton className="linkish centered" label={<><Icon name="leave" size={16} /> {S.lobby.leave}</>} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </main>
  );
}
