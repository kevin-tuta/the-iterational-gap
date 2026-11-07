import { DEFAULT_SETTINGS, HARVEST_RESOURCES, harvestSizeFor, type HarvestCards, type HarvestMoves, type PlayerId, type ServerMessageBody } from "@dtg/protocol";
import {
  activePlayer,
  bankRates,
  bankTrade,
  build,
  buildSpots,
  builder,
  buyDev,
  canBankTrade,
  canBuyDev,
  checkWin,
  compact,
  countOf,
  discard,
  discardsFor,
  endTurn,
  fairShape,
  hasCards,
  hiddenPoints,
  longestRoad,
  monopoly,
  newHarvest,
  note,
  passSpecial,
  piecesLeft,
  playable,
  plenty,
  produce,
  publicPoints,
  removePlayer,
  rob,
  robberSpots,
  rollDice,
  settlementsOf,
  setupNext,
  setupProduce,
  spendDev,
  totalPoints,
  trade,
  updateLargestArmy,
  victimsAt,
} from "../../lib/harvest/rules.js";
import type { Ctx, Feature, Sender } from "../../shared/context.js";
import type { HarvestState } from "../../shared/types.js";
import { playingPlayers, setPhase } from "../../shared/view.js";

/**
 * Hex Harvest. Players set up two settlements and roads each in snake order, then take turns: roll (or play
 * a knight first), collect, trade (open offers with the active player, or the bank and harbours), build and
 * buy. A 7 makes everyone holding more than 7 cards put back half, and the active player moves the robber
 * and takes a card. First to 10 points on their own turn wins. The rules themselves are in lib/harvest.
 */
