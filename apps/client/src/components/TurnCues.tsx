import { useEffect, useRef, type CSSProperties } from "react";
import { sound } from "../audio/sound.js";
import { playerName, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import { myTurnKey, turnOf } from "../turn.js";
import { Avatar, swatchOf } from "./Avatar.js";

/** Two short buzzes: long enough to feel in a hand or a pocket. */
const BUZZ = [180, 90, 180];

/** Buzzes the phone. False where it can't: iPhones have no vibration for web pages. */
function buzz(): boolean {
  try {
    return typeof navigator.vibrate === "function" && navigator.vibrate(BUZZ);
  } catch {
    return false;
  }
}

/** On a phone, as the turn comes round to its player: a buzz (a ding where the phone can't buzz) and a flash round the screen. */
export function YourTurn({ view }: { view: RoomView }) {
  const key = myTurnKey(view);
  // Tile Towns has always dinged as well.
  const dings = view.phase === "townsTurn";
  useEffect(() => {
    if (key === null) return;
    const buzzed = buzz();
    if (!buzzed || dings) sound.play("ding", true);
  }, [key, dings]);
  if (key === null) return null;
  return (
    <div key={key} className="your-turn" role="status">
      <span className="your-turn-text">{S.turn.yours}</span>
    </div>
  );
}

const TEAM_COLOURS = { red: "#e5484d", blue: "#4a90e2" };

/**
 * On the big screen, whose turn it is: the edge of the screen glows in their colour, and their name comes up
 * large, then settles at the foot of the screen for as long as the turn lasts. It gives a wiggle now and
 * then once a turn has gone on for a while.
 */
export function TurnSpotlight({ view }: { view: RoomView }) {
  const turn = turnOf(view);
  const shown = turn?.spotlight && turn.players.length > 0 ? turn : null;
  const key = shown?.key ?? null;
  const last = useRef(key);
  useEffect(() => {
    if (key !== null && key !== last.current) sound.play("ding");
    last.current = key;
  }, [key]);
  if (!shown) return null;
  const colour = shown.team ? TEAM_COLOURS[shown.team] : swatchOf(view, shown.players[0]!).bg;
  const names = shown.players.map((p) => playerName(view, p));
  return (
    <div key={shown.key} className="turn-spot" style={{ "--turn": colour } as CSSProperties}>
      <div className="turn-frame" aria-hidden="true" />
      <div className="turn-pill" role="status" aria-live="polite">
        <span className="turn-faces">
          {shown.players.slice(0, 5).map((id) => {
            const player = view.players.find((p) => p.id === id);
            return player ? <Avatar key={id} player={player} size={52} /> : null;
          })}
        </span>
        <span className="turn-words">
          <b>{names.length === 1 ? S.turn.of(names[0]!) : shown.team ? S.turn.ofTeam(shown.team) : S.turn.waitingOn(names)}</b>
          <span>{shown.action}</span>
        </span>
      </div>
    </div>
  );
}
