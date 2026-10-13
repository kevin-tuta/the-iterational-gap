import { DEFAULT_SETTINGS, MAP, MAP_CONTINENTS, MAP_VIEWS, distanceKm, insideCountry, mapPoints, mapRegion, mapScaleKm, nearestOnCountry, type LatLon, type PlayerId, type ScoreLine, type ServerMessageBody } from "@dtg/protocol";
import { shapeOf } from "../../lib/geo/countries.js";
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
      if (g.players.every((p) => p in g.guesses)) endRound(ctx, g);
      else sendRound(ctx);
    },

    mapNext(ctx, from) {
      const s = ctx.state;
      const g = s.map;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can move on");
      if (!g || s.phase !== "mapReveal") return ctx.error(from.conn, "wrongPhase", "The round is not over yet");
      if (g.round + 1 < g.deck.length) startRound(ctx, g, g.round + 1);
      else finish(ctx, g);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "map") return;
      const st = { ...DEFAULT_SETTINGS, ...ctx.state.settings };
      // A preset deck plays on the whole world, whatever continents the host had picked.
      const continents = st.mapDeck === "none" ? st.mapContinents : MAP_CONTINENTS;
      const g: MapState = {
        round: 0,
        seconds: st.mapSeconds,
        pauseMs: st.mapPauseSeconds * 1000,
        speedBonus: st.mapSpeedBonus,
        scaleKm: mapScaleKm(continents),
        view: MAP_VIEWS[mapRegion(continents)],
        deck: dealQuestions(st.mapRounds, { kinds: st.mapKinds, continents, difficulty: st.mapDifficulty, deck: st.mapDeck }, ctx.rng),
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
      if (s.phase !== "mapGuess") return;
      if (g.players.length === 0) return finish(ctx, g);
      if (g.players.every((p) => p in g.guesses)) endRound(ctx, g);
      else sendRound(ctx);
    },

    backToLobby(ctx) {
      ctx.state.map = null;
    },
  },
};

/** How far a pin is from the round's answer, and what it earns. */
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
  const earned = mapPoints(km, g.scaleKm, Math.max(0, now - g.openAt), g.seconds * 1000);
  const distance = earned.distance;
  const speed = g.speedBonus ? earned.speed : 0;
  return { lat: pin.lat, lon: pin.lon, km: km <= MAP.freeKm ? 0 : Math.round(km), to, points: distance + speed, speed };
}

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
  g.openAt = ctx.now + g.pauseMs;
  // The clock covers the moment the prompt shows alone, then the time to pin.
  setPhase(ctx, "mapGuess", g.pauseMs / 1000 + g.seconds);
  sendRound(ctx);
}

function endRound(ctx: Ctx, g: MapState): void {
  for (const [p, guess] of Object.entries(g.guesses)) g.scores[p] = (g.scores[p] ?? 0) + guess.points;
  setPhase(ctx, "mapReveal", null);
  ctx.broadcast(revealMessage(g));
}

function finish(ctx: Ctx, g: MapState): void {
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(g));
}

const scoreLines = (g: MapState): ScoreLine[] => Object.entries(g.scores).map(([player, points]) => ({ player, points })).sort((a, b) => b.points - a.points);

const promptOf = (g: MapState) => {
  const q = g.deck[g.round]!;
  return { kind: q.kind, title: q.shown ?? q.title, detail: q.detail, image: q.image };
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
  };
}

function revealMessage(g: MapState): ServerMessageBody {
  const q = g.deck[g.round]!;
  return {
    type: "mapReveal",
    round: g.round,
    totalRounds: g.deck.length,
    prompt: promptOf(g),
    view: g.view,
    answer: { name: q.answer, lat: q.lat, lon: q.lon, countries: [...q.countries] },
    guesses: Object.entries(g.guesses)
      .map(([player, x]) => ({ player, lat: x.lat, lon: x.lon, km: x.km, to: x.to, points: x.points, speed: x.speed }))
      .sort((a, b) => b.points - a.points),
    scores: scoreLines(g),
    last: g.round + 1 >= g.deck.length,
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