export const harvest: Feature = {
  name: "harvest",
  messages: {
    harvestBuild(ctx, from, msg) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      const spots = buildSpots(g, p);
      const list = msg.piece === "road" ? spots.roads : msg.piece === "settlement" ? spots.settlements : spots.cities;
      if (g.stage === "setupSettlement" && msg.piece !== "settlement") return ctx.error(from.conn, "notAllowed", "Place a settlement first");
      if (g.stage === "setupRoad" && msg.piece !== "road") return ctx.error(from.conn, "notAllowed", "Place a road next to your settlement");
      if (!list.includes(msg.at)) return ctx.error(from.conn, "notAllowed", builder(g) === p || g.stage.startsWith("setup") ? "You can't build that there" : "You can't build now");
      build(g, p, msg.piece, msg.at);
      if (g.stage === "setupSettlement") {
        g.lastSettlement = msg.at;
        if (settlementsOf(g, p) === 2) {
          const got = setupProduce(g, p, msg.at);
          if (countOf(got) > 0) note(g, { kind: "produce", by: p, give: got });
        }
        setupNext(g);
      } else if (g.stage === "setupRoad") setupNext(g);
      else if (g.stage === "main") checkWin(g);
      changed(ctx, g);
    },

    harvestRoll(ctx, from) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      if (g.stage !== "roll" || activePlayer(g) !== p) return ctx.error(from.conn, "notAllowed", "You can't roll now");
      g.dice = rollDice(ctx.rng);
      const sum = g.dice[0] + g.dice[1];
      note(g, { kind: "roll", by: p, dice: g.dice });
      if (sum === 7) {
        g.discards = discardsFor(g);
        g.afterRobber = "main";
        g.stage = Object.keys(g.discards).length > 0 ? "discard" : "robber";
      } else {
        produce(g, sum);
        g.stage = "main";
      }
      changed(ctx, g);
    },

    harvestDiscard(ctx, from, msg) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      const owed = g.discards[p] ?? 0;
      if (g.stage !== "discard" || owed === 0) return ctx.error(from.conn, "notAllowed", "You have nothing to put back");
      if (countOf(msg.cards) !== owed) return ctx.error(from.conn, "badMessage", `Put back ${owed} cards`);
      if (!hasCards(g.hands[p]!, msg.cards)) return ctx.error(from.conn, "notAllowed", "You don't have those cards");
      discard(g, p, msg.cards);
      note(g, { kind: "discard", by: p, count: owed });
      if (Object.keys(g.discards).length === 0) g.stage = "robber";
      changed(ctx, g);
    },

    harvestRobber(ctx, from, msg) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      if (g.stage !== "robber" || activePlayer(g) !== p) return ctx.error(from.conn, "notAllowed", "You can't move the robber now");
      if (!robberSpots(g).includes(msg.hex)) return ctx.error(from.conn, "notAllowed", "The robber has to move to another hex");
      const victims = victimsAt(g, p, msg.hex);
      if (victims.length > 0 ? !msg.victim || !victims.includes(msg.victim) : msg.victim !== null) return ctx.error(from.conn, "notAllowed", "Pick someone next to that hex to take a card from");
      rob(g, p, msg.hex, msg.victim, ctx.rng);
      g.stage = g.afterRobber;
      checkWin(g);
      changed(ctx, g);
    },

    harvestPlay(ctx, from, msg) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      if (!playable(g, p).includes(msg.card)) return ctx.error(from.conn, "notAllowed", "You can't play that card now");
      if (msg.card === "plenty") {
        if (msg.resources.length !== 2) return ctx.error(from.conn, "badMessage", "Pick two resources");
        const want = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0, ...countAll(msg.resources) };
        if (!hasCards(g.bank, want)) return ctx.error(from.conn, "notAllowed", "The bank hasn't got those");
      }
      if (msg.card === "monopoly" && msg.resources.length !== 1) return ctx.error(from.conn, "badMessage", "Pick one resource");
      spendDev(g, p, msg.card);
      if (msg.card === "knight") {
        g.knights[p] = (g.knights[p] ?? 0) + 1;
        updateLargestArmy(g, p);
        g.afterRobber = g.stage === "roll" ? "roll" : "main";
        g.stage = "robber";
      } else if (msg.card === "roads") g.freeRoads = Math.min(2, piecesLeft(g, p).road);
      else if (msg.card === "plenty") plenty(g, p, msg.resources);
      else monopoly(g, p, msg.resources[0]!);
      checkWin(g);
      changed(ctx, g);
    },

    harvestBuyDev(ctx, from) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      if (!canBuyDev(g, p)) return ctx.error(from.conn, "notAllowed", g.deck.length === 0 ? "The development cards have run out" : "You can't buy a development card now");
      buyDev(g, p);
      if (g.stage === "main") checkWin(g);
      changed(ctx, g);
    },

    harvestOffer(ctx, from, msg) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      if (g.stage !== "main" || activePlayer(g) !== p) return ctx.error(from.conn, "notAllowed", "You can only trade on your turn, after the roll");
      if (!fairShape(msg.give, msg.want)) return ctx.error(from.conn, "badMessage", "An offer gives something and asks for something else");
      if (!hasCards(g.hands[p]!, msg.give)) return ctx.error(from.conn, "notAllowed", "You don't have those cards");
      g.offer = { id: ++g.offerSeq, give: compact(msg.give), want: compact(msg.want), answers: [] };
      g.offers++;
      changed(ctx, g);
    },

    harvestCancelOffer(ctx, from) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      if (!g.offer || activePlayer(g) !== p) return ctx.error(from.conn, "notAllowed", "There is no offer of yours to take back");
      g.offer = null;
      changed(ctx, g);
    },

    harvestAnswer(ctx, from, msg) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      const o = g.offer;
      if (!o || o.id !== msg.offer || g.stage !== "main") return ctx.error(from.conn, "wrongPhase", "That offer has closed");
      if (activePlayer(g) === p) return ctx.error(from.conn, "notAllowed", "That's your own offer");
      let give: HarvestCards | null = null;
      let want: HarvestCards | null = null;
      if (msg.answer === "accept" && !hasCards(g.hands[p]!, o.want)) return ctx.error(from.conn, "notAllowed", "You don't have the cards asked for");
      if (msg.answer === "counter") {
        if (!msg.give || !msg.want || !fairShape(msg.give, msg.want)) return ctx.error(from.conn, "badMessage", "A counter gives something and asks for something else");
        if (!hasCards(g.hands[p]!, msg.want)) return ctx.error(from.conn, "notAllowed", "You don't have the cards you'd give");
        give = compact(msg.give);
        want = compact(msg.want);
      }
      o.answers = [...o.answers.filter((a) => a.player !== p), { player: p, answer: msg.answer, give, want }];
      changed(ctx, g);
    },

    harvestTrade(ctx, from, msg) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      const o = g.offer;
      if (!o || o.id !== msg.offer || activePlayer(g) !== p || g.stage !== "main") return ctx.error(from.conn, "wrongPhase", "That offer has closed");
      const a = o.answers.find((x) => x.player === msg.with && x.answer !== "decline");
      if (!a || !g.order.includes(msg.with)) return ctx.error(from.conn, "notAllowed", "They haven't taken up this offer");
      const give = a.answer === "counter" ? a.give! : o.give;
      const want = a.answer === "counter" ? a.want! : o.want;
      if (!hasCards(g.hands[p]!, give) || !hasCards(g.hands[msg.with]!, want)) return ctx.error(from.conn, "notAllowed", "One of you no longer has the cards");
      trade(g, p, msg.with, give, want);
      g.offer = null;
      changed(ctx, g);
    },

    harvestBank(ctx, from, msg) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      if (g.stage !== "main" || activePlayer(g) !== p) return ctx.error(from.conn, "notAllowed", "You can only trade on your turn, after the roll");
      if (!canBankTrade(g, p, msg.give, msg.want)) return ctx.error(from.conn, "notAllowed", "You can't make that trade");
      bankTrade(g, p, msg.give, msg.want);
      changed(ctx, g);
    },

    harvestEnd(ctx, from) {
      const t = turnOf(ctx, from);
      if (!t) return;
      const { g, p } = t;
      if (g.stage === "main" && activePlayer(g) === p) endTurn(g);
      else if (g.stage === "special" && g.special[0] === p) passSpecial(g);
      else return ctx.error(from.conn, "notAllowed", "It isn't your turn");
      changed(ctx, g);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "harvest") return;
      const st = { ...DEFAULT_SETTINGS, ...ctx.state.settings };
      const players = playingPlayers(ctx.state).map((p) => p.id);
      ctx.state.harvest = newHarvest(players, st.harvestLayout, harvestSizeFor(players.length), ctx.rng);
      // Everyone plays in their own colour from the lobby.
      for (const p of ctx.state.players) if (p.colour !== undefined && ctx.state.harvest.colours[p.id] !== undefined) ctx.state.harvest.colours[p.id] = p.colour;
      setPhase(ctx, "harvest", null);
      sendBoard(ctx, ctx.state.harvest);
    },

    playerResumed(ctx, e) {
      sendTo(ctx, e.conn, e.player);
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-game watches it.
      if (e.midGame) for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === e.player) sendTo(ctx, conn, e.player);
    },

    screenJoined(ctx, e) {
      sendTo(ctx, e.conn, null);
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const g = s.harvest;
      if (!g || !g.order.includes(e.player) || g.stage === "over") return;
      removePlayer(g, e.player);
      // With one player left, they win; with none, the game is simply over.
      if (g.order.length <= 1 && (g.stage as string) !== "over") {
        g.winner = g.order[0] ?? null;
        g.stage = "over";
        if (g.winner) note(g, { kind: "win", by: g.winner, count: totalPoints(g, g.winner) });
      }
      changed(ctx, g);
    },

    backToLobby(ctx) {
      ctx.state.harvest = null;
    },
  },
};

