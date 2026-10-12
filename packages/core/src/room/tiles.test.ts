import { TILES, premiumAt, tilesHandSize, type Tile, type TileCell } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { isWord } from "../lib/words/dictionary.js";
import { readGrid } from "../lib/words/grid.js";
import { Harness } from "../testing/harness.js";

/** Lays words out for a test: each letter becomes a tile, across from (x, y) or down. */
function lay(words: { text: string; x: number; y: number; down?: boolean }[]): { tiles: Tile[]; grid: TileCell[] } {
  const at = new Map<string, Tile>();
  const grid: TileCell[] = [];
  let id = 100;
  for (const w of words) {
    [...w.text].forEach((letter, i) => {
      const x = w.x + (w.down ? 0 : i);
      const y = w.y + (w.down ? i : 0);
      if (at.has(`${x},${y}`)) return;
      const tile = { id: id++, letter };
      at.set(`${x},${y}`, tile);
      grid.push({ id: tile.id, x, y });
    });
  }
  return { tiles: [...at.values()], grid };
}

function tilesGame(names: string[], seed = 5): Harness {
  const h = new Harness(seed);
  for (const n of names) h.join(n);
  for (const n of names) h.send(n, { type: "voteGame", game: "tiles" });
  h.send(names[0]!, { type: "startGame" });
  return h;
}

/** Gives a player exactly these tiles, as if they had drawn them. */
function setHand(h: Harness, conn: string, tiles: Tile[]): void {
  h.state.tiles!.hands[h.ids.get(conn)!] = tiles;
  h.state.tiles!.grids[h.ids.get(conn)!] = [];
}

describe("the word list and the grid reader", () => {
  it("knows words whatever the case, and not non-words", () => {
    for (const w of ["aa", "cat", "CATS", "Running", "zyzzyvas", "xi"]) expect(isWord(w), w).toBe(true);
    for (const w of ["", "a", "zz", "catz", "qqq", "abcdefghijklmnopq"]) expect(isWord(w), w).toBe(false);
  });

  it("reads words across and down, and what joins up", () => {
    const { tiles, grid } = lay([{ text: "CAT", x: 5, y: 5 }, { text: "TOE", x: 7, y: 5, down: true }]);
    const letters = new Map(tiles.map((t) => [t.id, t.letter]));
    const report = readGrid(grid.map((c) => ({ ...c, letter: letters.get(c.id)! })));
    expect(report.words.map((w) => w.text).sort()).toEqual(["CAT", "TOE"]);
    expect(report.words.every((w) => w.valid)).toBe(true);
    expect(report.groups).toHaveLength(1);
    expect(report.good).toHaveLength(5);
  });

  it("spots a run that isn't a word, and tiles left apart", () => {
    const { tiles, grid } = lay([{ text: "CAT", x: 5, y: 5 }, { text: "XQ", x: 5, y: 6 }, { text: "DOG", x: 20, y: 20 }]);
    const letters = new Map(tiles.map((t) => [t.id, t.letter]));
    const report = readGrid(grid.map((c) => ({ ...c, letter: letters.get(c.id)! })));
    expect(report.words.filter((w) => !w.valid).map((w) => w.text).sort()).toEqual(["AQ", "CX", "XQ"]);
    expect(report.groups).toHaveLength(2);
    // Only the T of CAT is in no bad run; DOG is a real word but not part of the main grid.
    expect(report.good).toHaveLength(1);
  });
});

