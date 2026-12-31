import type { PlayerId } from "@dtg/protocol";
import type { RoomView } from "./room-state.js";
import { S } from "./strings.js";

/** Whose move it is, in a game that takes turns. */
export interface Turn {
  /** Changes when the turn passes, or when the same player is asked for something new. */
  key: string;
  /** Everyone the room is waiting on: one player, or a team. */
  players: PlayerId[];
  /** What they have to do, in a few words. */
  action: string;
  /** Cover Names: the team whose turn it is. */
  team?: "red" | "blue";
  /** The big screen puts these players in the spotlight (not when nearly everyone is asked at once: it shows who is done instead). */
  spotlight: boolean;
}

/** The turn as this device sees it, or null while nobody in particular is up (everyone writes, draws or guesses together). */
export function turnOf(view: RoomView): Turn | null {
  const one = (key: string, player: PlayerId, action: string): Turn => ({ key, players: [player], action, spotlight: true });
  switch (view.phase) {
    case "probe": {
      const st = view.probe?.state;
      if (st?.pending) return one(`probe-choose-${st.pending.target}`, st.pending.target, S.turn.turnOver);
      return st?.turn ? one(`probe-${st.turn}`, st.turn, S.turn.askLetter) : null;
    }
    case "thingsGuess": {
      const b = view.things?.board;
      return b?.turn ? one(`things-${b.round}-${b.turn}`, b.turn, S.turn.matchAnswer) : null;
    }
    case "townsTurn": {
      const st = view.towns?.state;
      return st ? one(`towns-${st.turn}`, st.current, S.turn.layTile) : null;
    }
    case "harvest": {
      const b = view.harvest?.board;
      if (!b || b.stage === "over") return null;
      if (b.stage === "discard") {
        const players = b.players.filter((p) => p.discard > 0).map((p) => p.id);
        return players.length > 0 ? { key: `harvest-discard-${b.turnNo}`, players, action: S.turn.discard, spotlight: true } : null;
      }
      if (b.stage === "special") return b.special ? one(`harvest-special-${b.turnNo}-${b.special}`, b.special, S.turn.build) : null;
      const actions = { setupSettlement: S.turn.placeSettlement, setupRoad: S.turn.placeRoad, roll: S.turn.roll, robber: S.turn.robber, main: S.turn.tradeBuild };
      return one(`harvest-${b.turnNo}-${b.turn}`, b.turn, actions[b.stage]);
    }
    case "codes": {
      const b = view.codes?.board;
      if (!b || b.over) return null;
      const spymaster = b.spymasters[b.turn];
      const clueing = b.stage === "clue";
      const players = clueing ? (spymaster ? [spymaster] : []) : b.teams.filter((t) => t.team === b.turn && t.player !== spymaster).map((t) => t.player);
      return { key: `codes-${b.turns.length}-${b.turn}-${b.stage}`, players, action: clueing ? S.turn.giveClue : S.turn.pickWords, team: b.turn, spotlight: true };
    }
    case "dialClue": {
      const r = view.dial?.round;
      return r ? one(`dial-clue-${r.round}`, r.reader, S.turn.giveClue) : null;
    }
    case "dialGuess": {
      const r = view.dial?.round;
      return r ? { key: `dial-guess-${r.round}`, players: r.players.filter((p) => p !== r.reader && !r.done.includes(p)), action: S.turn.setDial, spotlight: false } : null;
    }
    case "shadeClue": {
      const r = view.shade?.round;
      return r ? one(`shade-clue-${r.round}-${r.stage}`, r.cue, S.turn.giveClue) : null;
    }
    case "shadePick": {
      const r = view.shade?.round;
      return r ? { key: `shade-pick-${r.round}-${r.stage}`, players: r.players.filter((p) => p !== r.cue && !r.done.includes(p)), action: S.turn.pickShade, spotlight: false } : null;
    }
    case "imposterRound": {
      const r = view.imposter?.round;
      // Only the first clue has a known speaker: the rest is said out loud, and the app can't follow it.
      return r ? { key: `imposter-${r.round}`, players: [r.starter], action: S.turn.firstClue, spotlight: false } : null;
    }
    default:
      return null;
  }
}

/** This device's player is up: the turn's key, or null. */
export function myTurnKey(view: RoomView): string | null {
  const t = view.you === null ? null : turnOf(view);
  return t && t.players.includes(view.you!) ? t.key : null;
}