const countAll = (rs: readonly string[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const r of rs) out[r] = (out[r] ?? 0) + 1;
  return out;
};

/** The game and the sender's seat in it, or an error. */
function turnOf(ctx: Ctx, from: Sender): { g: HarvestState; p: PlayerId } | null {
  const g = ctx.state.harvest;
  if (!g || ctx.state.phase !== "harvest" || g.stage === "over") {
    ctx.error(from.conn, "wrongPhase", "No game of Hex Harvest is being played");
    return null;
  }
  const p = from.player?.id;
  if (!p || !g.order.includes(p)) {
    ctx.error(from.conn, "notAllowed", "You're watching this game");
    return null;
  }
  return { g, p };
}

/** Something changed: count it, tell everyone, and if the game is won, on to the results. */
function changed(ctx: Ctx, g: HarvestState): void {
  g.ver++;
  if (g.stage === "over" && ctx.state.phase === "harvest") setPhase(ctx, "results", null);
  sendBoard(ctx, g);
}

function movesFor(g: HarvestState, p: PlayerId): HarvestMoves {
  const spots = buildSpots(g, p);
  const active = activePlayer(g) === p;
  return {
    ...spots,
    robber: g.stage === "robber" && active ? robberSpots(g) : [],
    canRoll: g.stage === "roll" && active,
    canBuy: canBuyDev(g, p),
    canEnd: (g.stage === "main" && active) || (g.stage === "special" && g.special[0] === p),
    canTrade: g.stage === "main" && active,
    play: playable(g, p),
    rates: bankRates(g, p),
  };
}

