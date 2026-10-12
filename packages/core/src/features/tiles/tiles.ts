import { TILES, tilesHandSize, type PlayerId, type ServerMessageBody, type Tile, type TileCell } from "@dtg/protocol";
import { drawBunch } from "../../lib/words/bunch.js";
import { readGrid, type Placed } from "../../lib/words/grid.js";
import { scoreBoard } from "../../lib/words/score.js";
import type { Ctx, Feature, Sender } from "../../shared/context.js";
import type { RoomState, TilesState } from "../../shared/types.js";
import { connsOf, playingPlayers, setPhase } from "../../shared/view.js";

/**
 * The word tile game. Everyone starts with the same number of letter tiles and builds their own
 * crossword grid. Whoever fits every tile into one grid of real words calls "Peel!" and everybody
 * draws another tile; a tile you can't use can be dumped back for three. When the bunch has fewer
 * tiles than players, the next valid peel goes out and wins. The room checks the words at every peel,
 * so nobody can go out on a grid that doesn't hold up.
 *
 * In Scrabble mode (a host setting) letters carry values and squares carry premiums: boards are scored
 * as they stand when the game ends, going out earns a bonus, and the highest score wins.
 */
export const tiles: Feature = {
  name: "tiles",
  messages: {
    tilesGrid(ctx, from, msg) {
      // Saves arrive as tiles are moved, so a late one (the game just ended) is dropped without a fuss.
      const t = running(ctx.state);
      const p = from.player;
      if (!t || !p || !t.players.includes(p.id)) return;
      const hand = t.hands[p.id] ?? [];
      const before = t.grids[p.id]?.length ?? 0;
      const grid = (t.grids[p.id] = cleanGrid(msg.grid, hand, boardSize(t)));
      if (grid.length !== before || t.scrabble) broadcastProgress(ctx, t);
      sendBoards(ctx, t);
      // Tell the player straight away which runs aren't words, so they needn't peel to find out.
      const report = readGrid(place(grid, hand));
      ctx.send(from.conn, { type: "tilesWords", bad: badWords(report.words), score: t.scrabble ? scoreBoard(hand, place(grid, hand), report) : null });
    },

    tilesPeel(ctx, from, msg) {
      const t = playerIn(ctx, from);
      if (!t) return;
      const id = from.player!.id;
      const hand = t.hands[id] ?? [];
      const before = t.grids[id]?.length ?? 0;
      const grid = (t.grids[id] = cleanGrid(msg.grid, hand, boardSize(t)));
      if (grid.length !== before) broadcastProgress(ctx, t);

      if (grid.length < hand.length) return ctx.send(from.conn, { type: "tilesRefused", reason: "unplaced", words: [] });
      const report = readGrid(place(grid, hand));
      const bad = badWords(report.words);
      if (bad.length > 0) return ctx.send(from.conn, { type: "tilesRefused", reason: "words", words: bad });
      if (report.groups.length !== 1 || report.good.length !== hand.length) return ctx.send(from.conn, { type: "tilesRefused", reason: "apart", words: [] });

      // Not a tile each left in the bunch: this peel goes out.
      if (t.bunch.length < t.players.length) return finish(ctx, t, id, "bananas");

      t.peels[id] = (t.peels[id] ?? 0) + 1;
      t.lastPeel = { player: id, at: ctx.now };
      for (const player of t.players) {
        const drew = draw(t, player, 1);
        ctx.toPlayer(player, handMessage(t, player, drew));
      }
      broadcastProgress(ctx, t);
      sendBoards(ctx, t);
    },

    tilesDump(ctx, from, msg) {
      const t = playerIn(ctx, from);
      if (!t) return;
      const id = from.player!.id;
      const hand = t.hands[id] ?? [];
      const tile = hand.find((x) => x.id === msg.tile);
      if (!tile) return ctx.error(from.conn, "notAllowed", "That tile isn't yours");
      if (t.bunch.length < TILES.dumpDraw) return ctx.error(from.conn, "notAllowed", "Too few tiles left in the bunch to dump");
      t.hands[id] = hand.filter((x) => x.id !== tile.id);
      t.grids[id] = (t.grids[id] ?? []).filter((c) => c.id !== tile.id);
      const drew = draw(t, id, TILES.dumpDraw);
      // The dumped letter goes back somewhere in the bunch, after the draw so it can't come straight back.
      t.bunch.splice(ctx.rng.int(t.bunch.length + 1), 0, tile.letter);
      ctx.toPlayer(id, handMessage(t, id, drew));
      broadcastProgress(ctx, t);
      sendBoards(ctx, t);
    },
  },

  events: {
    gameStarting(ctx, e) {
      if (e.game !== "tiles") return;
      const s = ctx.state;
      const players = playingPlayers(s).map((p) => p.id);
      const handSize = tilesHandSize(players.length);
      const t: TilesState = {
        bunch: drawBunch(players.length * (handSize + TILES.peelsPerPlayer), ctx.rng),
        nextTile: 0,
        players,
        hands: {},
        grids: {},
        peels: {},
        lastPeel: null,
        over: null,
        scrabble: s.settings.tilesScrabble ?? false,
        showBoards: s.settings.tilesShowBoards ?? false,
      };
      for (const p of players) {
        t.hands[p] = [];
        t.grids[p] = [];
        t.peels[p] = 0;
        draw(t, p, handSize);
      }
      s.tiles = t;
      setPhase(ctx, "tiles", TILES.maxSeconds);
      for (const p of players) ctx.toPlayer(p, handMessage(t, p, []));
      broadcastProgress(ctx, t);
      sendBoards(ctx, t);
    },

    deadline(ctx) {
      const t = running(ctx.state);
      if (t) finish(ctx, t, null, "time");
    },

    playerResumed(ctx, e) {
      const t = ctx.state.tiles;
      if (!t) return;
      if (t.over) return ctx.send(e.conn, resultsMessage(t));
      if (t.players.includes(e.player)) ctx.send(e.conn, handMessage(t, e.player, []));
      ctx.send(e.conn, progressMessage(t));
    },

    playerJoined(ctx, e) {
      // Someone who joins mid-game watches this one and plays the next.
      const t = running(ctx.state);
      if (t && e.midGame) for (const c of connsOf(ctx.state, e.player)) ctx.send(c, progressMessage(t));
    },

    screenJoined(ctx, e) {
      const t = ctx.state.tiles;
      if (!t) return;
      ctx.send(e.conn, t.over ? resultsMessage(t) : progressMessage(t));
      if (!t.over && t.showBoards) ctx.send(e.conn, boardsMessage(t));
    },

    playerRemoved(ctx, e) {
      const t = running(ctx.state);
      if (!t || !t.players.includes(e.player)) return;
      t.players = t.players.filter((p) => p !== e.player);
      delete t.hands[e.player];
      delete t.grids[e.player];
      delete t.peels[e.player];
      if (t.players.length === 0) finish(ctx, t, null, "time");
      else {
        broadcastProgress(ctx, t);
        sendBoards(ctx, t);
      }
    },

    backToLobby(ctx) {
      ctx.state.tiles = null;
    },
  },
};

