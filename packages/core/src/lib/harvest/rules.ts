import {
  HARVEST,
  HARVEST_COSTS,
  HARVEST_DECK,
  HARVEST_DEV_CARDS,
  HARVEST_RESOURCES,
  TERRAIN_RESOURCE,
  harvestGeometry,
  type HarvestBuy,
  type HarvestCards,
  type HarvestDev,
  type HarvestEvent,
  type HarvestLayout,
  type HarvestResource,
  type HarvestSize,
  type PlayerId,
} from "@dtg/protocol";
import { shuffle, type Rng } from "../../shared/rng.js";
import type { HarvestHand, HarvestState } from "../../shared/types.js";
import { makeBoard } from "./board.js";

/**
 * Hex Harvest's rules, as pure functions on its state: setting up, rolling and production, the robber,
 * trading, building, development cards, the longest road and the largest army, and the win. They never
 * send anything; the feature checks a move is allowed (`can…`), makes it, and tells everyone.
 */

const geo = (g: HarvestState) => harvestGeometry(g.size);

export const emptyHand = (): HarvestHand => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
export const handOf = (cards: HarvestCards): HarvestHand => ({ wood: cards.wood ?? 0, brick: cards.brick ?? 0, wool: cards.wool ?? 0, grain: cards.grain ?? 0, ore: cards.ore ?? 0 });
export const countOf = (cards: HarvestCards): number => HARVEST_RESOURCES.reduce((a, r) => a + (cards[r] ?? 0), 0);
export const hasCards = (hand: HarvestHand, cards: HarvestCards): boolean => HARVEST_RESOURCES.every((r) => hand[r] >= (cards[r] ?? 0));
/** Only the resources there are some of, for the wire. */
export const compact = (cards: HarvestCards): HarvestCards => Object.fromEntries(HARVEST_RESOURCES.filter((r) => (cards[r] ?? 0) > 0).map((r) => [r, cards[r]!]));

function move(from: HarvestHand, to: HarvestHand, cards: HarvestCards): void {
  for (const r of HARVEST_RESOURCES) {
    const n = cards[r] ?? 0;
    from[r] -= n;
    to[r] += n;
  }
}

/* ------------------------------------------------------------------ a new game */

export function newHarvest(players: readonly PlayerId[], layout: HarvestLayout, size: HarvestSize, rng: Rng): HarvestState {
  const board = makeBoard(size, layout, rng);
  const order = shuffle(players, rng);
  const g = geo({ size } as HarvestState);
  const deck = shuffle(
    HARVEST_DEV_CARDS.flatMap((c) => Array.from({ length: HARVEST_DECK[size][c] }, () => c)),
    rng,
  );
  const bank = emptyHand();
  for (const r of HARVEST_RESOURCES) bank[r] = HARVEST.bank[size];
  return {
    size,
    hexes: board.hexes,
    harbours: board.harbours,
    robber: board.robber,
    vertices: g.vertices.map(() => null),
    edges: g.edges.map(() => null),
    order,
    colours: Object.fromEntries(order.map((p, i) => [p, i])),
    hands: Object.fromEntries(order.map((p) => [p, emptyHand()])),
    dev: Object.fromEntries(order.map((p) => [p, []])),
    knights: Object.fromEntries(order.map((p) => [p, 0])),
    bank,
    deck,
    turn: 0,
    turnNo: 0,
    stage: "setupSettlement",
    setup: [...order, ...[...order].reverse()],
    setupAt: 0,
    lastSettlement: null,
    dice: null,
    discards: {},
    afterRobber: "main",
    devPlayed: false,
    freeRoads: 0,
    offer: null,
    offerSeq: 0,
    offers: 0,
    special: [],
    longestRoad: null,
    largestArmy: null,
    ver: 0,
    seq: 0,
    last: null,
    log: [],
    winner: null,
  };
}

/** Notes what just happened, for the banners and the log (the last few are kept). */
export function note(g: HarvestState, e: Partial<Omit<HarvestEvent, "id">> & { kind: HarvestEvent["kind"] }): HarvestEvent {
  const ev: HarvestEvent = { id: ++g.seq, by: null, other: null, dice: null, piece: null, card: null, resource: null, count: null, give: null, want: null, ...e };
  g.last = ev;
  g.log = [...g.log, ev].slice(-12);
  return ev;
}

/* ------------------------------------------------------------------ who is doing what */