describe("voting for a game", () => {
  it("with no votes the room plays Drawing Telephone", () => {
    const h = new Harness();
    for (const n of ["a", "b", "c"]) h.join(n);
    h.send("a", { type: "startGame" });
    expect(h.state.gameId).toBe("telephone");
    expect(h.last("a", "phase")).toMatchObject({ game: "telephone" });
  });

  it("the game with the most votes starts, and votes show on the roster", () => {
    const h = new Harness();
    for (const n of ["a", "b", "c"]) h.join(n);
    h.send("a", { type: "voteGame", game: "telephone" });
    h.send("b", { type: "voteGame", game: "tiles" });
    h.send("c", { type: "voteGame", game: "tiles" });
    expect(h.last("a", "roomUpdate")!.players.map((p) => p.vote)).toEqual(["telephone", "tiles", "tiles"]);
    h.send("a", { type: "startGame" });
    expect(h.state.gameId).toBe("tiles");
    expect(h.state.phase).toBe("tiles");
    expect(h.state.game).toBeNull();
  });

  it("a vote can be changed or taken back, and only counts while the player is there", () => {
    const h = new Harness();
    for (const n of ["a", "b", "c", "d"]) h.join(n);
    h.send("a", { type: "voteGame", game: "tiles" });
    h.send("a", { type: "voteGame", game: null });
    h.send("d", { type: "voteGame", game: "tiles" });
    h.send("d", { type: "leave" });
    expect(h.last("a", "roomUpdate")!.players.some((p) => p.vote)).toBe(false);
    h.send("a", { type: "startGame" });
    expect(h.state.gameId).toBe("telephone");
  });

  it("a tie is settled between the tied games", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const h = new Harness(seed);
      for (const n of ["a", "b", "c", "d"]) h.join(n);
      h.send("a", { type: "voteGame", game: "telephone" });
      h.send("b", { type: "voteGame", game: "tiles" });
      h.send("a", { type: "startGame" });
      seen.add(h.state.gameId!);
    }
    expect([...seen].sort()).toEqual(["telephone", "tiles"]);
  });

  it("a game needs its own number of players: word tiles starts alone, Drawing Telephone doesn't", () => {
    const h = new Harness();
    h.join("a");
    h.send("a", { type: "startGame" });
    expect(h.last("a", "error")).toMatchObject({ code: "tooFewPlayers" });
    h.send("a", { type: "voteGame", game: "tiles" });
    h.send("a", { type: "startGame" });
    expect(h.state.phase).toBe("tiles");
  });

  it("only players vote, and only in the lobby", () => {
    const h = new Harness();
    h.send("tv", { type: "join", role: "display" });
    h.join("a");
    h.send("tv", { type: "voteGame", game: "tiles" });
    expect(h.last("tv", "error")).toMatchObject({ code: "notAllowed" });
    h.send("a", { type: "voteGame", game: "tiles" });
    h.send("tv", { type: "startGame" });
    h.send("a", { type: "voteGame", game: "telephone" });
    expect(h.last("a", "error")).toMatchObject({ code: "wrongPhase" });
  });
});

