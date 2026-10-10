import { isHost, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Icon } from "./Icon.js";
import { Page } from "./Screens.js";

/** What the room is doing, as text. A stand-in until the play and reveal screens (milestones 4 and 5) exist. */
export function phaseLine(view: RoomView): string {
  const phase = S.inGame.phase[view.phase];
  return view.totalRounds > 0 && ["prompts", "draw", "guess"].includes(view.phase) ? `${S.inGame.round(view.round + 1, view.totalRounds)} · ${phase}` : phase;
}

export function InGame({ view, onPlayAgain, onLeave }: { view: RoomView; onPlayAgain: () => void; onLeave: () => void }) {
  return (
    <Page className="center">
      <div className="message">
        <h1 className="message-title">{S.inGame.title}</h1>
        <p className="phase-line">{phaseLine(view)}</p>
        <p className="muted">{S.inGame.body}</p>
        {view.phase === "results" && isHost(view) ? (
          <button type="button" className="btn primary" onClick={onPlayAgain}>
            {S.inGame.playAgain}
          </button>
        ) : null}
        <ConfirmButton className="linkish centered" label={<><Icon name="leave" size={16} /> {S.lobby.leave}</>} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
      </div>
    </Page>
  );
}