export const activePlayer = (g: HarvestState): PlayerId => (g.stage === "setupSettlement" || g.stage === "setupRoad" ? g.setup[g.setupAt]! : g.order[g.turn]!);
/** Whoever may build now: the player whose turn it is, or in the build phase between turns, the one building. */
export const builder = (g: HarvestState): PlayerId | null => (g.stage === "main" ? activePlayer(g) : g.stage === "special" ? (g.special[0] ?? null) : null);

/* ------------------------------------------------------------------ points */

export const settlementsOf = (g: HarvestState, p: PlayerId): number => g.vertices.filter((v) => v?.owner === p && !v.city).length;
export const citiesOf = (g: HarvestState, p: PlayerId): number => g.vertices.filter((v) => v?.owner === p && v.city).length;
export const roadsOf = (g: HarvestState, p: PlayerId): number => g.edges.filter((e) => e === p).length;
export const hiddenPoints = (g: HarvestState, p: PlayerId): number => (g.dev[p] ?? []).filter((d) => d.card === "point").length;

/** The points everyone can see: buildings and the two bonus cards. */
export function publicPoints(g: HarvestState, p: PlayerId): number {
  let n = settlementsOf(g, p) + 2 * citiesOf(g, p);
  if (g.longestRoad === p) n += HARVEST.bonusPoints;
  if (g.largestArmy === p) n += HARVEST.bonusPoints;
  return n;
}
export const totalPoints = (g: HarvestState, p: PlayerId): number => publicPoints(g, p) + hiddenPoints(g, p);

/** Ten points on your own turn wins. */
export function checkWin(g: HarvestState): boolean {
  if (g.stage === "over" || g.turnNo === 0) return false;
  const p = g.order[g.turn];
  if (!p || totalPoints(g, p) < HARVEST.winPoints) return false;
  g.winner = p;
  g.stage = "over";
  note(g, { kind: "win", by: p, count: totalPoints(g, p) });
  return true;
}

/* ------------------------------------------------------------------ the board */

/** Corners next to this one (the distance rule keeps settlements two edges apart). */
export const vertexFree = (g: HarvestState, v: number): boolean => g.vertices[v] === null && geo(g).vertices[v]!.near.every((w) => g.vertices[w] === null);

/** Whether a player's road reaches this corner (and isn't cut there by someone else's building). */
function roadReaches(g: HarvestState, p: PlayerId, v: number): boolean {
  return geo(g).vertices[v]!.edges.some((e) => g.edges[e] === p);
}

export function settlementSpots(g: HarvestState, p: PlayerId, setup: boolean): number[] {
  const out: number[] = [];
  for (let v = 0; v < g.vertices.length; v++) if (vertexFree(g, v) && (setup || roadReaches(g, p, v))) out.push(v);
  return out;
}

export function roadSpots(g: HarvestState, p: PlayerId): number[] {
  const G = geo(g);
  if (g.stage === "setupRoad") return g.lastSettlement === null ? [] : G.vertices[g.lastSettlement]!.edges.filter((e) => g.edges[e] === null);
  const out: number[] = [];
  G.edges.forEach((e, i) => {
    if (g.edges[i] !== null) return;
    const ok = [e.a, e.b].some((v) => {
      const b = g.vertices[v];
      if (b) return b.owner === p;
      return G.vertices[v]!.edges.some((x) => x !== i && g.edges[x] === p);
    });
    if (ok) out.push(i);
  });
  return out;
}

export const citySpots = (g: HarvestState, p: PlayerId): number[] => g.vertices.flatMap((v, i) => (v?.owner === p && !v.city ? [i] : []));

export const canAfford = (g: HarvestState, p: PlayerId, what: HarvestBuy): boolean => hasCards(g.hands[p]!, HARVEST_COSTS[what]);

/** Pieces a player has left in their supply. */
export function piecesLeft(g: HarvestState, p: PlayerId): { road: number; settlement: number; city: number } {
  return { road: HARVEST.pieces.road - roadsOf(g, p), settlement: HARVEST.pieces.settlement - settlementsOf(g, p), city: HARVEST.pieces.city - citiesOf(g, p) };
}