describe("the word tile game", () => {
  it("deals everyone a hand from one bunch, and only their own", () => {
    const h = tilesGame(["a", "b", "c"]);
    const size = tilesHandSize(3);
    for (const n of ["a", "b", "c"]) expect(h.last(n, "tilesHand")!.tiles).toHaveLength(size);
    expect(h.messages("a", "tilesHand")).toHaveLength(1);
    expect(h.last("a", "tilesProgress")).toMatchObject({ bunch: 3 * TILES.peelsPerPlayer, peel: null });
    const ids = ["a", "b", "c"].flatMap((n) => h.last(n, "tilesHand")!.tiles.map((t) => t.id));
    expect(new Set(ids).size).toBe(3 * size);
    expect(h.last("a", "phase")).toMatchObject({ phase: "tiles", game: "tiles" });
  });

  it("refuses a peel with tiles off the board, words that aren't, or tiles apart", () => {
    const h = tilesGame(["a", "b"]);
    const good = lay([{ text: "CAT", x: 5, y: 5 }, { text: "TOE", x: 7, y: 5, down: true }]);
    setHand(h, "a", good.tiles);
    h.send("a", { type: "tilesPeel", grid: good.grid.slice(1) });
    expect(h.last("a", "tilesRefused")).toMatchObject({ reason: "unplaced" });

    const bad = lay([{ text: "CAT", x: 5, y: 5 }, { text: "TXE", x: 7, y: 5, down: true }]);
    setHand(h, "a", bad.tiles);
    h.send("a", { type: "tilesPeel", grid: bad.grid });
    expect(h.last("a", "tilesRefused")).toEqual(expect.objectContaining({ reason: "words", words: ["TXE"] }));

    const apart = lay([{ text: "CAT", x: 5, y: 5 }, { text: "DOG", x: 20, y: 20 }]);
    setHand(h, "a", apart.tiles);
    h.send("a", { type: "tilesPeel", grid: apart.grid });
    expect(h.last("a", "tilesRefused")).toMatchObject({ reason: "apart" });
    expect(h.state.tiles!.peels[h.ids.get("a")!]).toBe(0);
  });

  it("every save of the layout is answered with the runs that aren't words", () => {
    const h = tilesGame(["a", "b"]);
    const laid = lay([{ text: "CAT", x: 5, y: 5 }, { text: "TXE", x: 7, y: 5, down: true }]);
    setHand(h, "a", laid.tiles);
    h.send("a", { type: "tilesGrid", grid: laid.grid });
    expect(h.last("a", "tilesWords")).toMatchObject({ bad: ["TXE"] });
    h.send("a", { type: "tilesGrid", grid: laid.grid.slice(0, 3) });
    expect(h.last("a", "tilesWords")).toMatchObject({ bad: [] });
    expect(h.messages("b", "tilesWords")).toHaveLength(0);
  });

  it("a good peel gives everyone a tile", () => {
    const h = tilesGame(["a", "b"]);
    const good = lay([{ text: "CAT", x: 5, y: 5 }, { text: "TOE", x: 7, y: 5, down: true }]);
    setHand(h, "a", good.tiles);
    const bunch = h.state.tiles!.bunch.length;
    const bHand = h.last("b", "tilesHand")!.tiles.length;
    h.send("a", { type: "tilesPeel", grid: good.grid });
    expect(h.last("a", "tilesHand")!.tiles).toHaveLength(6);
    expect(h.last("a", "tilesHand")!.drew).toHaveLength(1);
    expect(h.last("a", "tilesHand")!.grid).toHaveLength(5);
    expect(h.last("b", "tilesHand")!.tiles).toHaveLength(bHand + 1);
    expect(h.state.tiles!.bunch).toHaveLength(bunch - 2);
    expect(h.last("b", "tilesProgress")!.peel).toMatchObject({ player: h.ids.get("a") });
  });

  it("a dump swaps one tile for three, while the bunch lasts", () => {
    const h = tilesGame(["a", "b"]);
    const hand = h.last("a", "tilesHand")!.tiles;
    const bunch = h.state.tiles!.bunch.length;
    h.send("a", { type: "tilesDump", tile: hand[0]!.id });
    const after = h.last("a", "tilesHand")!;
    expect(after.tiles).toHaveLength(hand.length + 2);
    expect(after.drew).toHaveLength(3);
    expect(after.tiles.some((t) => t.id === hand[0]!.id)).toBe(false);
    expect(h.state.tiles!.bunch).toHaveLength(bunch - 2);
    h.send("a", { type: "tilesDump", tile: 9999 });
    expect(h.last("a", "error")).toMatchObject({ code: "notAllowed" });
    h.state.tiles!.bunch.length = 2;
    h.send("a", { type: "tilesDump", tile: after.tiles[0]!.id });
    expect(h.last("a", "error")!.message).toMatch(/bunch/);
  });

  it("with the bunch run down, a good peel wins", () => {
    const h = tilesGame(["a", "b"]);
    const good = lay([{ text: "CAT", x: 5, y: 5 }]);
    setHand(h, "a", good.tiles);
    h.state.tiles!.bunch.length = 1;
    h.send("a", { type: "tilesPeel", grid: good.grid });
    expect(h.state.phase).toBe("results");
    const results = h.last("b", "tilesResults")!;
    expect(results).toMatchObject({ winner: h.ids.get("a"), reason: "bananas" });
    expect(results.boards[0]).toMatchObject({ player: h.ids.get("a"), left: 0, bad: [] });
    expect(results.boards[1]!.left).toBe(tilesHandSize(2));
    h.send("a", { type: "playAgain" });
    expect(h.state.phase).toBe("lobby");
    expect(h.state.tiles).toBeNull();
    expect(h.state.gameId).toBeNull();
  });

  it("ends when time runs out, ranking by tiles left over", () => {
    const h = tilesGame(["a", "b"]);
    const some = lay([{ text: "CAT", x: 5, y: 5 }]);
    setHand(h, "b", [...some.tiles, { id: 900, letter: "Q" }]);
    h.send("b", { type: "tilesGrid", grid: some.grid });
    h.runToAlarm();
    expect(h.state.phase).toBe("results");
    const results = h.last("a", "tilesResults")!;
    expect(results).toMatchObject({ winner: null, reason: "time" });
    expect(results.boards.map((b) => [b.player, b.left])).toEqual([[h.ids.get("b"), 1], [h.ids.get("a"), tilesHandSize(2)]]);
  });

  it("someone who refreshes gets their tiles and layout back; a big screen gets the progress", () => {
    const h = tilesGame(["a", "b"]);
    const hand = h.last("a", "tilesHand")!.tiles;
    h.send("a", { type: "tilesGrid", grid: [{ id: hand[0]!.id, x: 3, y: 3 }, { id: 4242, x: 4, y: 3 }] });
    h.close("a");
    h.send("a2", { type: "join", role: "player", name: "a", token: h.tokens.get("a")! });
    expect(h.last("a2", "tilesHand")).toMatchObject({ tiles: hand, grid: [{ id: hand[0]!.id, x: 3, y: 3 }] });
    h.send("tv", { type: "join", role: "display" });
    expect(h.last("tv", "tilesProgress")!.players).toHaveLength(2);
    expect(h.messages("tv", "tilesHand")).toHaveLength(0);
  });

  it("someone who joins mid-game watches, and a player who leaves is out of it", () => {
    const h = tilesGame(["a", "b"]);
    h.join("late");
    expect(h.messages("late", "tilesHand")).toHaveLength(0);
    expect(h.last("late", "tilesProgress")!.players).toHaveLength(2);
    h.send("late", { type: "tilesPeel", grid: [] });
    expect(h.last("late", "error")).toMatchObject({ code: "notAllowed" });
    h.send("b", { type: "leave" });
    expect(h.last("a", "tilesProgress")!.players).toHaveLength(1);
  });

  it("plays to the end with testing bots, by the real rules", () => {
    for (const seed of [1, 2, 3]) {
      const h = new Harness(seed);
      h.join("me", "Kevin");
      h.send("me", { type: "addBot" });
      h.send("me", { type: "addBot" });
      h.send("me", { type: "voteGame", game: "tiles" });
      h.send("me", { type: "startGame" });
      for (let i = 0; i < 5000 && h.state.phase === "tiles"; i++) h.runToAlarm();
      expect(h.state.phase).toBe("results");
      const results = h.last("me", "tilesResults")!;
      expect(results.boards).toHaveLength(3);
      // A bot went out: its board is one grid of real words using every tile.
      expect(results.reason, `seed ${seed}`).toBe("bananas");
      expect(results.boards[0]).toMatchObject({ player: results.winner, left: 0, bad: [] });
      expect(h.messages("me", "error")).toHaveLength(0);
    }
  });

  it("the host can have big screens shown every board; phones never get anyone else's", () => {
    const h = new Harness(5);
    h.send("tv", { type: "join", role: "display" });
    for (const n of ["a", "b"]) h.join(n);
    h.send("tv", { type: "updateSettings", settings: { tilesShowBoards: true } });
    h.send("a", { type: "voteGame", game: "tiles" });
    h.send("tv", { type: "startGame" });
    expect(h.last("tv", "tilesBoards")!.boards).toHaveLength(2);
    const laid = lay([{ text: "CAT", x: 5, y: 5 }]);
    setHand(h, "a", laid.tiles);
    h.send("a", { type: "tilesGrid", grid: laid.grid });
    expect(h.last("tv", "tilesBoards")!.boards.find((b) => b.player === h.ids.get("a"))).toMatchObject({ tiles: laid.tiles, grid: laid.grid });
    expect(h.messages("a", "tilesBoards")).toHaveLength(0);
    expect(h.messages("b", "tilesBoards")).toHaveLength(0);
    // Off by default.
    const off = tilesGame(["a", "b"]);
    off.send("tv", { type: "join", role: "display" });
    expect(off.messages("tv", "tilesBoards")).toHaveLength(0);
  });
});

