import { useEffect, useRef, useState } from "react";
import type { PlayerId } from "@dtg/protocol";
import { sound } from "../audio/sound.js";
import { playerName, type RoomView } from "../room-state.js";
import { Avatar } from "./Avatar.js";

export type FlashTone = "good" | "bad" | "info";

/** How long an event banner stays up. */
const FLASH_MS = 3400;

/**
 * A big banner across the big screen for whatever just happened (a right or wrong guess, a letter found),
 * so the room notices without reading the status line. It shows when `id` changes, never for an event that
 * was already there when the screen opened, and plays a sound to match.
 */
export function EventFlash({ id, text, tone, icon }: { id: number | null; text: string | null; tone: FlashTone; icon?: string }) {
  const seen = useRef(id);
  const [shown, setShown] = useState<{ id: number; text: string; tone: FlashTone; icon: string } | null>(null);

  useEffect(() => {
    if (id === null || id === seen.current || !text) return;
    seen.current = id;
    setShown({ id, text, tone, icon: icon ?? (tone === "good" ? "✓" : tone === "bad" ? "✗" : "•") });
    sound.play(tone === "good" ? "match" : tone === "bad" ? "buzz" : "step");
  }, [id, text, tone, icon]);

  const shownId = shown?.id ?? null;
  useEffect(() => {
    if (shownId === null) return;
    const t = setTimeout(() => setShown((cur) => (cur?.id === shownId ? null : cur)), FLASH_MS);
    return () => clearTimeout(t);
  }, [shownId]);

  if (!shown) return null;
  return (
    <div key={shown.id} className={`event-flash ${shown.tone}`} role="status" aria-live="assertive">
      <span className="event-flash-icon" aria-hidden="true">
        {shown.icon}
      </span>
      <span className="event-flash-text">{shown.text}</span>
    </div>
  );
}

interface Pop {
  key: string;
  player: PlayerId;
}

/**
 * Name chips that pop up along the bottom of the big screen as players hand in or vote: everyone sees at
 * a glance who just finished. Players already done when the screen opened don't pop.
 */
export function ArrivalPops({ view, ids, verb }: { view: RoomView; ids: readonly PlayerId[]; verb: string }) {
  const known = useRef(new Set(ids));
  const [pops, setPops] = useState<Pop[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    const fresh = ids.filter((p) => !known.current.has(p));
    // Someone who takes their answer back can pop again when they hand in again.
    known.current = new Set(ids);
    if (fresh.length === 0) return;
    const added = fresh.map((player) => ({ key: `${player}-${Date.now()}`, player }));
    setPops((cur) => [...cur.slice(-6), ...added]);
    sound.play("pop");
    const keys = new Set(added.map((a) => a.key));
    const t = setTimeout(() => {
      timers.current.delete(t);
      setPops((cur) => cur.filter((x) => !keys.has(x.key)));
    }, 2600);
    timers.current.add(t);
  }, [ids]);

  return (
    <div className="arrival-pops" aria-live="polite">
      {pops.map((p) => {
        const player = view.players.find((x) => x.id === p.player);
        return (
          <span key={p.key} className="arrival-pop">
            {player ? <Avatar player={player} size={36} /> : null}
            <span>
              <b>{playerName(view, p.player)}</b> {verb}
            </span>
          </span>
        );
      })}
    </div>
  );
}
