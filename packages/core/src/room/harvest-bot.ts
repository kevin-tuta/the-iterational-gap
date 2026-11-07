import { HARVEST_COSTS, HARVEST_RESOURCES, TERRAIN_RESOURCE, harvestGeometry, harvestPips, type ClientMessageBody, type HarvestBuy, type HarvestCards, type HarvestResource, type PlayerId } from "@dtg/protocol";
import {
  activePlayer,
  bankRate,
  buildSpots,
  canBankTrade,
  canBuyDev,
  countOf,
  hasCards,
  playable,
  publicPoints,
  robberSpots,
  roadSpots,
  vertexFree,
  victimsAt,
} from "../lib/harvest/rules.js";
import type { Rng } from "../shared/rng.js";
import type { HarvestState, PlayerState, RoomState } from "../shared/types.js";

/**
 * Testing bots in Hex Harvest. They aren't meant to play well, only to keep a game going: they settle on
 * good numbers, build whatever they can pay for (a city first), trade with the bank to get there, accept
 * fair offers and turn down lopsided ones, now and then post a 1-for-1 offer, put back their commonest
 * cards after a 7, and send the robber to the leader. Every move they make is one the rules allow, and a
 * bot with nothing better to do ends its turn, so a game never waits on one.
 */
export function harvestBotTask(state: RoomState, bot: PlayerState): { key: string; min: number; max: number } | null {
  const g = state.harvest;
  if (!g || state.phase !== "harvest" || !g.order.includes(bot.id)) return null;
  const me = bot.id;
  if (g.stage === "over") return null;
  if (g.stage === "discard") return (g.discards[me] ?? 0) > 0 ? { key: `d${g.ver}`, min: 1200, max: 3000 } : null;
  if (g.stage === "special") return g.special[0] === me ? { key: `sp${g.ver}`, min: 800, max: 1600 } : null;
  if (activePlayer(g) === me) {
    // With an offer out, give people time to answer it.
    if (g.stage === "main" && g.offer) return { key: `m${g.ver}`, min: 4500, max: 6500 };
    return { key: `m${g.ver}`, min: 900, max: 1800 };
  }
  if (g.stage === "main" && g.offer && !g.offer.answers.some((a) => a.player === me)) return { key: `o${g.offer.id}`, min: 1500, max: 3500 };
  return null;
}

const geo = (g: HarvestState) => harvestGeometry(g.size);

/** How good a corner is to settle on: the dots on its hexes, a little more for resources the bot lacks. */
function cornerValue(g: HarvestState, v: number, me: PlayerId): number {
  const have = new Set<HarvestResource>();
  for (let w = 0; w < g.vertices.length; w++) {
    if (g.vertices[w]?.owner !== me) continue;
    for (const h of geo(g).vertices[w]!.hexes) {
      const r = TERRAIN_RESOURCE[g.hexes[h]!.terrain];
      if (r) have.add(r);
    }
  }
  let n = 0;
  for (const h of geo(g).vertices[v]!.hexes) {
    const hex = g.hexes[h]!;
    const r = TERRAIN_RESOURCE[hex.terrain];
    if (!r || hex.number === null || h === g.robber) continue;
    n += harvestPips(hex.number) + (have.has(r) ? 0 : 1.5);
  }
  return n;
}

const best = <T>(items: readonly T[], score: (t: T) => number, rng: Rng): T | undefined => {
  let top: T | undefined;
  let topScore = -Infinity;
  for (const t of items) {
    const s = score(t) + rng.next() * 0.01;
    if (s > topScore) {
      top = t;
      topScore = s;
    }
  }
  return top;
};

/** What the bot is saving for: a city, then a settlement it has room for, then a card, then a road. */
function goal(g: HarvestState, me: PlayerId): HarvestBuy {
  const hand = g.hands[me]!;
  if (g.vertices.some((v) => v?.owner === me && !v.city) && hand.ore + hand.grain >= 3) return "city";
  const room = g.vertices.some((_, v) => vertexFree(g, v) && geo(g).vertices[v]!.edges.some((e) => g.edges[e] === me));
  if (room) return "settlement";
  if (g.deck.length > 0 && hand.ore > 0) return "dev";
  return "road";
}

