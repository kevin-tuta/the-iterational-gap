import { useCallback, useEffect, useReducer, useRef } from "react";
import type { Avatar, PlayerId, Settings } from "@dtg/protocol";
import { loadAvatar, saveAvatar } from "./avatar-store.js";
import { lookupRoom, roomSocketUrl } from "./api.js";
import { RoomConnection } from "./net/connection.js";
import { initialView, roomReducer, type RoomView } from "./room-state.js";
import { roomSeat } from "./seat.js";
import { answerForSeat } from "./seat-presence.js";

export interface RoomActions {
  startGame(): void;
  kick(player: PlayerId): void;
  playAgain(): void;
  /** Host only: change some settings (lobby only); everyone sees it at once. */
  updateSettings(settings: Partial<Settings>): void;
  /** Change this player's avatar, and remember it on this device for future rooms. */
  setAvatar(avatar: Avatar): void;
  /** Tells the room this player is leaving for good and forgets the seat. */
  leave(): void;
  dismissNotice(): void;
}

export interface UseRoom extends RoomActions {
  view: RoomView;
}

/** While reconnecting, ask the server whether the room still exists this often (ms), after the first wait. */
const GONE_CHECK_FIRST_MS = 4000;
const GONE_CHECK_EVERY_MS = 10_000;

/**
 * One live connection to a room, as React state. Players pass their name; a big screen passes
 * `role: "display"` and no name. The connection keeps the reconnect token (see seat.ts), retries
 * with backoff, and is woken when the page becomes visible again (iOS suspends sockets in the background).
 */
export function useRoom(args: { code: string; role: "player" | "display"; name?: string }): UseRoom {
  const { code, role, name } = args;
  const [view, dispatch] = useReducer(roomReducer, undefined, initialView);
  const connRef = useRef<RoomConnection | null>(null);

  useEffect(() => {
    const seat = roomSeat(code);
    // A big screen has no seat to remember.
    const loadToken = role === "player" ? seat.loadToken : () => null;
    const saveToken = role === "player" ? seat.saveToken : () => undefined;

    let checkTimer: ReturnType<typeof setTimeout> | null = null;
    const stopChecking = () => {
      if (checkTimer) clearTimeout(checkTimer);
      checkTimer = null;
    };
    let reconnecting = false;

    const conn: RoomConnection = new RoomConnection({
      url: roomSocketUrl(code, window.location),
      role,
      ...(name !== undefined ? { name } : {}),
      ...(role === "player" ? { getAvatar: loadAvatar } : {}),
      loadToken,
      saveToken,
      onMessage: (message) => dispatch({ type: "message", message }),
      onFatal: (fatalCode, message) => dispatch({ type: "fatal", fatal: { code: fatalCode, message } }),
      onStatus: (status) => {
        dispatch({ type: "status", status });
        reconnecting = status === "reconnecting";
        if (!reconnecting) {
          stopChecking();
          return;
        }
        // A room that was deleted (empty for 30 minutes) would otherwise be retried forever.
        const check = (): void => {
          checkTimer = null;
          void lookupRoom(code).then((result) => {
            if (!reconnecting) return;
            if (result === "missing") {
              conn.close();
              dispatch({ type: "fatal", fatal: { code: "roomGone", message: "room closed" } });
            } else {
              checkTimer = setTimeout(check, GONE_CHECK_EVERY_MS);
            }
          });
        };
        if (!checkTimer) checkTimer = setTimeout(check, GONE_CHECK_FIRST_MS);
      },
    });
    connRef.current = conn;
    conn.start();
    // Tell other tabs in this browser that this seat is taken, so they don't take it over.
    const stopAnswering = role === "player" ? answerForSeat(seat.loadToken) : () => undefined;

    const wake = (): void => {
      if (document.visibilityState === "visible") conn.wake();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    window.addEventListener("pageshow", wake);

    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("pageshow", wake);
      stopChecking();
      stopAnswering();
      // Keep the token: navigating away or refreshing is not leaving.
      conn.disconnect();
      connRef.current = null;
    };
  }, [code, role, name]);

  const startGame = useCallback(() => void connRef.current?.send({ type: "startGame" }), []);
  const kick = useCallback((player: PlayerId) => void connRef.current?.send({ type: "kick", player }), []);
  const playAgain = useCallback(() => void connRef.current?.send({ type: "playAgain" }), []);
  const updateSettings = useCallback((settings: Partial<Settings>) => void connRef.current?.send({ type: "updateSettings", settings }), []);
  const setAvatar = useCallback((avatar: Avatar) => {
    saveAvatar(avatar);
    connRef.current?.send({ type: "setAvatar", avatar });
  }, []);
  const dismissNotice = useCallback(() => dispatch({ type: "dismissNotice" }), []);
  const leave = useCallback(() => {
    const conn = connRef.current;
    if (!conn) return;
    conn.send({ type: "leave" });
    conn.close(); // also forgets the token
    roomSeat(code).clear();
  }, [code]);

  return { view, startGame, kick, playAgain, updateSettings, setAvatar, leave, dismissNotice };
}