/** What a player could build where right now (empty when it isn't theirs to build). */
export function buildSpots(g: HarvestState, p: PlayerId): { settlements: number[]; roads: number[]; cities: number[] } {
  const none = { settlements: [], roads: [], cities: [] };
  const left = piecesLeft(g, p);
  if (g.stage === "setupSettlement") return activePlayer(g) === p ? { ...none, settlements: settlementSpots(g, p, true) } : none;
  if (g.stage === "setupRoad") return activePlayer(g) === p ? { ...none, roads: roadSpots(g, p) } : none;
  if (builder(g) !== p) return none;
  const free = g.stage === "main" && g.freeRoads > 0;
  return {
    settlements: left.settlement > 0 && canAfford(g, p, "settlement") ? settlementSpots(g, p, false) : [],
    roads: left.road > 0 && (free || canAfford(g, p, "road")) ? roadSpots(g, p) : [],
    cities: left.city > 0 && canAfford(g, p, "city") ? citySpots(g, p) : [],
  };
}

/** Builds a piece, paying for it unless it is free (setting up, or road building). The caller has checked it is allowed. */
export function build(g: HarvestState, p: PlayerId, piece: "road" | "settlement" | "city", at: number): void {
  const setup = g.stage === "setupSettlement" || g.stage === "setupRoad";
  if (piece === "road") {
    if (!setup) {
      if (g.stage === "main" && g.freeRoads > 0) g.freeRoads--;
      else move(g.hands[p]!, g.bank, HARVEST_COSTS.road);
    }
    g.edges[at] = p;
  } else if (piece === "settlement") {
    if (!setup) move(g.hands[p]!, g.bank, HARVEST_COSTS.settlement);
    g.vertices[at] = { owner: p, city: false };
  } else {
    move(g.hands[p]!, g.bank, HARVEST_COSTS.city);
    g.vertices[at] = { owner: p, city: true };
  }
  note(g, { kind: "build", by: p, piece });
  if (piece !== "city") updateLongestRoad(g);
}

/* ------------------------------------------------------------------ setting up */

/** The second settlement gives a card for each land hex around it. */
export function setupProduce(g: HarvestState, p: PlayerId, v: number): HarvestCards {
  const got: HarvestCards = {};
  for (const h of geo(g).vertices[v]!.hexes) {
    const r = TERRAIN_RESOURCE[g.hexes[h]!.terrain];
    if (!r || g.bank[r] <= 0) continue;
    g.bank[r]--;
    g.hands[p]![r]++;
    got[r] = (got[r] ?? 0) + 1;
  }
  return got;
}

/** On from a placed settlement or road in setup; after the last road, the first turn. */
export function setupNext(g: HarvestState): void {
  if (g.stage === "setupSettlement") {
    g.stage = "setupRoad";
    return;
  }
  g.lastSettlement = null;
  g.setupAt++;
  if (g.setupAt < g.setup.length) {
    g.stage = "setupSettlement";
    return;
  }
  g.turn = 0;
  g.turnNo = 1;
  g.stage = "roll";
  note(g, { kind: "turn", by: g.order[0]! });
}

/* ------------------------------------------------------------------ rolling */

/**
 * Every settlement next to a hex with the number gets one card and every city two, unless the robber is on
 * it. When the bank can't pay everyone a resource, nobody gets it, unless only one player is owed it: they
 * get what is left.
 */
export function produce(g: HarvestState, sum: number): Record<PlayerId, HarvestCards> {
  const owed: Record<PlayerId, HarvestHand> = {};
  const G = geo(g);
  g.hexes.forEach((hex, h) => {
    const r = TERRAIN_RESOURCE[hex.terrain];
    if (hex.number !== sum || h === g.robber || !r) return;
    for (const v of G.hexes[h]!.corners) {
      const b = g.vertices[v];
      if (!b) continue;
      (owed[b.owner] ??= emptyHand())[r] += b.city ? 2 : 1;
    }
  });
  const got: Record<PlayerId, HarvestCards> = {};
  for (const r of HARVEST_RESOURCES) {
    const who = Object.keys(owed).filter((p) => owed[p]![r] > 0);
    const total = who.reduce((a, p) => a + owed[p]![r], 0);
    if (total === 0) continue;
    if (total > g.bank[r] && who.length > 1) continue;
    for (const p of who) {
      const n = Math.min(owed[p]![r], g.bank[r]);
      g.bank[r] -= n;
      g.hands[p]![r] += n;
      if (n > 0) (got[p] ??= {})[r] = n;
    }
  }
  return got;
}

