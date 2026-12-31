import {
  BLANK_DRAWING,
  DEADLINE_GRACE_MS,
  DEFAULT_GAME,
  DEFAULT_SETTINGS,
  GAME_MODES,
  type ModeVote,
  type Phase,
  type PlayerId,
  type PublicPlayer,
  type RoomSnapshot,
  type ServerMessageBody,
  type Task,
} from "@dtg/protocol";
import type { Ctx, Sender } from "./context.js";
import type { ChainState, GameState, PlayerState, RoomState, ScreenState, StepState } from "./types.js";

/** Read-only helpers and view builders shared by every feature. */

export function findPlayer(state: RoomState, id: PlayerId | null | undefined): PlayerState | undefined {
  return id ? state.players.find((p) => p.id === id) : undefined;
}

export function connsOf(state: RoomState, player: PlayerId): string[] {
  return Object.entries(state.conns)
    .filter(([, p]) => p === player)
    .map(([c]) => c);
}

export function publicPlayers(state: RoomState): PublicPlayer[] {
  return state.players.map((p) => {
    return { id: p.id, name: p.name, avatar: p.avatar, connected: p.connected, status: p.status, ...(p.bot ? { bot: true } : {}), ...(p.colour !== undefined ? { colour: p.colour } : {}) };
  });
}

export function roomUpdate(state: RoomState): ServerMessageBody {
  return { type: "roomUpdate", players: publicPlayers(state), hostId: state.hostId, hostScreen: state.hostScreen ?? null, pick: state.pick ?? DEFAULT_GAME, settings: { ...DEFAULT_SETTINGS, ...state.settings }, modeVotes: modeVotes(state) };
}

/** The votes on the chosen game's modes, as each value and who wants it (only in setup, only from people who will play). */
export function modeVotes(state: RoomState): ModeVote[] {
  const game = state.gameId;
  if (state.phase !== "setup" || !game) return [];
  const voters = playingPlayers(state).map((p) => p.id);
  const out: ModeVote[] = [];
  for (const mode of GAME_MODES[game]) {
    for (const value of mode.values) {
      const players = voters.filter((id) => state.modeVotes?.[id]?.[mode.key] === value);
      if (players.length > 0) out.push({ key: mode.key, value, players });
    }
  }
  return out;
}

/** The connection id → big screen id map lives in `conns` as null; screens keep their own list of connections. */
export function screenConnsOf(state: RoomState, screen: string): string[] {
  return Object.entries(state.screenConns ?? {})
    .filter(([, s]) => s === screen)
    .map(([c]) => c);
}

export function findScreen(state: RoomState, id: string | null | undefined): ScreenState | undefined {
  return id ? (state.screens ?? []).find((s) => s.id === id) : undefined;
}

/** True when this sender hosts: the host player, or the hosting big screen. */
export function canHost(state: RoomState, from: Sender): boolean {
  if (from.screen) return (state.hostScreen ?? null) === from.screen.id;
  return isHost(state, from.player);
}

export function snapshot(state: RoomState): RoomSnapshot {
  return {
    phase: state.phase,
    game: state.gameId ?? null,
    players: publicPlayers(state),
    hostId: state.hostId,
    hostScreen: state.hostScreen ?? null,
    pick: state.pick ?? DEFAULT_GAME,
    settings: { ...DEFAULT_SETTINGS, ...state.settings },
    modeVotes: modeVotes(state),
    ...roundOf(state),
    deadline: state.deadline,
  };
}

/** The round the room is on and how many there are, whichever game counts them (zeros for one that doesn't). */
function roundOf(state: RoomState): { round: number; totalRounds: number } {
  if (state.game) return { round: state.game.round, totalRounds: state.game.totalRounds };
  if (state.imposter) return { round: Math.max(0, state.imposter.round), totalRounds: state.imposter.rounds };
  if (state.bluff) return { round: state.bluff.round, totalRounds: state.bluff.rounds };
  if (state.things) return { round: state.things.round, totalRounds: state.things.rounds };
  if (state.patch) return { round: state.patch.game, totalRounds: state.patch.games };
  if (state.map) return { round: state.map.round, totalRounds: state.map.deck.length };
  if (state.mind) return { round: state.mind.level - 1, totalRounds: state.mind.levels };
  if (state.shade) return { round: state.shade.round, totalRounds: state.shade.rounds };
  if (state.harvest) return { round: state.harvest.turnNo, totalRounds: 0 };
  if (state.towns) return { round: state.towns.turn, totalRounds: state.towns.turn + state.towns.stack.length + (state.towns.tile ? 1 : 0) };
  if (state.dial) return { round: state.dial.round, totalRounds: state.dial.scales.length };
  if (state.timeline) return { round: state.timeline.round, totalRounds: state.timeline.cards.length };
  return { round: 0, totalRounds: 0 };
}