/** Cards the bot has beyond what its goal needs. */
function spare(g: HarvestState, me: PlayerId, aim: HarvestBuy): Record<HarvestResource, number> {
  const hand = g.hands[me]!;
  const cost = HARVEST_COSTS[aim];
  return Object.fromEntries(HARVEST_RESOURCES.map((r) => [r, Math.max(0, hand[r] - (cost[r] ?? 0))])) as Record<HarvestResource, number>;
}

function missing(g: HarvestState, me: PlayerId, aim: HarvestBuy): HarvestResource[] {
  const hand = g.hands[me]!;
  const cost = HARVEST_COSTS[aim];
  return HARVEST_RESOURCES.filter((r) => hand[r] < (cost[r] ?? 0));
}

/** A road that leads somewhere: towards a corner it could settle. */
function roadValue(g: HarvestState, e: number, me: PlayerId): number {
  const edge = geo(g).edges[e]!;
  let n = 0;
  for (const v of [edge.a, edge.b]) {
    if (vertexFree(g, v)) n += 1 + cornerValue(g, v, me) / 10;
    for (const w of geo(g).vertices[v]!.near) if (vertexFree(g, w)) n += 0.3;
  }
  return n;
}

/** Where to send the robber: the hex that hurts the leader most and the bot least. */
function robberValue(g: HarvestState, h: number, me: PlayerId): number {
  const hex = g.hexes[h]!;
  if (hex.number === null) return -5;
  let n = 0;
  for (const v of geo(g).hexes[h]!.corners) {
    const b = g.vertices[v];
    if (!b) continue;
    const w = harvestPips(hex.number) * (b.city ? 2 : 1);
    n += b.owner === me ? -3 * w : w * (1 + publicPoints(g, b.owner) / 5);
  }
  return n;
}

function robberMove(g: HarvestState, me: PlayerId, rng: Rng): ClientMessageBody {
  const hex = best(robberSpots(g), (h) => robberValue(g, h, me), rng)!;
  const victims = victimsAt(g, me, hex);
  const victim = best(victims, (p) => countOf(g.hands[p]!) + publicPoints(g, p), rng) ?? null;
  return { type: "harvestRobber", hex, victim };
}

/** Whether a trade suits the bot: it gets at least as many cards as it gives, and nothing it needs goes. */
function suits(g: HarvestState, me: PlayerId, gives: HarvestCards, gets: HarvestCards): boolean {
  if (!hasCards(g.hands[me]!, gives) || countOf(gets) < countOf(gives)) return false;
  const free = spare(g, me, goal(g, me));
  return HARVEST_RESOURCES.every((r) => (gives[r] ?? 0) <= Math.max(free[r], 1));
}