/** After a 7: everyone holding more than 7 cards puts back half, rounded down. */
export function discardsFor(g: HarvestState): Record<PlayerId, number> {
  const out: Record<PlayerId, number> = {};
  for (const p of g.order) {
    const n = countOf(g.hands[p]!);
    if (n > HARVEST.handLimit) out[p] = Math.floor(n / 2);
  }
  return out;
}

export function discard(g: HarvestState, p: PlayerId, cards: HarvestCards): void {
  move(g.hands[p]!, g.bank, cards);
  delete g.discards[p];
}

/* ------------------------------------------------------------------ the robber */

/** The robber has to move: anywhere but where it is. */
export const robberSpots = (g: HarvestState): number[] => g.hexes.map((_, i) => i).filter((i) => i !== g.robber);

/** Who the robber could take a card from on this hex: anyone else with a building on it and a card in hand. */
export function victimsAt(g: HarvestState, p: PlayerId, hex: number): PlayerId[] {
  const out = new Set<PlayerId>();
  for (const v of geo(g).hexes[hex]!.corners) {
    const b = g.vertices[v];
    if (b && b.owner !== p && countOf(g.hands[b.owner] ?? emptyHand()) > 0) out.add(b.owner);
  }
  return g.order.filter((q) => out.has(q));
}

/** Moves the robber and takes a random card from the victim, if there is one. Returns the card. */
export function rob(g: HarvestState, p: PlayerId, hex: number, victim: PlayerId | null, rng: Rng): HarvestResource | null {
  g.robber = hex;
  if (!victim) {
    note(g, { kind: "robber", by: p });
    return null;
  }
  const hand = g.hands[victim]!;
  const cards = HARVEST_RESOURCES.flatMap((r) => Array.from({ length: hand[r] }, () => r));
  const card = cards[rng.int(cards.length)]!;
  hand[card]--;
  g.hands[p]![card]++;
  note(g, { kind: "steal", by: p, other: victim });
  return card;
}

/* ------------------------------------------------------------------ trading */

/** A player's rate with the bank for a resource: 2 at that resource's harbour, 3 at any other, else 4. */
export function bankRate(g: HarvestState, p: PlayerId, r: HarvestResource): number {
  let rate = 4;
  const G = geo(g);
  for (const h of g.harbours) {
    const e = G.edges[h.edge]!;
    if (![e.a, e.b].some((v) => g.vertices[v]?.owner === p)) continue;
    if (h.kind === r) rate = Math.min(rate, 2);
    else if (h.kind === "any") rate = Math.min(rate, 3);
  }
  return rate;
}

export const bankRates = (g: HarvestState, p: PlayerId): Record<HarvestResource, number> => Object.fromEntries(HARVEST_RESOURCES.map((r) => [r, bankRate(g, p, r)])) as Record<HarvestResource, number>;

export function canBankTrade(g: HarvestState, p: PlayerId, give: HarvestResource, want: HarvestResource): boolean {
  return give !== want && g.hands[p]![give] >= bankRate(g, p, give) && g.bank[want] > 0;
}

export function bankTrade(g: HarvestState, p: PlayerId, give: HarvestResource, want: HarvestResource): void {
  const rate = bankRate(g, p, give);
  move(g.hands[p]!, g.bank, { [give]: rate });
  move(g.bank, g.hands[p]!, { [want]: 1 });
  note(g, { kind: "bank", by: p, give: { [give]: rate }, want: { [want]: 1 }, count: rate });
}

/** An offer has to give something and ask for something, never the same resource both ways. */
export const fairShape = (give: HarvestCards, want: HarvestCards): boolean =>
  countOf(give) > 0 && countOf(want) > 0 && HARVEST_RESOURCES.every((r) => !((give[r] ?? 0) > 0 && (want[r] ?? 0) > 0)) && HARVEST_RESOURCES.every((r) => (give[r] ?? 0) <= HARVEST.offerMax && (want[r] ?? 0) <= HARVEST.offerMax);

/** Swaps the cards between the active player (who gives `give` and gets `want`) and another. */
export function trade(g: HarvestState, p: PlayerId, other: PlayerId, give: HarvestCards, want: HarvestCards): void {
  move(g.hands[p]!, g.hands[other]!, give);
  move(g.hands[other]!, g.hands[p]!, want);
  note(g, { kind: "trade", by: p, other, give: compact(give), want: compact(want) });
}

/* ------------------------------------------------------------------ development cards */