export function roundKind(round: number): "prompt" | "draw" | "guess" {
  return round === 0 ? "prompt" : round % 2 === 1 ? "draw" : "guess";
}

export function chainById(game: GameState, id: number): ChainState {
  const c = game.chains.find((ch) => ch.id === id);
  if (!c) throw new Error(`no chain ${id}`);
  return c;
}

/** The chain a player works on in the current round, if any. */
export function assignmentOf(game: GameState, player: PlayerId): number | null {
  const row = game.plan[game.round];
  if (!row) return null;
  for (const [c, p] of Object.entries(row)) if (p === player) return Number(c);
  return null;
}

/** Players who owe a submission this round. */
export function assignedPlayers(game: GameState): PlayerId[] {
  const row = game.plan[game.round] ?? {};
  return Object.values(row).filter((p): p is PlayerId => p !== null);
}

export function latestText(chain: ChainState): string | null {
  for (let i = chain.steps.length - 1; i >= 0; i--) {
    const s = chain.steps[i]!;
    if (!s.skipped && s.kind !== "drawing" && s.text !== null) return s.text;
  }
  return null;
}

export function latestDrawing(chain: ChainState): StepState | null {
  for (let i = chain.steps.length - 1; i >= 0; i--) {
    const s = chain.steps[i]!;
    if (!s.skipped && s.kind === "drawing") return s;
  }
  return null;
}

/** What a given player should be doing right now. Only ever their own task. */
export function taskFor(state: RoomState, player: PlayerId): Task | null {
  const game = state.game;
  if (!game) return null;
  const p = findPlayer(state, player);
  if (!p) return null;
  if (state.phase !== "prompts" && state.phase !== "draw" && state.phase !== "guess") return null;
  if (p.status === "waiting") return { kind: "wait", reason: "lateJoin" };
  const c = assignmentOf(game, player);
  if (c === null) return { kind: "wait", reason: "sittingOut" };
  const chain = chainById(game, c);
  if (chain.startRound === game.round) return { kind: "prompt", allowSurprise: state.settings.promptSource !== "players" };
  if (state.phase === "draw") {
    return { kind: "draw", text: latestText(chain) ?? "" };
  }
  return { kind: "guess", drawing: latestDrawing(chain)?.drawing ?? BLANK_DRAWING };
}

/** Moves to a phase and tells every connection, each with only their own task. */
export function setPhase(ctx: Ctx, phase: Phase, seconds: number | null): void {
  const s = ctx.state;
  s.phase = phase;
  s.deadline = seconds === null ? null : ctx.now + seconds * 1000;
  s.closeAt = s.deadline === null ? null : s.deadline + DEADLINE_GRACE_MS;
  sendPhaseToAll(ctx);
}

export function phaseMessage(state: RoomState, player: PlayerId | null): ServerMessageBody {
  return {
    type: "phase",
    phase: state.phase,
    game: state.gameId ?? null,
    ...roundOf(state),
    deadline: state.deadline,
    task: player ? taskFor(state, player) : null,
  };
}

export function sendPhaseToAll(ctx: Ctx): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, phaseMessage(ctx.state, player));
}

export function isHost(state: RoomState, player: PlayerState | null): boolean {
  return !!player && state.hostId === player.id;
}

export function playingPlayers(state: RoomState): PlayerState[] {
  return state.players.filter((p) => p.status === "playing");
}

/**
 * For a guess right after a drawing: who drew it and the text they drew. Only such a guess can be voted a
 * "match"; the drawer and the guesser can't judge their own.
 */
export function matchInfo(steps: readonly StepState[], index: number): { drawer: PlayerId | null; target: string } | null {
  const guess = steps[index];
  const drawing = steps[index - 1];
  if (!guess || guess.kind !== "guess" || !drawing || drawing.kind !== "drawing") return null;
  for (let i = index - 2; i >= 0; i--) {
    const st = steps[i]!;
    if (st.kind !== "drawing" && st.text !== null) return { drawer: drawing.author, target: st.text };
  }
  return null;
}

/** All non-skipped steps of a chain, in order: the story as revealed. */
export function storySteps(chain: ChainState): StepState[] {
  return chain.steps.filter((s) => !s.skipped);
}
