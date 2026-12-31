import { useCallback, useEffect, useReducer, useRef } from "react";
import type { ClientMessageBody, CodesTeam, ShadeSquare, Drawing, Emoji, GameId, ModeKey, ModeValue, PlayerId, Reaction, Settings, StepId, TileCell, TownsKind, TownsMove, TownsPowerUse } from "@dtg/protocol";
import { lookupRoom, roomSocketUrl } from "./api.js";
import { RoomConnection } from "./net/connection.js";
import { initialView, roomReducer, type RoomView } from "./room-state.js";
import { forgetSeat, rememberSeat, sessionSeat } from "./seat.js";

/** A Hex Harvest move. */
export type HarvestMessage = Extract<ClientMessageBody, { type: `harvest${string}` }>;

export interface RoomActions {
  /** The host goes on with the picked game; then, in setup, starts it or goes back to picking. */
  startGame(): void;
  beginGame(): void;
  backToGames(): void;
  /** In setup: this player's vote on a mode (null takes it back); the host sets every mode to the room's pick. */
  voteMode(key: ModeKey, value: ModeValue | null): void;
  applyModeVotes(): void;
  /** Changes this player's name (before a game starts). */
  rename(name: string): void;
  /** Pick your colour (an index into PLAYER_COLOURS). */
  setColour(colour: number): void;
  /** The host picks the next game. */
  pickGame(game: GameId): void;
  /** Word tiles: save the layout, call "Peel!" with it, or dump a tile. */
  tilesGrid(grid: TileCell[]): void;
  tilesPeel(grid: TileCell[]): void;
  tilesDump(tile: number): void;
  /** Imposter: a word for the pool, the first round started early, a vote, a vote to end, owning up, and moving on. */
  imposterWord(category: string, text: string): void;
  imposterBegin(): void;
  imposterVote(target: PlayerId | null): void;
  imposterEnd(end: boolean): void;
  imposterReveal(): void;
  imposterNext(): void;
  /** Imposter, with a word grid: the found imposter names the word. */
  imposterGuess(word: string): void;
  /** Letter Probe: set your word, ask for a letter, choose which card to turn over, guess a whole word. */
  probeWord(word: string, before: number, after: number): void;
  probeAsk(target: PlayerId, letter: string): void;
  probeExpose(slot: number): void;
  probeGuess(target: PlayerId, word: string): void;
  /** Fake Definitions: send a made-up definition, pick the one you think is real, move on to the next word. */
  bluffDefinition(text: string): void;
  bluffVote(option: number): void;
  bluffNext(): void;
  /** Then & Now: put the card at this spot on the timeline, guess its year, back a guessed year, move on (host). */
  timelinePlace(round: number, slot: number): void;
  timelineYear(round: number, year: number): void;
  timelineBet(round: number, year: number): void;
  timelineNext(): void;
  /** On the Dial: the reader's clue, a guesser's dial, move on (host). */
  dialClue(round: number, text: string): void;
  dialGuess(round: number, dial: number): void;
  dialNext(): void;
  /** Shade Hunt: the cue giver's clue, a pick for the clue the round is on, move on (host). */
  shadeClue(round: number, text: string): void;
  shadePick(round: number, stage: number, square: ShadeSquare): void;
  shadeNext(): void;
  /** Hex Harvest: every move, sent as is (the server checks it). */
  harvest(m: HarvestMessage): void;
  /** Tile Towns: lay the drawn tile, turned, with what to do with a piece. */
  townsPlace(turn: number, x: number, y: number, rot: number, move: TownsMove, kind?: TownsKind, power?: TownsPowerUse): void;
  /** Tile Towns: ask where the tile could go with a mason or saboteur. */
  townsPowerAsk(turn: number, kind: TownsKind, power: "mason" | "saboteur"): void;
  /** Who Wrote That?: send an answer, match an answer to a player, move on to the next prompt. */
  thingsAnswer(text: string): void;
  thingsGuess(answer: number, player: PlayerId): void;
  thingsNext(): void;
  /** Patchwork: send a prompt (empty asks the room for one), hand in a square (false if it could not be sent), rate the sheet on show, move on. */
  patchPrompt(text: string): void;
  patchDrawing(turn: number, drawing: Drawing): boolean;
  patchVote(sheet: number, stars: number): void;
  patchNext(): void;
  /** Pinpoint: drop this player's pin for the round, move on from an answer. */
  /** Pinpoint: where the pin is now (it counts if time runs out), and sending it for good. */
  mapPlace(round: number, lat: number, lon: number): void;
  mapGuess(round: number, lat: number, lon: number): void;
  mapNext(): void;
  /** Pinpoint, teams voting on a pin: the teammate whose pin should count. */
  mapPick(round: number, player: PlayerId): void;
  /** Pinpoint, bets: back this player's pin as the closest. */
  mapBet(round: number, player: PlayerId): void;
  /** In Sync: play your lowest card (timed from now), ask for a throwing star or take that back, deal the next level. */
  mindPlay(level: number): void;
  mindStar(on: boolean): void;
  mindNext(): void;
  /** Cover Names: join a team, take or leave the spymaster's seat, shuffle the teams, start play, give a clue, pick a word, end the turn. */
  codesTeam(team: CodesTeam): void;
  codesSpymaster(on: boolean): void;
  codesShuffle(): void;
  codesBegin(): void;
  codesClue(word: string, count: number): void;
  codesGuess(card: number): void;
  codesPass(): void;
  /** Checks this device's clock against the room's again. */
  resyncClock(): void;
  updateSettings(settings: Partial<Settings>): void;
  addBot(): void;
  removeBots(): void;
  submitPrompt(text: string, surprise?: boolean): void;
  submitDrawing(drawing: Drawing): void;
  submitGuess(text: string): void;
  advanceReveal(): void;
  storyVotes(story: number, votes: { step: StepId; reaction: Reaction }[]): void;
  sendEmoji(counts: Partial<Record<Emoji, number>>): void;
  favouriteVote(step: StepId): void;
  /** The server's clock (epoch ms), from the clock sync. */
  serverNow(): number;
  kick(player: PlayerId): void;
  playAgain(): void;
  /** The host hands the host crown to another player. */
  makeHost(player: PlayerId): void;
  /** Mid-game: the host stops the game and takes everyone back to the lobby. */
  endGame(): void;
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
 * `role: "display"` and no name. The connection keeps the reconnect token in sessionStorage, retries
 * with backoff, and is woken when the page becomes visible again (iOS suspends sockets in the background).
 */
export function useRoom(args: { code: string; role: "player" | "display"; name?: string }): UseRoom {
  const { code, role, name } = args;
  const [view, dispatch] = useReducer(roomReducer, undefined, initialView);
  const connRef = useRef<RoomConnection | null>(null);

  useEffect(() => {
    const seat = sessionSeat(code);
    // A big screen keeps its token in the tab, so a refresh keeps its host role.
    const screenSeat = sessionSeat(`${code}:screen`);
    const loadToken = role === "player" ? seat.loadToken : screenSeat.loadToken;
    // Players also remember the seat on the device, so they can return after closing the tab or leaving.
    const saveToken =
      role === "player"
        ? (t: string | null) => {
            seat.saveToken(t);
            // The name as it is now: it may have been changed since this connection was made.
            const current = seat.loadName() ?? name;
            if (t && current) rememberSeat(code, { token: t, name: current });
          }
        : screenSeat.saveToken;

    let checkTimer: ReturnType<typeof setTimeout> | null = null;
    const stopChecking = () => {
      if (checkTimer) clearTimeout(checkTimer);
      checkTimer = null;
    };
    let reconnecting = false;

    const conn: RoomConnection = new RoomConnection({
      url: roomSocketUrl(code, window.location, role),
      role,
      ...(name !== undefined ? { name } : {}),
      loadToken,
      saveToken,
      onMessage: (message) => dispatch({ type: "message", message }),
      onFatal: (fatalCode, message) => {
        if (fatalCode === "kicked" || fatalCode === "badToken") forgetSeat(code);
        dispatch({ type: "fatal", fatal: { code: fatalCode, message } });
      },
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
              forgetSeat(code);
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
      // Keep the token: navigating away or refreshing is not leaving.
      conn.disconnect();
      connRef.current = null;
    };
  }, [code, role, name]);

  const send = useCallback((body: Parameters<RoomConnection["send"]>[0]): boolean => connRef.current?.send(body) ?? false, []);
  const startGame = useCallback(() => void send({ type: "startGame" }), [send]);
  const beginGame = useCallback(() => void send({ type: "beginGame" }), [send]);
  const backToGames = useCallback(() => void send({ type: "backToGames" }), [send]);
  const voteMode = useCallback((key: ModeKey, value: ModeValue | null) => void send({ type: "voteMode", key, value }), [send]);
  const applyModeVotes = useCallback(() => void send({ type: "applyModeVotes" }), [send]);
  const rename = useCallback((to: string) => void send({ type: "rename", name: to }), [send]);
  const setColour = useCallback((colour: number) => void send({ type: "setColour", colour }), [send]);
  const pickGame = useCallback((game: GameId) => void send({ type: "pickGame", game }), [send]);
  const tilesGrid = useCallback((grid: TileCell[]) => void send({ type: "tilesGrid", grid }), [send]);
  const tilesPeel = useCallback((grid: TileCell[]) => void send({ type: "tilesPeel", grid }), [send]);
  const tilesDump = useCallback((tile: number) => void send({ type: "tilesDump", tile }), [send]);
  const imposterWord = useCallback((category: string, text: string) => void send({ type: "imposterWord", category, text }), [send]);
  const imposterBegin = useCallback(() => void send({ type: "imposterBegin" }), [send]);
  const imposterVote = useCallback((target: PlayerId | null) => void send({ type: "imposterVote", target }), [send]);
  const imposterEnd = useCallback((end: boolean) => void send({ type: "imposterEnd", end }), [send]);
  const imposterReveal = useCallback(() => void send({ type: "imposterReveal" }), [send]);
  const imposterNext = useCallback(() => void send({ type: "imposterNext" }), [send]);
  const imposterGuess = useCallback((word: string) => void send({ type: "imposterGuess", word }), [send]);
  const probeWord = useCallback((word: string, before: number, after: number) => void send({ type: "probeWord", word, before, after }), [send]);
  const probeAsk = useCallback((target: PlayerId, letter: string) => void send({ type: "probeAsk", target, letter }), [send]);
  const probeExpose = useCallback((slot: number) => void send({ type: "probeExpose", slot }), [send]);
  const probeGuess = useCallback((target: PlayerId, word: string) => void send({ type: "probeGuess", target, word }), [send]);
  const bluffDefinition = useCallback((text: string) => void send({ type: "bluffDefinition", text }), [send]);
  const bluffVote = useCallback((option: number) => void send({ type: "bluffVote", option }), [send]);
  const bluffNext = useCallback(() => void send({ type: "bluffNext" }), [send]);
  const timelinePlace = useCallback((round: number, slot: number) => void send({ type: "timelinePlace", round, slot }), [send]);
  const timelineYear = useCallback((round: number, year: number) => void send({ type: "timelineYear", round, year }), [send]);
  const timelineBet = useCallback((round: number, year: number) => void send({ type: "timelineBet", round, year }), [send]);
  const timelineNext = useCallback(() => void send({ type: "timelineNext" }), [send]);
  const dialClue = useCallback((round: number, text: string) => void send({ type: "dialClue", round, text }), [send]);
  const dialGuess = useCallback((round: number, dial: number) => void send({ type: "dialGuess", round, dial }), [send]);
  const dialNext = useCallback(() => void send({ type: "dialNext" }), [send]);
  const shadeClue = useCallback((round: number, text: string) => void send({ type: "shadeClue", round, text }), [send]);
  const shadePick = useCallback((round: number, stage: number, square: ShadeSquare) => void send({ type: "shadePick", round, stage, square }), [send]);
  const shadeNext = useCallback(() => void send({ type: "shadeNext" }), [send]);
  const harvest = useCallback((m: HarvestMessage) => void send(m), [send]);
  const townsPlace = useCallback(
    (turn: number, x: number, y: number, rot: number, move: TownsMove, kind?: TownsKind, power?: TownsPowerUse) => void send({ type: "townsPlace", turn, x, y, rot, move, ...(kind ? { kind } : {}), ...(power ? { power } : {}) }),
    [send],
  );
  const townsPowerAsk = useCallback((turn: number, kind: TownsKind, power: "mason" | "saboteur") => void send({ type: "townsPowerAsk", turn, kind, power }), [send]);
  const thingsAnswer = useCallback((text: string) => void send({ type: "thingsAnswer", text }), [send]);
  const thingsGuess = useCallback((answer: number, player: PlayerId) => void send({ type: "thingsGuess", answer, player }), [send]);
  const thingsNext = useCallback(() => void send({ type: "thingsNext" }), [send]);
  const patchPrompt = useCallback((text: string) => void send({ type: "patchPrompt", text }), [send]);
  const patchDrawing = useCallback((turn: number, drawing: Drawing) => send({ type: "patchDrawing", turn, drawing }), [send]);
  const patchVote = useCallback((sheet: number, stars: number) => void send({ type: "patchVote", sheet, stars }), [send]);
  const patchNext = useCallback(() => void send({ type: "patchNext" }), [send]);
  const mapPlace = useCallback((round: number, lat: number, lon: number) => void send({ type: "mapPlace", round, lat, lon }), [send]);
  const mapGuess = useCallback((round: number, lat: number, lon: number) => void send({ type: "mapGuess", round, lat, lon }), [send]);
  const mapNext = useCallback(() => void send({ type: "mapNext" }), [send]);
  const mapPick = useCallback((round: number, player: PlayerId) => void send({ type: "mapPick", round, player }), [send]);
  const mapBet = useCallback((round: number, player: PlayerId) => void send({ type: "mapBet", round, player }), [send]);
  const mindPlay = useCallback((level: number) => void send({ type: "mindPlay", level, at: Math.round(connRef.current?.clock.serverNow() ?? Date.now()) }), [send]);
  const mindStar = useCallback((on: boolean) => void send({ type: "mindStar", on }), [send]);
  const mindNext = useCallback(() => void send({ type: "mindNext" }), [send]);
  const resyncClock = useCallback(() => connRef.current?.resync(), []);
  const codesTeam = useCallback((team: CodesTeam) => void send({ type: "codesTeam", team }), [send]);
  const codesSpymaster = useCallback((on: boolean) => void send({ type: "codesSpymaster", on }), [send]);
  const codesShuffle = useCallback(() => void send({ type: "codesShuffle" }), [send]);
  const codesBegin = useCallback(() => void send({ type: "codesBegin" }), [send]);
  const codesClue = useCallback((word: string, count: number) => void send({ type: "codesClue", word, count }), [send]);
  const codesGuess = useCallback((card: number) => void send({ type: "codesGuess", card }), [send]);
  const codesPass = useCallback(() => void send({ type: "codesPass" }), [send]);
  const updateSettings = useCallback((settings: Partial<Settings>) => void send({ type: "updateSettings", settings }), [send]);
  const addBot = useCallback(() => void send({ type: "addBot" }), [send]);
  const removeBots = useCallback(() => void send({ type: "removeBots" }), [send]);
  // The round is read at send time from the latest view, so an auto-submit at the deadline names the right round.
  const viewRef = useRef(view);
  viewRef.current = view;
  const handIn = useCallback(
    (make: (round: number) => Parameters<RoomConnection["send"]>[0]) => {
      const round = viewRef.current.round;
      if (send(make(round))) dispatch({ type: "submitted", round });
    },
    [send],
  );
  const submitPrompt = useCallback((text: string, surprise?: boolean) => handIn((round) => ({ type: "submitPrompt", round, text, ...(surprise ? { surprise } : {}) })), [handIn]);
  const submitDrawing = useCallback((drawing: Drawing) => handIn((round) => ({ type: "submitDrawing", round, drawing })), [handIn]);
  const submitGuess = useCallback((text: string) => handIn((round) => ({ type: "submitGuess", round, text })), [handIn]);
  const advanceReveal = useCallback(() => void send({ type: "advanceReveal" }), [send]);
  const storyVotes = useCallback((story: number, votes: { step: StepId; reaction: Reaction }[]) => void send({ type: "storyVotes", story, votes }), [send]);
  const sendEmoji = useCallback((counts: Partial<Record<Emoji, number>>) => void send({ type: "reactions", counts }), [send]);
  const favouriteVote = useCallback((step: StepId) => void send({ type: "favouriteVote", step }), [send]);
  const serverNow = useCallback(() => connRef.current?.clock.serverNow() ?? Date.now(), []);
  const kick = useCallback((player: PlayerId) => void send({ type: "kick", player }), [send]);
  const playAgain = useCallback(() => void send({ type: "playAgain" }), [send]);
  const makeHost = useCallback((player: PlayerId) => void send({ type: "makeHost", player }), [send]);
  const endGame = useCallback(() => void send({ type: "endGame" }), [send]);
  const dismissNotice = useCallback(() => dispatch({ type: "dismissNotice" }), []);
  const leave = useCallback(() => {
    const conn = connRef.current;
    if (!conn) return;
    conn.send({ type: "leave" });
    conn.close(); // also forgets the token
    sessionSeat(code).clear();
  }, [code]);

  return {
    view,
    startGame,
    beginGame,
    backToGames,
    voteMode,
    applyModeVotes,
    rename,
    setColour,
    pickGame,
    tilesGrid,
    tilesPeel,
    tilesDump,
    imposterWord,
    imposterBegin,
    imposterVote,
    imposterEnd,
    imposterReveal,
    imposterNext,
    imposterGuess,
    probeWord,
    probeAsk,
    probeExpose,
    probeGuess,
    bluffDefinition,
    bluffVote,
    bluffNext,
    timelinePlace,
    timelineYear,
    timelineBet,
    timelineNext,
    dialClue,
    dialGuess,
    dialNext,
    shadeClue,
    shadePick,
    shadeNext,
    harvest,
    townsPlace,
    townsPowerAsk,
    thingsAnswer,
    thingsGuess,
    thingsNext,
    patchPrompt,
    patchDrawing,
    patchVote,
    patchNext,
    mapPlace,
    mapGuess,
    mapNext,
    mapPick,
    mapBet,
    mindPlay,
    mindStar,
    mindNext,
    resyncClock,
    codesTeam,
    codesSpymaster,
    codesShuffle,
    codesBegin,
    codesClue,
    codesGuess,
    codesPass,
    updateSettings,
    addBot,
    removeBots,
    submitPrompt,
    submitDrawing,
    submitGuess,
    advanceReveal,
    storyVotes,
    sendEmoji,
    favouriteVote,
    serverNow,
    kick,
    playAgain,
    makeHost,
    endGame,
    leave,
    dismissNotice,
  };
}