export const canBuyDev = (g: HarvestState, p: PlayerId): boolean => builder(g) === p && g.deck.length > 0 && canAfford(g, p, "dev");

export function buyDev(g: HarvestState, p: PlayerId): HarvestDev {
  move(g.hands[p]!, g.bank, HARVEST_COSTS.dev);
  const card = g.deck.pop()!;
  g.dev[p]!.push({ card, turn: g.turnNo });
  note(g, { kind: "buy", by: p });
  return card;
}

/** The cards a player may play now: one a turn, on their own turn, never one bought this turn, and only a knight before the roll. */
export function playable(g: HarvestState, p: PlayerId): HarvestDev[] {
  if (g.devPlayed || activePlayer(g) !== p || (g.stage !== "roll" && g.stage !== "main")) return [];
  const cards = new Set((g.dev[p] ?? []).filter((d) => d.turn < g.turnNo && d.card !== "point").map((d) => d.card));
  if (g.stage === "roll") return cards.has("knight") ? ["knight"] : [];
  return HARVEST_DEV_CARDS.filter((c) => cards.has(c));
}

/** Takes a card out of a player's hand for playing (the oldest of that kind). */
export function spendDev(g: HarvestState, p: PlayerId, card: HarvestDev): void {
  const list = g.dev[p]!;
  const i = list.findIndex((d) => d.card === card && d.turn < g.turnNo);
  list.splice(i, 1);
  g.devPlayed = true;
  note(g, { kind: "play", by: p, card });
}

/** Monopoly: everyone else hands over every card of the resource. */
export function monopoly(g: HarvestState, p: PlayerId, r: HarvestResource): number {
  let n = 0;
  for (const q of g.order) {
    if (q === p) continue;
    n += g.hands[q]![r];
    g.hands[p]![r] += g.hands[q]![r];
    g.hands[q]![r] = 0;
  }
  note(g, { kind: "monopoly", by: p, resource: r, count: n });
  return n;
}

/** Year of plenty: two cards from the bank (as many as it has). */
export function plenty(g: HarvestState, p: PlayerId, rs: readonly HarvestResource[]): void {
  for (const r of rs) {
    if (g.bank[r] <= 0) continue;
    g.bank[r]--;
    g.hands[p]![r]++;
  }
}

/* ------------------------------------------------------------------ the bonus cards */

/**
 * A player's longest road: the most edges in one unbroken trail of their roads, never using an edge twice
 * and never passing through a corner where someone else has built.
 */
export function longestRoad(g: HarvestState, p: PlayerId): number {
  const G = geo(g);
  const mine = g.edges.map((e, i) => (e === p ? i : -1)).filter((i) => i >= 0);
  if (mine.length === 0) return 0;
  let best = 0;
  const used = new Set<number>();
  const walk = (v: number): void => {
    best = Math.max(best, used.size);
    const b = g.vertices[v];
    if (used.size > 0 && b && b.owner !== p) return;
    for (const e of G.vertices[v]!.edges) {
      if (g.edges[e] !== p || used.has(e)) continue;
      used.add(e);
      const edge = G.edges[e]!;
      walk(edge.a === v ? edge.b : edge.a);
      used.delete(e);
    }
  };
  const starts = new Set(mine.flatMap((e) => [G.edges[e]!.a, G.edges[e]!.b]));
  for (const v of starts) walk(v);
  return best;
}

/**
 * Longest road goes to a road of at least 5 that beats everyone else's. The holder keeps it on a tie; if the
 * holder's road is broken and the longest are tied, nobody has it.
 */
export function updateLongestRoad(g: HarvestState): void {
  const lens = Object.fromEntries(g.order.map((p) => [p, longestRoad(g, p)]));
  const top = Math.max(0, ...Object.values(lens));
  const before = g.longestRoad;
  if (top < HARVEST.longestRoadMin) g.longestRoad = null;
  else if (!(before && lens[before] === top)) {
    const leaders = g.order.filter((p) => lens[p] === top);
    g.longestRoad = leaders.length === 1 ? leaders[0]! : null;
  }
  if (g.longestRoad !== before && g.longestRoad) note(g, { kind: "longestRoad", by: g.longestRoad, count: top });
}

/** Largest army: 3 knights played or more, and more than whoever holds it. */
export function updateLargestArmy(g: HarvestState, p: PlayerId): void {
  const n = g.knights[p] ?? 0;
  if (n < HARVEST.largestArmyMin || g.largestArmy === p) return;
  if (g.largestArmy && (g.knights[g.largestArmy] ?? 0) >= n) return;
  g.largestArmy = p;
  note(g, { kind: "largestArmy", by: p, count: n });
}

