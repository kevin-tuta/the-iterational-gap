import { DEFAULT_SETTINGS, MAP, MAP_CONTINENTS, MAP_VIEWS, distanceKm, insideCountry, mapPoints, mapRegion, mapScaleKm, nearestOnCountry, type LatLon, type PlayerId, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { shapeOf } from "../../lib/geo/countries.js";
import { cluesOf } from "../../lib/geo/clues.js";
import { dealQuestions } from "../../lib/geo/questions.js";
import type { Ctx, Feature } from "../../shared/context.js";
import type { MapGuess, MapState } from "../../shared/types.js";
import { canHost, playingPlayers, roomUpdate, setPhase } from "../../shared/view.js";

/**
 * Pinpoint. Each round the room names something to find (a country, a city, a building, where an event
 * happened, the country a famous person was born in) and everyone drops one pin on a map with no names
 * on it. The prompt shows alone for a moment before the map opens. A pin scores for how close it is and,
 * a little, for how soon it was dropped (the host can switch that off); a country counts as hit anywhere inside it. The round ends when
 * everyone has pinned or time runs out, and the answer is shown with every pin.
 *
 * Three modes change the scoring. Closest wins: only the closest pin scores, one point (a tie goes to the
 * earlier pin). Elimination: the furthest pin each round is out (so is anyone who doesn't pin), staying in
 * scores a point, and the game lasts until one player is left; those who are out still pin, for nothing.
 * Hints over time: the prompt starts vague and adds two clues as the clock runs, and a pin's points are
 * multiplied by what the clue it was dropped on is worth.
 */
export const map: Feature = {
  name: "map",
  messages: {
    mapGuess(ctx, from, msg) {
      const s = ctx.state;
      const g = s.map;
      if (!g || s.phase !== "mapGuess" || msg.round !== g.round) return ctx.error(from.conn, "wrongPhase", "That round is over");
      const id = from.player?.id;
      if (!id || !g.players.includes(id)) return ctx.error(from.conn, "notAllowed", "You're watching this round");
      if (id in g.guesses) return ctx.error(from.conn, "notAllowed", "Your pin is already in");
      g.guesses[id] = score(g, { lat: msg.lat, lon: msg.lon }, ctx.now);
      if (needed(g).every((p) => p in g.guesses)) endRound(ctx, g);
      else sendRound(ctx);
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
      // A preset deck plays on the whole world, whatever continents the host had picked.
      const continents = st.mapDeck === "none" ? st.mapContinents : MAP_CONTINENTS;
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
        scaleKm: mapScaleKm(continents),
        view: MAP_VIEWS[mapRegion(continents)],
        deck: dealQuestions(rounds, { kinds: st.mapKinds, continents, difficulty: st.mapDifficulty, deck: st.mapDeck }, ctx.rng),
        players: [],
        openAt: 0,
        guesses: {},
        scores: {},
      };
      ctx.state.map = g;
      if (g.deck.length === 0) return finish(ctx, g);
      startRound(ctx, g, 0);
    },

    deadline(ctx) {
      const g = ctx.state.map;
      if (g && ctx.state.phase === "mapGuess") endRound(ctx, g);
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
  const shapes = q.countries.flatMap((c) => shapeOf(c) ?? []);
  let km: number;
  let to: LatLon;
  if (shapes.length > 0) {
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
  const base = { lat: pin.lat, lon: pin.lon, km: km <= MAP.freeKm ? 0 : Math.round(km), to, ms, clue: g.clue === 0 ? null : g.clue };
  if (g.closest || g.alive) return { ...base, points: 0, speed: 0 };
  const earned = mapPoints(km, g.scaleKm, ms, g.seconds * 1000);
  const speed = g.speedBonus ? earned.speed : 0;
  const worth = g.clue === 0 ? 1 : MAP.clueWorth[g.clue - 1]!;
  return { ...base, points: (earned.distance + speed) * worth, speed };
}

/** Pins in order of merit: the closest first, and of two as close as each other, the earlier. */
const byMerit = (a: MapGuess, b: MapGuess): number => a.km - b.km || a.ms - b.ms;

function startRound(ctx: Ctx, g: MapState, round: number): void {
  const s = ctx.state;
  const late = s.players.filter((p) => p.status === "waiting");
  for (const p of late) p.status = "playing";
  if (late.length > 0) ctx.broadcast(roomUpdate(s));
  g.players = playingPlayers(s).map((p) => p.id);
  if (g.players.length === 0) return finish(ctx, g);
  for (const p of g.players) g.scores[p] ??= 0;
  g.round = round;
  g.guesses = {};
  g.winner = null;
  g.out = [];
  if (g.clue !== 0) g.clue = 1;
  g.openAt = ctx.now + g.pauseMs;
  s.tickAt = clueAt(g);
  // The clock covers the moment the prompt shows alone, then the time to pin.
  setPhase(ctx, "mapGuess", g.pauseMs / 1000 + g.seconds);
  sendRound(ctx);
}

function endRound(ctx: Ctx, g: MapState): void {
  ctx.state.tickAt = null;
  const pins = Object.entries(g.guesses);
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
  setPhase(ctx, "mapReveal", null);
  ctx.broadcast(revealMessage(g));
}

function finish(ctx: Ctx, g: MapState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: MapState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

/** What to show for the round: the question as it is, or with hints over time the clue on show (the answer always shows the question itself). */
const promptOf = (g: MapState, answer = false) => {
  const q = g.deck[g.round]!;
  if (g.clue === 0 || answer) return { kind: q.kind, title: q.shown ?? q.title, detail: q.detail, image: q.image, clue: null };
  const clues = cluesOf(q);
  return { kind: q.kind, ...clues[Math.min(g.clue, clues.length) - 1]!, clue: { stage: g.clue, of: clues.length, worth: MAP.clueWorth[g.clue - 1]! } };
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
    clueAt: clueAt(g),
    alive: g.alive,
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
  };
}

const resultsMessage = (g: MapState): ServerMessageBody => ({ type: "mapResults", scores: scoreLines(g) });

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
  else if (s.phase === "mapReveal") ctx.send(conn, revealMessage(g));
}