export function boardMessage(g: HarvestState, player: PlayerId | null): ServerMessageBody {
  const over = g.stage === "over";
  const seat = player !== null && g.order.includes(player) ? player : null;
  return {
    type: "harvestBoard",
    size: g.size,
    hexes: g.hexes,
    harbours: g.harbours,
    robber: g.robber,
    buildings: g.vertices.flatMap((v, vertex) => (v ? [{ vertex, owner: v.owner, city: v.city }] : [])),
    roads: g.edges.flatMap((owner, edge) => (owner ? [{ edge, owner }] : [])),
    players: g.order.map((id) => ({
      id,
      colour: g.colours[id] ?? 0,
      points: over ? totalPoints(g, id) : publicPoints(g, id),
      cards: countOf(g.hands[id]!),
      devCards: (g.dev[id] ?? []).length,
      knights: g.knights[id] ?? 0,
      road: longestRoad(g, id),
      left: piecesLeft(g, id),
      discard: g.discards[id] ?? 0,
      hidden: over ? hiddenPoints(g, id) : null,
    })),
    turn: activePlayer(g) ?? g.order[0] ?? "",
    special: g.stage === "special" ? (g.special[0] ?? null) : null,
    turnNo: g.turnNo,
    stage: g.stage,
    dice: g.dice,
    freeRoads: g.freeRoads,
    devPlayed: g.devPlayed,
    offer: g.offer,
    longestRoad: g.longestRoad,
    largestArmy: g.largestArmy,
    bank: g.bank,
    deck: g.deck.length,
    last: g.last,
    log: g.log,
    winner: g.winner,
    hand: seat ? compactAll(g.hands[seat]!) : null,
    dev: seat ? (g.dev[seat] ?? []).map((d) => ({ card: d.card, fresh: d.turn >= g.turnNo })) : null,
    myPoints: seat ? totalPoints(g, seat) : null,
    moves: seat && !over ? movesFor(g, seat) : null,
  };
}

/** A hand with every resource listed, for the player's own phone. */
const compactAll = (h: HarvestState["hands"][string]): HarvestCards => Object.fromEntries(HARVEST_RESOURCES.map((r) => [r, h[r]]));

function sendBoard(ctx: Ctx, g: HarvestState): void {
  for (const [conn, player] of Object.entries(ctx.state.conns)) ctx.send(conn, boardMessage(g, player));
}

/** Everything one connection needs to pick the game up where it is (a refresh, a late joiner, a big screen). */
function sendTo(ctx: Ctx, conn: string, player: PlayerId | null): void {
  const g = ctx.state.harvest;
  if (!g || (ctx.state.phase !== "harvest" && ctx.state.phase !== "results")) return;
  ctx.send(conn, boardMessage(g, player));
}