export function harvestBotMove(state: RoomState, bot: PlayerState, rng: Rng): ClientMessageBody | null {
  const g = state.harvest;
  if (!g) return null;
  const me = bot.id;
  const hand = g.hands[me]!;

  if (g.stage === "setupSettlement") {
    const v = best(buildSpots(g, me).settlements, (x) => cornerValue(g, x, me), rng);
    return v === undefined ? null : { type: "harvestBuild", piece: "settlement", at: v };
  }
  if (g.stage === "setupRoad") {
    const e = best(roadSpots(g, me), (x) => roadValue(g, x, me), rng);
    return e === undefined ? null : { type: "harvestBuild", piece: "road", at: e };
  }
  if (g.stage === "discard") {
    // Put back the commonest cards, one at a time.
    const left = { ...hand };
    const out: HarvestCards = {};
    for (let i = 0; i < (g.discards[me] ?? 0); i++) {
      const r = HARVEST_RESOURCES.reduce((a, b) => (left[b] > left[a] ? b : a));
      left[r]--;
      out[r] = (out[r] ?? 0) + 1;
    }
    return { type: "harvestDiscard", cards: out };
  }

  // Answering someone else's offer.
  if (activePlayer(g) !== me && g.stage === "main") {
    const o = g.offer;
    if (!o) return null;
    // The offer is from the active player's side: the bot would give what they want and get what they give.
    return { type: "harvestAnswer", offer: o.id, answer: suits(g, me, o.want, o.give) ? "accept" : "decline" };
  }

  if (g.stage === "robber") return robberMove(g, me, rng);
  if (g.stage === "roll") {
    // A knight first when the robber sits on one of its own hexes.
    const blocked = geo(g).hexes[g.robber]!.corners.some((v) => g.vertices[v]?.owner === me);
    if (blocked && playable(g, me).includes("knight")) return { type: "harvestPlay", card: "knight", resources: [] };
    return { type: "harvestRoll" };
  }

  const spots = buildSpots(g, me);
  const buildOrBuy = (): ClientMessageBody | null => {
    if (spots.cities.length > 0) return { type: "harvestBuild", piece: "city", at: best(spots.cities, (v) => cornerValue(g, v, me), rng)! };
    if (spots.settlements.length > 0) return { type: "harvestBuild", piece: "settlement", at: best(spots.settlements, (v) => cornerValue(g, v, me), rng)! };
    if (canBuyDev(g, me) && goal(g, me) !== "settlement") return { type: "harvestBuyDev" };
    // Roads only while there's nowhere to settle yet (or they are free).
    const room = goal(g, me) === "settlement";
    if (spots.roads.length > 0 && (!room || g.freeRoads > 0)) return { type: "harvestBuild", piece: "road", at: best(spots.roads, (e) => roadValue(g, e, me), rng)! };
    if (canBuyDev(g, me)) return { type: "harvestBuyDev" };
    return null;
  };

  if (g.stage === "special") return buildOrBuy() ?? { type: "harvestEnd" };

  // Its own turn, after the roll.
  const o = g.offer;
  if (o) {
    const taker = o.answers.find((a) => a.answer === "accept" && hasCards(g.hands[a.player]!, o.want));
    if (taker && hasCards(hand, o.give)) return { type: "harvestTrade", offer: o.id, with: taker.player };
    const counter = o.answers.find((a) => a.answer === "counter" && a.give && a.want && suits(g, me, a.give, a.want) && hasCards(g.hands[a.player]!, a.want));
    if (counter) return { type: "harvestTrade", offer: o.id, with: counter.player };
    return { type: "harvestCancelOffer" };
  }

  const cards = playable(g, me);
  if (cards.includes("roads") && spots.roads.length > 0 && rng.next() < 0.7) return { type: "harvestPlay", card: "roads", resources: [] };
  if (cards.includes("knight") && rng.next() < 0.5) return { type: "harvestPlay", card: "knight", resources: [] };
  const aim = goal(g, me);
  const need = missing(g, me, aim);
  if (cards.includes("plenty") && need.length > 0) {
    const two: HarvestResource[] = [need[0]!, need[1] ?? need[0]!];
    if (two.every((r, i) => g.bank[r] >= (i === 1 && r === two[0] ? 2 : 1))) return { type: "harvestPlay", card: "plenty", resources: two };
  }
  if (cards.includes("monopoly") && need.length > 0 && rng.next() < 0.5) return { type: "harvestPlay", card: "monopoly", resources: [need[0]!] };

  const built = buildOrBuy();
  if (built) return built;

  // One card short: trade the spare ones in with the bank.
  const free = spare(g, me, aim);
  for (const r of need) {
    const give = best(
      HARVEST_RESOURCES.filter((x) => x !== r && free[x] >= bankRate(g, me, x) && canBankTrade(g, me, x, r)),
      (x) => free[x] - bankRate(g, me, x),
      rng,
    );
    if (give) return { type: "harvestBank", give, want: r };
  }

  // Now and then, a 1-for-1 offer to the table.
  if (g.offers === 0 && need.length > 0 && rng.next() < 0.4) {
    const give = best(
      HARVEST_RESOURCES.filter((x) => free[x] > 0 && !need.includes(x)),
      (x) => free[x],
      rng,
    );
    if (give) return { type: "harvestOffer", give: { [give]: 1 }, want: { [need[0]!]: 1 } };
  }
  return { type: "harvestEnd" };
}