describe("Scrabble mode", () => {
  function scrabbleGame(): Harness {
    const h = new Harness(5);
    for (const n of ["a", "b"]) h.join(n);
    h.send("a", { type: "updateSettings", settings: { tilesScrabble: true } });
    h.send("a", { type: "voteGame", game: "tiles" });
    h.send("a", { type: "startGame" });
    return h;
  }

  it("premium squares repeat across the board", () => {
    expect([premiumAt(0, 0), premiumAt(16, 16), premiumAt(8, 24)]).toEqual(["TW", "TW", "TW"]);
    expect([premiumAt(4, 4), premiumAt(12, 20)]).toEqual(["DW", "DW"]);
    expect([premiumAt(4, 0), premiumAt(8, 12), premiumAt(2, 2), premiumAt(6, 10)]).toEqual(["DL", "DL", "TL", "TL"]);
    expect([premiumAt(5, 5), premiumAt(1, 0), premiumAt(3, 4)]).toEqual([null, null, null]);
    let count = 0;
    for (let x = 0; x < TILES.board; x++) for (let y = 0; y < TILES.board; y++) if (premiumAt(x, y)) count++;
    expect(count).toBe((TILES.board * TILES.board) / 8);
  });

  it("scores words by letter values and the premiums under them, and charges for loose tiles", () => {
    const h = scrabbleGame();
    // CAT on plain squares: 3 + 1 + 1.
    const plain = lay([{ text: "CAT", x: 5, y: 5 }]);
    setHand(h, "a", plain.tiles);
    h.send("a", { type: "tilesGrid", grid: plain.grid });
    expect(h.last("a", "tilesWords")).toMatchObject({ bad: [], score: 5 });
    // CAT starting on a triple word, with TOE down from the T ending on a triple letter: (3 + 1 + 1) × 3, plus 1 + 1 + 1 × 3.
    const premium = lay([{ text: "CAT", x: 8, y: 8 }, { text: "TOE", x: 10, y: 8, down: true }]);
    setHand(h, "a", [...premium.tiles, { id: 900, letter: "Q" }]);
    h.send("a", { type: "tilesGrid", grid: premium.grid });
    // ...less 10 for the Q still in hand.
    expect(h.last("a", "tilesWords")!.score).toBe(15 + 5 - 10);
    expect(h.last("b", "tilesProgress")!.players.find((p) => p.player === h.ids.get("a"))!.score).toBe(10);
    // A run that isn't a word scores nothing and its tiles count against.
    const bad = lay([{ text: "CXT", x: 5, y: 5 }]);
    setHand(h, "a", bad.tiles);
    h.send("a", { type: "tilesGrid", grid: bad.grid });
    expect(h.last("a", "tilesWords")).toMatchObject({ bad: ["CXT"], score: -12 });
  });

  it("the best score wins, whoever goes out; going out earns a bonus", () => {
    const h = scrabbleGame();
    const small = lay([{ text: "AT", x: 5, y: 5 }]);
    setHand(h, "a", small.tiles);
    const big = lay([{ text: "QUIZ", x: 8, y: 8 }]);
    setHand(h, "b", big.tiles);
    h.send("b", { type: "tilesGrid", grid: big.grid });
    h.state.tiles!.bunch.length = 1;
    h.send("a", { type: "tilesPeel", grid: small.grid });
    const results = h.last("a", "tilesResults")!;
    expect(results).toMatchObject({ winner: h.ids.get("b"), out: h.ids.get("a"), reason: "bananas" });
    expect(results.boards.map((b) => b.score)).toEqual([(10 + 1 + 1 + 10) * 3, 2 + TILES.outBonus]);
  });

  it("without Scrabble mode there are no scores", () => {
    const h = tilesGame(["a", "b"]);
    const laid = lay([{ text: "CAT", x: 5, y: 5 }]);
    setHand(h, "a", laid.tiles);
    h.send("a", { type: "tilesGrid", grid: laid.grid });
    expect(h.last("a", "tilesWords")!.score).toBeNull();
    expect(h.last("a", "tilesProgress")!.players.every((p) => p.score === null)).toBe(true);
  });
});
