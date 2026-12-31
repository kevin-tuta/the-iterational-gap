import { DEFAULT_SETTINGS, MAP, MAP_CONTINENTS, MAP_VIEWS, ZOOM_CITIES, ZOOM_CONTINENTS, ZOOM_COUNTRIES, dealTeams, distanceKm, insideCountry, mapPoints, mapRegion, mapScaleKm, nearestOnCountry, type LatLon, type PlayerId, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { shapeOf } from "../../lib/geo/countries.js";
import { cluesOf } from "../../lib/geo/clues.js";
import { dealQuestions } from "../../lib/geo/questions.js";
import { streetShapeOf } from "../../lib/geo/streets.js";
import type { Ctx, Feature } from "../../shared/context.js";
import type { MapGuess, MapState } from "../../shared/types.js";
import { canHost, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Pinpoint. Each round the room names something to find (a country, a city, a building, where an event
 * happened, the country a famous person was born in, or in a city's game one of its streets) and everyone
 * drops one pin on a map with no names on it. The prompt shows alone for a moment before the map opens. A pin scores for how close it is and,
 * a little, for how soon it was dropped (the host can switch that off); a country counts as hit anywhere inside it. The round ends when
 * everyone has pinned or time runs out (a pin placed but not sent then counts), and the answer is shown with every pin.
 *
 * Three modes change the scoring. Closest wins: only the closest pin scores, one point (a tie goes to the
 * earlier pin). Elimination: the furthest pin each round is out (so is anyone who doesn't pin), staying in
 * scores a point, and the game lasts until one player is left; those who are out still pin, for nothing.
 * Hints over time: the prompt starts vague and adds two clues as the clock runs, and a pin's points are
 * multiplied by what the clue it was dropped on is worth.
 *
 * With teams, a round's score belongs to the team, three ways. Nearest: the team's closest pin counts.
 * Average: the average of its members' points (a member who doesn't pin counts as nothing). Vote: once the
 * pins are in, each team sees its own and votes on the one to count. Everyone on a team has the team's score.
 *
 * Bets (players for themselves, not in elimination): once the pins are in, everyone sees them all, with no
 * answer yet, and backs the one they think is closest, their own included. Backing the closest pin scores.
 */
export const map: Feature = {
  name: "map",
  messages: {
    mapPlace(ctx, from, msg) {
      const s = ctx.state;
      const g = s.map;
      const id = from.player?.id;
      // Late, or after the pin was sent: there is nothing to keep, and nothing the player needs to hear about it.
      if (!g || s.phase !== "mapGuess" || msg.round !== g.round || !id || !g.players.includes(id) || id in g.guesses) return;
      (g.placed ??= {})[id] = { lat: msg.lat, lon: msg.lon };
    },

    mapGuess(ctx, from, msg) {
      const s = ctx.state;
      const g = s.map;
      if (!g || s.phase !== "mapGuess" || msg.round !== g.round) return ctx.error(from.conn, "wrongPhase", "That round is over");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this round");
      if (id in g.guesses) return ctx.error(from.conn, "notAllowed", "Your pin is already in");
      g.guesses[id] = score(g, { lat: msg.lat, lon: msg.lon }, ctx.now);
      delete g.placed?.[id];
      if (needed(g).every((p) => p in g.guesses)) endRound(ctx, g);
      else sendRound(ctx);
    },

    mapPick(ctx, from, msg) {
      const s = ctx.state;
      const g = s.map;
      if (!g || s.phase !== "mapTeamVote" || msg.round !== g.round) return ctx.error(from.conn, "wrongPhase", "There is no vote on");
      const id = from.player?.id;
      if (!id || !g.voters.includes(id)) return ctx.error(from.conn, "notAllowed", "Your team has nothing to vote on");
      if (teamOf(g, msg.player) !== teamOf(g, id) || !(msg.player in g.guesses)) return ctx.error(from.conn, "notAllowed", "That isn't one of your team's pins");
      g.picks[id] = msg.player;
      if (g.voters.every((p) => p in g.picks)) settle(ctx, g);
      else sendVote(ctx);
    },

    mapBet(ctx, from, msg) {
      const s = ctx.state;
      const g = s.map;
      if (!g || s.phase !== "mapBet" || msg.round !== g.round) return ctx.error(from.conn, "wrongPhase", "There are no bets on");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this round");
      if (id in g.backs) return ctx.error(from.conn, "notAllowed", "Your bet is already in");
      if (!(msg.player in g.guesses)) return ctx.error(from.conn, "notAllowed", "That player didn't drop a pin");
      g.backs[id] = msg.player;
      if (g.players.every((p) => p in g.backs)) settle(ctx, g);
      else sendBets(ctx);
    },

    mapNext(ctx, from) {
      const s = ctx.state;
      const g = s.map;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || s.phase !== "mapReveal") return ctx.error(from.conn, "wrongPhase", "The round is not over yet");
      if (isLast(g)) finish(ctx, g);
      else startRound(ctx, g, g.round + 1);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "map") return;
      const st = { ...DEFAULT_SETTINGS, ...ctx.state.settings };
      // A preset deck plays on the whole world, whatever continents the host had picked. A zoom plays on its own continent, country or city.
      const city = ZOOM_CITIES[st.mapZoom];
      const country = ZOOM_COUNTRIES[st.mapZoom];
      const zoomed = ZOOM_CONTINENTS[st.mapZoom];
      const continents = zoomed ? [zoomed] : st.mapDeck === "none" ? st.mapContinents : MAP_CONTINENTS;
      const playing = playingPlayers(ctx.state).map((p) => p.id);
      // In elimination one player goes out a round, so the game is as long as it takes to leave one.
      const rounds = st.mapElimination ? Math.max(1, playing.length - 1) : st.mapRounds;
      const g: MapState = {
        round: 0,
        seconds: st.mapSeconds,
        pauseMs: st.mapPauseSeconds * 1000,
        speedBonus: st.mapSpeedBonus,
        closest: st.mapScoring === "closest",
        clue: st.mapHints ? 1 : 0,
        alive: st.mapElimination ? playing : null,
        winner: null,
        out: [],
        teamMode: st.mapTeams,
        teams: st.mapTeams === "off" ? null : dealTeams(playing, st.mapTeamCount, st.mapTeamSeed),
        teamScores: [],
        voters: [],
        picks: {},
        teamRound: null,
        bets: st.mapBets && st.mapTeams === "off" && !st.mapElimination,
        backs: {},
        betPoints: null,
        scaleKm: city?.scaleKm ?? country?.scaleKm ?? mapScaleKm(continents),
        freeKm: city?.freeKm ?? MAP.freeKm,
        view: city?.view ?? country?.view ?? MAP_VIEWS[mapRegion(continents)],
        deck: dealQuestions(rounds, { kinds: st.mapKinds, continents, difficulty: st.mapDifficulty, deck: st.mapDeck, zoom: st.mapZoom }, ctx.rng),
        players: [],
        openAt: 0,
        guesses: {},
        placed: {},
        scores: {},
      };
      ctx.state.map = g;
      if (g.deck.length === 0) return finish(ctx, g);
      startRound(ctx, g, 0);
    },

    deadline(ctx) {
      const g = ctx.state.map;
      if (g && ctx.state.phase === "mapGuess") {
        // Time's up: a pin that is on the map but was never sent counts, with nothing for speed.
        for (const p of g.players) if (g.placed?.[p] && !(p in g.guesses)) g.guesses[p] = score(g, g.placed[p], ctx.state.deadline ?? ctx.now);
        g.placed = {};
        endRound(ctx, g);
      }
      else if (g && (ctx.state.phase === "mapTeamVote" || ctx.state.phase === "mapBet")) settle(ctx, g);
    },

    tick(ctx) {
      // The next clue is due.
      const g = ctx.state.map;
      if (!g || ctx.state.phase !== "mapGuess" || g.clue === 0 || g.clue >= MAP.clueWorth.length) return;
      g.clue++;
      ctx.state.tickAt = clueAt(g);
      sendRound(ctx);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-round watches it and plays from the next place.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.map;
      if (!g || !g.players.includes(e.player)) return;
      g.players = g.players.filter((p) => p !== e.player);
      if (g.alive) g.alive = g.alive.filter((p) => p !== e.player);
      if (g.teams) g.teams = g.teams.map((t) => t.filter((p) => p !== e.player));
      if (s.phase === "mapBet") {
        delete g.backs[e.player];
        if (g.players.length === 0) return finish(ctx, g);
        if (g.players.every((p) => p in g.backs)) settle(ctx, g);
        else sendBets(ctx);
        return;
      }
      if (s.phase === "mapTeamVote") {
        g.voters = g.voters.filter((p) => p !== e.player);
        delete g.picks[e.player];
        if (g.voters.every((p) => p in g.picks)) settle(ctx, g);
        else sendVote(ctx);
        return;
      }
      if (s.phase !== "mapGuess") return;
      if (g.players.length === 0) return finish(ctx, g);
      if (needed(g).every((p) => p in g.guesses)) endRound(ctx, g);
      else sendRound(ctx);
    },

    backToLobby(ctx) {
      ctx.state.map = null;
      ctx.state.tickAt = null;
    },
  },
};

/** The players a round waits for: everyone in it, or in elimination only those still in. */
const needed = (g: MapState): PlayerId[] => (g.alive ? g.players.filter((p) => g.alive!.includes(p)) : g.players);

/** Whether the game ends after this round: the places have run out, or elimination has left one player (or none). */
const isLast = (g: MapState): boolean => g.round + 1 >= g.deck.length || (g.alive !== null && g.alive.length <= 1);

/** When the clue after the one on show is due (the round's time is shared out evenly between them), or null on the last. */
function clueAt(g: MapState): number | null {
  if (g.clue === 0 || g.clue >= MAP.clueWorth.length) return null;
  return g.openAt + Math.round((g.seconds * 1000 * g.clue) / MAP.clueWorth.length);
}

/** How far a pin is from the round's answer, and what it earns for that. Closest wins and elimination settle their points when the round ends. */
function score(g: MapState, pin: LatLon, now: number): MapGuess {
  const q = g.deck[g.round]!;
  let km: number;
  let to: LatLon;
  const street = q.kind === "street" ? streetShapeOf(q.countries[0]!) : undefined;
  const shapes = street ? [] : q.countries.flatMap((c) => shapeOf(c) ?? []);
  if (street) {
    // A street is open lines, with no inside: the distance is to its nearest stretch.
    ({ km, at: to } = nearestOnCountry(street, pin));
  } else if (shapes.length > 0) {
    // Anywhere inside the country (or any of them) is on it; outside, it is the distance to the nearest border.
    const edge = shapes.some((shape) => insideCountry(shape, pin))
      ? { km: 0, at: pin }
      : shapes.map((shape) => nearestOnCountry(shape, pin)).reduce((best, e) => (e.km < best.km ? e : best));
    km = edge.km;
    to = edge.at;
  } else {
    to = { lat: q.lat, lon: q.lon };
    km = distanceKm(pin, to);
  }
  const ms = Math.max(0, now - g.openAt);
  // On a city's streets a kilometre is a long way: the distance is kept to ten metres.
  const shown = g.freeKm < 1 ? Math.round(km * 100) / 100 : Math.round(km);
  const base = { lat: pin.lat, lon: pin.lon, km: km <= g.freeKm ? 0 : shown, to, ms, clue: g.clue === 0 ? null : g.clue };
  if (g.closest || g.alive) return { ...base, points: 0, speed: 0 };
  const earned = mapPoints(km, g.scaleKm, ms, g.seconds * 1000, g.freeKm);
  const speed = g.speedBonus ? earned.speed : 0;
  const worth = g.clue === 0 ? 1 : MAP.clueWorth[g.clue - 1]!;
  return { ...base, points: (earned.distance + speed) * worth, speed };
}

/** The number of the team a player is on, or -1. */
const teamOf = (g: MapState, player: PlayerId): number => (g.teams ?? []).findIndex((t) => t.includes(player));

/** Pins in order of merit: the closest first, and of two as close as each other, the earlier. */
const byMerit = (a: MapGuess, b: MapGuess): number => a.km - b.km || a.ms - b.ms;

function startRound(ctx: Ctx, g: MapState, round: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  g.players = playingPlayers(s).map((p) => p.id);
  if (g.players.length === 0) return finish(ctx, g);
  if (g.teams) {
    // Someone who joined mid-game goes on the smallest team, and has its score.
    for (const p of g.players) if (teamOf(g, p) < 0) [...g.teams].sort((a, b) => a.length - b.length)[0]!.push(p);
    for (const p of g.players) g.scores[p] = g.teamScores[teamOf(g, p)] ?? 0;
  }
  for (const p of g.players) g.scores[p] ??= 0;
  g.voters = [];
  g.picks = {};
  g.teamRound = null;
  g.backs = {};
  g.betPoints = null;
  g.round = round;
  g.guesses = {};
  g.placed = {};
  g.winner = null;
  g.out = [];
  if (g.clue !== 0) g.clue = 1;
  g.openAt = ctx.now + g.pauseMs;
  s.tickAt = clueAt(g);
  // The clock covers the moment the prompt shows alone, then the time to pin.
  setPhase(ctx, "mapGuess", g.pauseMs / 1000 + g.seconds);
  sendRound(ctx);
}

/** The pins are in. Teams that vote on their pin do that next (when any has more than one to choose from); otherwise the round is scored. */
function endRound(ctx: Ctx, g: MapState): void {
  ctx.state.tickAt = null;
  if (g.teams && g.teamMode === "vote") {
    const choosing = g.teams.filter((t) => t.filter((p) => p in g.guesses).length > 1);
    g.voters = choosing.flat().filter((p) => g.players.includes(p));
    if (g.voters.length > 0) {
      setPhase(ctx, "mapTeamVote", MAP.teamVoteSeconds);
      return sendVote(ctx);
    }
  }
  // With bets on, and more than one pin to choose between, the betting comes next.
  if (g.bets && Object.keys(g.guesses).length > 1) {
    setPhase(ctx, "mapBet", MAP.betSeconds);
    return sendBets(ctx);
  }
  settle(ctx, g);
}

/** The pin that counts for a team, when one pin does: its closest, or the one its members voted for (the earlier pin, when the vote is level). */
function countingPin(g: MapState, team: PlayerId[]): PlayerId | null {
  const pinned = team.filter((p) => p in g.guesses);
  if (pinned.length === 0 || g.teamMode === "average") return null;
  if (g.teamMode === "nearest") return [...pinned].sort((a, b) => byMerit(g.guesses[a]!, g.guesses[b]!))[0]!;
  const votes = (p: PlayerId): number => Object.entries(g.picks).filter(([voter, pick]) => pick === p && team.includes(voter)).length;
  return [...pinned].sort((a, b) => votes(b) - votes(a) || g.guesses[a]!.ms - g.guesses[b]!.ms)[0]!;
}

/** Scores the round and shows the answer. */
function settle(ctx: Ctx, g: MapState): void {
  const pins = Object.entries(g.guesses);
  if (g.teams) {
    const counting = g.teams.map((t) => countingPin(g, t));
    if (g.closest) {
      // The team whose counting pin is closest takes the round.
      g.winner = counting.filter((p): p is PlayerId => p !== null).sort((a, b) => byMerit(g.guesses[a]!, g.guesses[b]!))[0] ?? null;
      if (g.winner !== null) g.guesses[g.winner]!.points = MAP.roundPoint;
    }
    g.teamRound = g.teams.map((t, team) => {
      const pin = counting[team]!;
      const total = t.reduce((sum, p) => sum + (g.guesses[p]?.points ?? 0), 0);
      const points = g.teamMode === "average" ? (t.length === 0 ? 0 : Math.round(total / t.length)) : pin === null ? 0 : g.guesses[pin]!.points;
      return { team, points, pin };
    });
    for (const r of g.teamRound) g.teamScores[r.team] = (g.teamScores[r.team] ?? 0) + r.points;
    // Everyone on a team has the team's score.
    for (const [team, t] of g.teams.entries()) for (const p of t) g.scores[p] = g.teamScores[team]!;
    setPhase(ctx, "mapReveal", null);
    return ctx.broadcast(revealMessage(g));
  }
  if (g.alive) {
    const inPlay = needed(g);
    const pinned = inPlay.filter((p) => p in g.guesses);
    // Anyone still in who didn't pin is out. If they all pinned, the furthest is; if none did, nobody is.
    if (pinned.length === 0 || inPlay.length <= 1) g.out = [];
    else if (pinned.length < inPlay.length) g.out = inPlay.filter((p) => !(p in g.guesses));
    else g.out = [pinned.sort((a, b) => byMerit(g.guesses[b]!, g.guesses[a]!))[0]!];
    g.alive = g.alive.filter((p) => !g.out.includes(p));
    for (const p of g.alive) if (inPlay.includes(p) && p in g.guesses) g.guesses[p]!.points = MAP.roundPoint;
  } else if (g.closest) {
    g.winner = pins.sort(([, a], [, b]) => byMerit(a, b))[0]?.[0] ?? null;
    if (g.winner !== null) g.guesses[g.winner]!.points = MAP.roundPoint;
  }
  for (const [p, guess] of pins) g.scores[p] = (g.scores[p] ?? 0) + guess.points;
  if (g.bets) {
    // Backing a pin as close as the closest wins the bet (two pins equally close both count).
    const best = Math.min(...pins.map(([, x]) => x.km));
    g.betPoints = {};
    for (const [p, on] of Object.entries(g.backs)) {
      g.betPoints[p] = g.guesses[on]?.km === best ? (g.closest ? MAP.roundPoint : MAP.betPoints) : 0;
      g.scores[p] = (g.scores[p] ?? 0) + g.betPoints[p];
    }
  }
  setPhase(ctx, "mapReveal", null);
  ctx.broadcast(revealMessage(g));
}

function finish(ctx: Ctx, g: MapState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

/** Each team's points, best first (null without teams). */
const teamScoreLines = (g: MapState): { team: number; points: number }[] | null =>
  g.teams ? g.teams.map((_, team) => ({ team, points: g.teamScores[team] ?? 0 })).sort((a, b) => b.points - a.points) : null;

const scoreLines = (g: MapState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

/** What to show for the round: the question as it is, or with hints over time the clue on show (the answer always shows the question itself). */
const promptOf = (g: MapState, answer = false) => {
  const q = g.deck[g.round]!;
  const ask = q.ask ?? null;
  if (g.clue === 0 || answer) return { kind: q.kind, title: q.shown ?? q.title, detail: q.detail, image: q.image, ask, clue: null };
  const clues = cluesOf(q);
  return { kind: q.kind, ...clues[Math.min(g.clue, clues.length) - 1]!, ask, clue: { stage: g.clue, of: clues.length, worth: MAP.clueWorth[g.clue - 1]! } };
};

function roundMessage(ctx: Ctx, g: MapState, player: PlayerId | null): ServerMessageBody {
  const mine = player === null ? undefined : g.guesses[player];
  return {
    type: "mapRound",
    round: g.round,
    totalRounds: g.deck.length,
    prompt: promptOf(g),
    view: g.view,
    openAt: g.openAt,
    deadline: ctx.state.deadline ?? g.openAt + g.seconds * 1000,
    players: g.players,
    done: g.players.filter((p) => p in g.guesses),
    mine: mine ? { lat: mine.lat, lon: mine.lon } : null,
    placed: (player === null ? null : g.placed?.[player]) ?? null,
    clueAt: clueAt(g),
    alive: g.alive,
    teams: g.teams,
  };
}

function revealMessage(g: MapState): ServerMessageBody {
  const q = g.deck[g.round]!;
  return {
    type: "mapReveal",
    round: g.round,
    totalRounds: g.deck.length,
    prompt: promptOf(g, true),
    view: g.view,
    answer: { name: q.answer, lat: q.lat, lon: q.lon, countries: [...q.countries] },
    guesses: Object.entries(g.guesses)
      .sort(([, a], [, b]) => b.points - a.points || byMerit(a, b))
      .map(([player, x]) => ({ player, lat: x.lat, lon: x.lon, km: x.km, to: x.to, points: x.points, speed: x.speed, clue: x.clue })),
    scores: scoreLines(g),
    last: isLast(g),
    scoring: g.alive ? "elimination" : g.closest ? "closest" : "distance",
    winner: g.winner,
    out: g.out,
    alive: g.alive,
    teams: g.teams,
    teamRound: g.teamRound,
    teamScores: teamScoreLines(g),
    bets: g.betPoints ? Object.entries(g.backs).map(([player, on]) => ({ player, on, points: g.betPoints![player] ?? 0 })) : null,
  };
}

const resultsMessage = (g: MapState): ServerMessageBody => ({ type: "mapResults", scores: scoreLines(g), teams: g.teams, teamScores: teamScoreLines(g) });

/** The vote on a team's pin, for one connection: a player sees only their own team's pins, a big screen none. */
function voteMessage(ctx: Ctx, g: MapState, player: PlayerId | null): ServerMessageBody {
  const team = player === null ? -1 : teamOf(g, player);
  const mates = team < 0 ? [] : g.teams![team]!;
  return {
    type: "mapTeamVote",
    round: g.round,
    totalRounds: g.deck.length,
    prompt: promptOf(g, true),
    view: g.view,
    deadline: ctx.state.deadline ?? ctx.now,
    teams: g.teams ?? [],
    pins: mates.flatMap((p) => (p in g.guesses ? [{ player: p, lat: g.guesses[p]!.lat, lon: g.guesses[p]!.lon }] : [])),
    voters: g.voters,
    voted: g.voters.filter((p) => p in g.picks),
    mine: player === null ? null : (g.picks[player] ?? null),
  };
}

/** The bets, for one connection: every pin with no answer yet, who has bet, and this player's own bet. */
function betsMessage(ctx: Ctx, g: MapState, player: PlayerId | null): ServerMessageBody {
  return {
    type: "mapBets",
    round: g.round,
    totalRounds: g.deck.length,
    prompt: promptOf(g, true),
    view: g.view,
    deadline: ctx.state.deadline ?? ctx.now,
    pins: Object.entries(g.guesses).map(([p, x]) => ({ player: p, lat: x.lat, lon: x.lon })),
    players: g.players,
    done: g.players.filter((p) => p in g.backs),
    mine: player === null ? null : (g.backs[player] ?? null),
  };
}

function sendBets(ctx: Ctx): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, betsMessage(ctx, ctx.state.map!, player));
}

function sendVote(ctx: Ctx): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, voteMessage(ctx, ctx.state.map!, player));
}

function sendRound(ctx: Ctx): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, roundMessage(ctx, ctx.state.map!, player));
}

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const s = ctx.state;
  const g = s.map;
  if (!g) return;
  if (s.phase === "results") ctx.send(conn, resultsMessage(g));
  else if (s.phase === "mapGuess") ctx.send(conn, roundMessage(ctx, g, player));
  else if (s.phase === "mapTeamVote") ctx.send(conn, voteMessage(ctx, g, player));
  else if (s.phase === "mapBet") ctx.send(conn, betsMessage(ctx, g, player));
  else if (s.phase === "mapReveal") ctx.send(conn, revealMessage(g));
}