/** When the holder of a bonus card leaves: it goes to whoever now leads alone, or to nobody. */
export function recheckBonuses(g: HarvestState): void {
  if (g.largestArmy && !g.order.includes(g.largestArmy)) {
    const top = Math.max(0, ...g.order.map((p) => g.knights[p] ?? 0));
    const leaders = g.order.filter((p) => (g.knights[p] ?? 0) === top);
    g.largestArmy = top >= HARVEST.largestArmyMin && leaders.length === 1 ? leaders[0]! : null;
  }
  if (g.longestRoad && !g.order.includes(g.longestRoad)) g.longestRoad = null;
  updateLongestRoad(g);
}

/* ------------------------------------------------------------------ turns */

/** Ends the turn: on to the build phase between turns with 5–6 players, otherwise the next player's turn. */
export function endTurn(g: HarvestState): void {
  g.offer = null;
  g.freeRoads = 0;
  if (g.stage === "main" && g.size === "large" && g.order.length > 1) {
    const n = g.order.length;
    g.special = Array.from({ length: n - 1 }, (_, k) => g.order[(g.turn + 1 + k) % n]!);
    g.stage = "special";
    return;
  }
  nextTurn(g);
}

/** The one building between turns passes; after the last, the next turn. */
export function passSpecial(g: HarvestState): void {
  g.special.shift();
  if (g.special.length === 0) nextTurn(g);
}

export function nextTurn(g: HarvestState): void {
  g.special = [];
  g.offer = null;
  g.offers = 0;
  g.freeRoads = 0;
  g.devPlayed = false;
  g.dice = null;
  g.turn = (g.turn + 1) % g.order.length;
  g.turnNo++;
  g.stage = "roll";
  note(g, { kind: "turn", by: g.order[g.turn]! });
  // Points gained in the build phase between turns count once it is your own turn.
  checkWin(g);
}

/** Two dice. */
export const rollDice = (rng: Rng): [number, number] => [1 + rng.int(6), 1 + rng.int(6)];

/** Takes a player who left out of the game: their pieces come off the board and their cards go back. */
export function removePlayer(g: HarvestState, p: PlayerId): void {
  const at = g.order.indexOf(p);
  if (at < 0) return;
  const wasActive = g.stage !== "over" && g.stage !== "setupSettlement" && g.stage !== "setupRoad" && at === g.turn;
  g.vertices = g.vertices.map((v) => (v?.owner === p ? null : v));
  g.edges = g.edges.map((e) => (e === p ? null : e));
  move(g.hands[p]!, g.bank, g.hands[p]!);
  for (const d of g.dev[p] ?? []) g.deck.unshift(d.card);
  g.dev[p] = [];
  delete g.discards[p];
  if (g.offer) g.offer.answers = g.offer.answers.filter((a) => a.player !== p);
  const turnWasTheirs = at === g.turn;
  g.order.splice(at, 1);
  // The turn stays with the same player; if it was theirs, it is as if the seat before had just played.
  if (at < g.turn || (turnWasTheirs && g.turnNo > 0)) g.turn--;
  if (g.order.length > 0) g.turn = (g.turn + g.order.length) % g.order.length;
  recheckBonuses(g);
  if (g.stage === "setupSettlement" || g.stage === "setupRoad") {
    const current = g.setup[g.setupAt];
    const before = g.setup.slice(0, g.setupAt).filter((q) => q !== p);
    const after = g.setup.slice(g.setupAt).filter((q) => q !== p);
    g.setup = [...before, ...after];
    g.setupAt = before.length;
    if (current === p) {
      g.lastSettlement = null;
      g.stage = "setupSettlement";
      if (g.setupAt >= g.setup.length) {
        g.stage = "setupRoad";
        setupNext(g);
      }
    }
    return;
  }
  if (g.stage === "over") return;
  if (g.stage === "special") {
    g.special = g.special.filter((q) => q !== p);
    if (g.special.length === 0) nextTurn(g);
    return;
  }
  if (wasActive) {
    // Their turn ends with them.
    nextTurn(g);
    return;
  }
  if (g.stage === "discard" && Object.keys(g.discards).length === 0) g.stage = "robber";
}