/** The game's state while tiles are in play, or null (no game, or it is over). */
function running(state: RoomState): TilesState | null {
  const t = state.tiles;
  return state.phase === "tiles" && t && !t.over ? t : null;
}

/** For a move only someone in the game can make; tells the sender why not otherwise. */
function playerIn(ctx: Ctx, from: Sender): TilesState | null {
  const t = running(ctx.state);
  if (!t) {
    ctx.error(from.conn, "wrongPhase", "No tile game is running");
    return null;
  }
  if (!from.player || !t.players.includes(from.player.id)) {
    ctx.error(from.conn, "notAllowed", "You're watching this game");
    return null;
  }
  return t;
}

/** Moves up to `count` tiles from the bunch to a player's hand; returns the new tiles' ids. */
function draw(t: TilesState, player: PlayerId, count: number): number[] {
  const hand = (t.hands[player] ??= []);
  const drew: number[] = [];
  for (let i = 0; i < count && t.bunch.length > 0 && hand.length < TILES.maxHand; i++) {
    const tile: Tile = { id: t.nextTile++, letter: t.bunch.pop()! };
    hand.push(tile);
    drew.push(tile.id);
  }
  return drew;
}

/** Squares a side: Scrabble mode's premiums are laid out on a board with edges; the plain game's has none to speak of. */
const boardSize = (t: TilesState): number => (t.scrabble ? TILES.board : TILES.openBoard);

/** A player's layout with anything that isn't theirs, is listed twice, or is off the board taken out. */
function cleanGrid(grid: readonly TileCell[], hand: readonly Tile[], size: number): TileCell[] {
  const mine = new Set(hand.map((x) => x.id));
  const out: TileCell[] = [];
  for (const c of grid) {
    if (c.x >= size || c.y >= size) continue;
    if (!mine.delete(c.id)) continue;
    out.push({ id: c.id, x: c.x, y: c.y });
  }
  return out;
}

function place(grid: readonly TileCell[], hand: readonly Tile[]): Placed[] {
  const letters = new Map(hand.map((x) => [x.id, x.letter]));
  return grid.flatMap((c) => {
    const letter = letters.get(c.id);
    return letter ? [{ id: c.id, letter, x: c.x, y: c.y }] : [];
  });
}

function badWords(words: readonly { text: string; valid: boolean }[]): string[] {
  return [...new Set(words.filter((w) => !w.valid).map((w) => w.text))];
}

function handMessage(t: TilesState, player: PlayerId, drew: number[]): ServerMessageBody {
  return { type: "tilesHand", tiles: t.hands[player] ?? [], grid: t.grids[player] ?? [], drew };
}

function progressMessage(t: TilesState): ServerMessageBody {
  return {
    type: "tilesProgress",
    bunch: t.bunch.length,
    players: t.players.map((p) => ({ player: p, tiles: t.hands[p]?.length ?? 0, placed: t.grids[p]?.length ?? 0, peels: t.peels[p] ?? 0, score: t.scrabble ? scoreOf(t, p) : null })),
    peel: t.lastPeel,
  };
}

function broadcastProgress(ctx: Ctx, t: TilesState): void {
  ctx.broadcast(progressMessage(t));
}

/** A player's board scored as it stands (Scrabble mode), with the bonus if they are the one who went out. */
function scoreOf(t: TilesState, player: PlayerId): number {
  const hand = t.hands[player] ?? [];
  const placed = place(t.grids[player] ?? [], hand);
  return scoreBoard(hand, placed, readGrid(placed)) + (t.over?.winner === player ? TILES.outBonus : 0);
}

function boardsMessage(t: TilesState): ServerMessageBody {
  return { type: "tilesBoards", boards: t.players.map((player) => ({ player, tiles: t.hands[player] ?? [], grid: t.grids[player] ?? [] })) };
}

/** Every board, to the big screens only, when the host has asked for them to be shown. */
function sendBoards(ctx: Ctx, t: TilesState): void {
  if (!t.showBoards) return;
  const message = boardsMessage(t);
  for (const [conn, player] of Object.entries(ctx.state.conns)) if (player === null) ctx.send(conn, message);
}

/**
 * Everyone's board as it stood. Without scores: whoever went out first, then the fewest tiles left over.
 * In Scrabble mode: by score, and the top score wins whoever went out.
 */
function resultsMessage(t: TilesState): ServerMessageBody {
  const out = t.over?.winner ?? null;
  const boards = t.players.map((player) => {
    const hand = t.hands[player] ?? [];
    const grid = t.grids[player] ?? [];
    const report = readGrid(place(grid, hand));
    return { player, tiles: hand, grid, left: hand.length - report.good.length, bad: badWords(report.words), score: t.scrabble ? scoreOf(t, player) : null };
  });
  if (t.scrabble) boards.sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.left - b.left);
  else boards.sort((a, b) => Number(b.player === out) - Number(a.player === out) || a.left - b.left || (t.peels[b.player] ?? 0) - (t.peels[a.player] ?? 0));
  const winner = t.scrabble ? (boards[0]?.player ?? null) : out;
  return { type: "tilesResults", winner, out, reason: t.over?.reason ?? "time", boards };
}

function finish(ctx: Ctx, t: TilesState, winner: PlayerId | null, reason: "bananas" | "time"): void {
  t.over = { winner, reason };
  setPhase(ctx, "results", null);
  ctx.broadcast(resultsMessage(t));
}
