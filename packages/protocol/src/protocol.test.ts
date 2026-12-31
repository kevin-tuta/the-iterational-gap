import { describe, expect, it } from "vitest";
import {
  BLANK_DRAWING,
  checkDrawing,
  countPoints,
  drawingFrames,
  isAnimated,
  type ClientMessage,
  DEFAULT_SETTINGS,
  type Drawing,
  LIMITS,
  PROTOCOL_VERSION,
  type ServerMessage,
  clientMsg,
  closeCodeFor,
  ERROR_CODES,
  errorCodeFromClose,
  parseClientMessage,
  parseServerMessage,
  serverMsg,
  TOWNS_BASE,
  TOWNS_KINDS,
  TOWNS_RIVER,
  townsCount,
  townsFacingPort,
  townsSide,
  townsTile,
  townsTurnPoint,
  townsTurnPort,
} from "./index.js";

const drawing: Drawing = {
  fv: 1,
  bg: "#ffffff",
  dur: 1200,
  ops: [
    { k: "stroke", id: 0, tool: "pen", color: "#1a1a1a", size: 0.01, opacity: 1, pts: [[0.1, 0.1, 0.5, 0], [0.2, 0.25, 0.6, 16]] },
    { k: "fill", id: 1, color: "#ff8800", opacity: 1, x: 0.5, y: 0.5, t: 400 },
    { k: "erase", id: 2, ids: [0], t: 600 },
    { k: "clear", id: 3, t: 900 },
  ],
};

const clientSamples: ClientMessage[] = [
  clientMsg({ type: "join", role: "player", name: "Kevin", avatar: { kind: "none" } }),
  clientMsg({ type: "join", role: "display" }),
  clientMsg({ type: "join", role: "player", name: "Ann", avatar: { kind: "drawn", drawing }, token: "x".repeat(24) }),
  clientMsg({ type: "timeSync", clientSent: 123 }),
  clientMsg({ type: "updateSettings", settings: { generations: 4, familyMode: true } }),
  clientMsg({ type: "pickGame", game: "tiles" }),
  clientMsg({ type: "startGame" }),
  clientMsg({ type: "submitPrompt", round: 0, text: "A cat on a skateboard" }),
  clientMsg({ type: "submitPrompt", round: 0, text: "", surprise: true }),
  clientMsg({ type: "submitDrawing", round: 1, drawing }),
  clientMsg({ type: "submitGuess", round: 2, text: "skating cat" }),
  clientMsg({ type: "storyVotes", story: 0, votes: [{ step: "s1", reaction: "up" }, { step: "s2", reaction: "match" }] }),
  clientMsg({ type: "reactions", counts: { laugh: 3, fire: 1 } }),
  clientMsg({ type: "favouriteVote", step: "s4" }),
  clientMsg({ type: "comment", text: "lol" }),
  clientMsg({ type: "advanceReveal" }),
  clientMsg({ type: "kick", player: "p2" }),
  clientMsg({ type: "leave" }),
  clientMsg({ type: "playAgain" }),
  clientMsg({ type: "beginGame" }),
  clientMsg({ type: "backToGames" }),
  clientMsg({ type: "voteMode", key: "mapSpeedBonus", value: false }),
  clientMsg({ type: "voteMode", key: "voting", value: null }),
  clientMsg({ type: "applyModeVotes" }),
  clientMsg({ type: "rename", name: "Kev" }),
  clientMsg({ type: "tilesGrid", grid: [{ id: 0, x: 3, y: 4 }] }),
  clientMsg({ type: "tilesPeel", grid: [{ id: 0, x: 3, y: 4 }, { id: 1, x: 4, y: 4 }] }),
  clientMsg({ type: "tilesDump", tile: 5 }),
  clientMsg({ type: "imposterWord", category: "Animals", text: "lighthouse" }),
  clientMsg({ type: "imposterBegin" }),
  clientMsg({ type: "imposterVote", target: "p2" }),
  clientMsg({ type: "imposterVote", target: null }),
  clientMsg({ type: "imposterEnd", end: true }),
  clientMsg({ type: "imposterReveal" }),
  clientMsg({ type: "imposterGuess", word: "Lion" }),
  clientMsg({ type: "imposterNext" }),
  clientMsg({ type: "probeWord", word: "lantern", before: 1, after: 2 }),
  clientMsg({ type: "probeAsk", target: "p2", letter: "E" }),
  clientMsg({ type: "probeAsk", target: "p2", letter: "." }),
  clientMsg({ type: "probeExpose", slot: 3 }),
  clientMsg({ type: "probeGuess", target: "p2", word: "lantern" }),
  clientMsg({ type: "bluffDefinition", text: "A small spoon for mustard" }),
  clientMsg({ type: "bluffVote", option: 2 }),
  clientMsg({ type: "bluffNext" }),
  clientMsg({ type: "thingsAnswer", text: "A wet sock" }),
  clientMsg({ type: "thingsGuess", answer: 1, player: "p2" }),
  clientMsg({ type: "thingsNext" }),
  clientMsg({ type: "patchPrompt", text: "A cat surfing a pizza" }),
  clientMsg({ type: "patchDrawing", turn: 2, drawing }),
  clientMsg({ type: "patchVote", sheet: 0, stars: 4 }),
  clientMsg({ type: "patchNext" }),
  clientMsg({ type: "mapPlace", round: 0, lat: -1.29, lon: 36.82 }),
  clientMsg({ type: "mapGuess", round: 0, lat: -1.29, lon: 36.82 }),
  clientMsg({ type: "mapNext" }),
  clientMsg({ type: "mapPick", round: 0, player: "p2" }),
  clientMsg({ type: "mindPlay", level: 2, at: 1234 }),
  clientMsg({ type: "mindPlay", level: 2 }),
  clientMsg({ type: "mindStar", on: true }),
  clientMsg({ type: "mindNext" }),
  clientMsg({ type: "codesTeam", team: "red" }),
  clientMsg({ type: "codesSpymaster", on: true }),
  clientMsg({ type: "codesShuffle" }),
  clientMsg({ type: "codesBegin" }),
  clientMsg({ type: "codesClue", word: "ocean", count: 2 }),
  clientMsg({ type: "codesGuess", card: 24 }),
  clientMsg({ type: "codesPass" }),
  clientMsg({ type: "mapBet", round: 1, player: "p2" }),
  clientMsg({ type: "shadeClue", round: 0, text: "Avocado" }),
  clientMsg({ type: "shadePick", round: 0, stage: 2, square: { col: 4, row: 7 } }),
  clientMsg({ type: "shadeNext" }),
  clientMsg({ type: "harvestBuild", piece: "settlement", at: 12 }),
  clientMsg({ type: "harvestRoll" }),
  clientMsg({ type: "harvestBuyDev" }),
  clientMsg({ type: "harvestPlay", card: "plenty", resources: ["ore", "grain"] }),
  clientMsg({ type: "harvestRobber", hex: 4, victim: "p2" }),
  clientMsg({ type: "harvestDiscard", cards: { wood: 2, ore: 1 } }),
  clientMsg({ type: "harvestOffer", give: { wood: 2 }, want: { brick: 1 } }),
  clientMsg({ type: "harvestCancelOffer" }),
  clientMsg({ type: "harvestAnswer", offer: 3, answer: "counter", give: { wood: 1 }, want: { brick: 1 } }),
  clientMsg({ type: "harvestAnswer", offer: 3, answer: "accept" }),
  clientMsg({ type: "harvestTrade", offer: 3, with: "p2" }),
  clientMsg({ type: "harvestBank", give: "wool", want: "ore" }),
  clientMsg({ type: "harvestEnd" }),
  clientMsg({ type: "townsPlace", turn: 3, x: -1, y: 2, rot: 3, move: { kind: "follower", seg: 2 } }),
  clientMsg({ type: "townsPlace", turn: 4, x: 0, y: 1, rot: 0, move: { kind: "recall" } }),
  clientMsg({ type: "townsPlace", turn: 40, x: 12, y: -3, rot: 1, move: { kind: "none" }, kind: "V" }),
  clientMsg({ type: "dialClue", round: 0, text: "Lukewarm tea" }),
  clientMsg({ type: "dialGuess", round: 0, dial: 37 }),
  clientMsg({ type: "dialNext" }),
  clientMsg({ type: "timelinePlace", round: 2, slot: 3 }),
  clientMsg({ type: "timelineYear", round: 2, year: -44 }),
  clientMsg({ type: "timelineBet", round: 2, year: 1969 }),
  clientMsg({ type: "timelineNext" }),
  clientMsg({ type: "addBot" }),
  clientMsg({ type: "removeBots" }),
];

const room = { phase: "lobby" as const, game: null, players: [], hostId: null, hostScreen: null, pick: "telephone" as const, settings: DEFAULT_SETTINGS, modeVotes: [], round: 0, totalRounds: 0, deadline: null };
const serverSamples: ServerMessage[] = [
  serverMsg({ type: "welcome", you: "p1", screen: null, token: "t".repeat(24), room, serverNow: 1 }),
  serverMsg({ type: "welcome", you: null, screen: "d1", token: "s".repeat(24), room: { ...room, hostScreen: "d1" }, serverNow: 1 }),
  serverMsg({ type: "timeSync", clientSent: 1, serverNow: 2 }),
  serverMsg({ type: "roomUpdate", players: [{ id: "p1", name: "K", avatar: { kind: "none" }, connected: true, status: "playing" }, { id: "p2", name: "Bot Bea", avatar: { kind: "none" }, connected: true, status: "playing", bot: true }], hostId: "p1", hostScreen: null, pick: "telephone" as const, settings: DEFAULT_SETTINGS, modeVotes: [{ key: "mapSpeedBonus", value: false, players: ["p1"] }] }),
  serverMsg({ type: "phase", phase: "draw", game: "telephone", round: 1, totalRounds: 8, deadline: 99, task: { kind: "draw", text: "a dog" } }),
  serverMsg({ type: "phase", phase: "guess", game: "telephone", round: 2, totalRounds: 8, deadline: 99, task: { kind: "guess", drawing } }),
  serverMsg({ type: "progress", done: 7, total: 8 }),
  serverMsg({ type: "story", index: 0, total: 3, steps: [{ id: "a", kind: "prompt", text: "x" }, { id: "b", kind: "drawing", drawing }], startAt: 5, canAdvance: true }),
  serverMsg({ type: "revealStep", story: 0, step: 1, at: 10 }),
  serverMsg({ type: "unmask", story: 0, at: 9, authors: [{ step: "a", player: "p1" }], points: [{ player: "p1", points: 10 }], reactions: [{ step: "a", up: 1, down: 0, match: 2, matched: true }] }),
  serverMsg({ type: "results", scores: [{ player: "p1", points: 10 }], awards: [{ award: "mostLiked", players: ["p1"], count: 2 }], favourites: [] }),
  serverMsg({ type: "phase", phase: "tiles", game: "tiles", round: 0, totalRounds: 0, deadline: 99, task: null }),
  serverMsg({ type: "tilesHand", tiles: [{ id: 0, letter: "A" }, { id: 7, letter: "T" }], grid: [{ id: 0, x: 3, y: 4 }], drew: [7] }),
  serverMsg({ type: "tilesProgress", bunch: 12, players: [{ player: "p1", tiles: 21, placed: 4, peels: 0, score: null }], peel: { player: "p1", at: 5 } }),
  serverMsg({ type: "tilesWords", bad: ["QAT"], score: 12 }),
  serverMsg({ type: "tilesBoards", boards: [{ player: "p1", tiles: [{ id: 0, letter: "A" }], grid: [{ id: 0, x: 3, y: 4 }] }] }),
  serverMsg({ type: "tilesRefused", reason: "words", words: ["QAT", "ZZ"] }),
  serverMsg({ type: "tilesResults", winner: "p1", out: "p1", reason: "bananas", boards: [{ player: "p1", tiles: [{ id: 0, letter: "A" }], grid: [{ id: 0, x: 3, y: 4 }], left: 0, bad: [], score: null }] }),
  serverMsg({ type: "phase", phase: "imposterRound", game: "imposter", round: 1, totalRounds: 5, deadline: null, task: null }),
  serverMsg({ type: "imposterWriting", need: 2, written: 1, offers: ["Animals", "Fruit"], own: false, players: ["p1", "p2"], done: ["p2"], canBegin: false }),
  serverMsg({ type: "imposterCard", round: 0, word: "lighthouse" }),
  serverMsg({ type: "imposterCard", round: 0, word: null }),
  serverMsg({ type: "imposterRound", round: 0, totalRounds: 5, category: "Places", players: ["p1", "p2", "p3"], starter: "p2", voted: ["p1"], ending: [], deadline: null, countdownSeconds: null, vote: "p2", tally: null, grid: null }),
  serverMsg({ type: "imposterRound", round: 0, totalRounds: 5, category: "Places", players: ["p1", "p2", "p3"], starter: "p2", voted: ["p1"], ending: ["p1", "p2"], deadline: 99, countdownSeconds: 60, vote: null, tally: [{ player: "p2", votes: 1 }], grid: ["Lion", "Tiger"] }),
  serverMsg({ type: "imposterResult", round: 0, totalRounds: 5, category: "Places", players: ["p1", "p2", "p3"], votes: [{ voter: "p1", target: "p2" }], found: false, left: false, imposter: null, points: null, scores: [], last: false, grid: null, guess: null, word: null }),
  serverMsg({ type: "imposterResult", round: 4, totalRounds: 5, category: "Places", players: ["p1", "p2", "p3"], votes: [{ voter: "p1", target: "p2" }], found: true, left: false, imposter: "p2", points: [{ player: "p1", points: 2 }], scores: [{ player: "p1", points: 2 }], last: true, grid: ["Lion", "Tiger"], guess: { state: "pending", said: null, deadline: 99 }, word: null }),
  serverMsg({ type: "imposterResults", scores: [{ player: "p1", points: 2 }], rounds: [{ category: "Places", word: "lighthouse", imposter: "p2", found: true, revealed: false, left: false, guess: "wrong", votes: [{ voter: "p1", target: "p2" }], points: [{ player: "p1", points: 2 }] }] }),
  serverMsg({ type: "probeSetup", players: ["p1", "p2"], ready: ["p2"], mine: { word: "LANTERN", before: 1, after: 0 } }),
  serverMsg({ type: "probeRack", cards: [".", "L", "A", "N", "T", "E", "R", "N"] }),
  serverMsg({
    type: "probeState",
    players: ["p1", "p2"],
    racks: [{ player: "p1", cards: [null, "L", null] }, { player: "p2", cards: [null, null] }],
    scores: [{ player: "p1", points: -40 }],
    turn: "p1",
    pending: { asker: "p1", target: "p2", letter: "E" },
    deadline: 99,
    final: { survivor: "p2", left: [{ player: "p1", turns: 2 }] },
    last: { id: 3, kind: "hit", by: "p1", target: "p2", text: "E", points: 10 },
    ruledOut: [{ player: "p2", letters: ["Q", "."] }],
  }),
  serverMsg({ type: "probeResults", scores: [{ player: "p1", points: 120 }], racks: [{ player: "p1", cards: ["C", "A", "T", "S", "."], word: "CATS" }], survivor: { player: "p1", points: 90 }, last: null }),
  serverMsg({ type: "bluffRound", round: 0, totalRounds: 5, word: "zarf", players: ["p1", "p2"], done: ["p2"], mine: "A small spoon" }),
  serverMsg({ type: "bluffOptions", round: 0, totalRounds: 5, word: "zarf", options: [{ id: 0, text: "A cup holder" }, { id: 1, text: "A small spoon" }], players: ["p1", "p2"], voted: ["p2"], own: 1, vote: null, knew: false }),
  serverMsg({ type: "bluffReveal", round: 0, totalRounds: 5, word: "zarf", options: [{ id: 0, text: "A cup holder", real: true, authors: [], voters: ["p2"] }, { id: 1, text: "A small spoon", real: false, authors: ["p1"], voters: [] }], knew: [], points: [{ player: "p2", points: 2 }], scores: [{ player: "p2", points: 2 }], last: false }),
  serverMsg({ type: "bluffResults", scores: [{ player: "p2", points: 2 }] }),
  serverMsg({ type: "thingsRound", round: 0, totalRounds: 5, prompt: "Things you shouldn't lick", players: ["p1", "p2"], done: ["p2"], mine: null }),
  serverMsg({ type: "thingsBoard", round: 0, totalRounds: 5, prompt: "Things you shouldn't lick", answers: [{ id: 0, text: "A wet sock", author: null }, { id: 1, text: "A battery", author: "p2" }], players: ["p1", "p2", "p3"], out: ["p2"], turn: "p1", deadline: 99, own: 0, last: { id: 2, kind: "right", by: "p1", answer: 1, player: "p2" }, scores: [{ player: "p1", points: 1 }] }),
  serverMsg({ type: "thingsReveal", round: 0, totalRounds: 5, prompt: "Things you shouldn't lick", answers: [{ id: 0, text: "A wet sock", author: "p1", by: null }, { id: 1, text: "A battery", author: "p2", by: "p1" }], survivor: "p1", points: [{ player: "p1", points: 7 }], scores: [{ player: "p1", points: 7 }], last: true }),
  serverMsg({ type: "thingsResults", scores: [{ player: "p1", points: 7 }] }),
  serverMsg({ type: "patchPrompts", game: 0, totalGames: 2, players: ["p1", "p2"], done: ["p2"], mine: null }),
  serverMsg({ type: "patchTurn", game: 0, totalGames: 2, turn: 1, totalTurns: 6, cols: 3, rows: 2, job: { prompt: "A cat surfing a pizza", square: 4, filled: [1], edges: ["top"], done: false }, deadline: 99 }),
  serverMsg({ type: "patchTurn", game: 0, totalGames: 2, turn: 1, totalTurns: 6, cols: 3, rows: 2, job: null, deadline: null }),
  serverMsg({ type: "patchEdge", game: 0, turn: 1, side: "top", drawing }),
  serverMsg({ type: "patchSheet", game: 0, totalGames: 2, index: 0, total: 2, prompt: "A cat surfing a pizza", cols: 3, rows: 2, order: [1, 4, 0, 2, 3, 5], startAt: 100, stepMs: 3000 }),
  serverMsg({ type: "patchSquare", game: 0, index: 0, square: 4, drawing }),
  serverMsg({ type: "patchVoting", index: 0, voters: ["p2", "p3"], voted: ["p3"], mine: null, deadline: 99 }),
  serverMsg({ type: "patchScore", game: 0, totalGames: 2, index: 0, total: 2, author: "p1", artists: ["p1", "p2", null, "p3", "p1", "p2"], average: 3.5, stars: [0, 0, 0, 1, 1, 0], points: [{ player: "p1", points: 42 }], scores: [{ player: "p1", points: 42 }], next: "sheet" }),
  serverMsg({ type: "patchResults", scores: [{ player: "p1", points: 42 }] }),
  serverMsg({ type: "mapRound", round: 0, totalRounds: 8, prompt: { kind: "city", title: "A city in Africa", detail: null, image: "/map/flags/ke.svg", ask: "Where is this state?", clue: { stage: 1, of: 3, worth: 3 } }, view: { west: -170, south: -56, east: 180, north: 78 }, openAt: 50, deadline: 99, players: ["p1", "p2"], done: ["p2"], mine: null, placed: { lat: 1, lon: 2 }, clueAt: 60, alive: ["p1"], teams: [["p1"], ["p2"]] }),
  serverMsg({ type: "mapTeamVote", round: 0, totalRounds: 8, prompt: { kind: "city", title: "Nairobi", detail: null, image: null, ask: null, clue: null }, view: { west: -170, south: -56, east: 180, north: 78 }, deadline: 99, teams: [["p1", "p3"], ["p2", "p4"]], pins: [{ player: "p1", lat: 1, lon: 2 }], voters: ["p1", "p3"], voted: ["p3"], mine: null }),
  serverMsg({ type: "mapBets", round: 0, totalRounds: 8, prompt: { kind: "city", title: "Nairobi", detail: null, image: null, ask: null, clue: null }, view: { west: -180, south: -56, east: 180, north: 78 }, deadline: 5, pins: [{ player: "p1", lat: 1, lon: 2 }], players: ["p1", "p2"], done: [], mine: null }),
  serverMsg({ type: "mapReveal", round: 0, totalRounds: 8, prompt: { kind: "person", title: "Frida Kahlo", detail: "Painter", image: null, ask: null, clue: null }, view: { west: -170, south: -56, east: 180, north: 78 }, answer: { name: "Mexico", lat: 23, lon: -102, countries: ["Mexico"] }, guesses: [{ player: "p1", lat: 19, lon: -99, km: 0, to: { lat: 19, lon: -99 }, points: 1100, speed: 100, clue: null }], scores: [{ player: "p1", points: 1100 }], last: false, scoring: "elimination", winner: null, out: ["p2"], alive: ["p1"], teams: [["p1"], ["p2"]], teamRound: [{ team: 0, points: 900, pin: "p1" }, { team: 1, points: 0, pin: null }], teamScores: [{ team: 0, points: 900 }, { team: 1, points: 0 }] , bets: [{ player: "p1", on: "p2", points: 250 }] }),
  serverMsg({ type: "mapResults", scores: [{ player: "p1", points: 1100 }], teams: null, teamScores: null }),
  serverMsg({ type: "codesSetup", teams: [{ player: "p1", team: "red" }, { player: "p2", team: "blue" }], spymasters: { red: "p1", blue: null }, canBegin: false }),
  serverMsg({ type: "codesBoard", words: ["wave", "tower"], shown: ["red", null], key: null, teams: [{ player: "p1", team: "red" }], spymasters: { red: "p1", blue: "p2" }, turn: "red", stage: "guess", clue: { word: "ocean", count: 2 }, picksLeft: 2, picksMade: 1, left: { red: 8, blue: 8 }, deadline: null, last: { id: 2, kind: "guess", team: "red", by: "p3", card: 0, result: "red" }, turns: [{ team: "red", clue: { word: "ocean", count: 2 }, picks: [{ card: 0, result: "red" }] }], over: null }),
  serverMsg({ type: "mindHand", level: 2, cards: [12, 57] }),
  serverMsg({ type: "mindState", level: 2, levels: 8, lives: 3, stars: 1, players: [{ player: "p1", cards: 2 }], pile: [{ card: 4, player: "p2" }], played: 1, starVotes: ["p2"], pausedUntil: 0, last: { id: 3, kind: "mistake", by: "p2", card: 40, caught: [{ player: "p1", cards: [12] }], at: 99 } }),
  serverMsg({ type: "shadeRound", round: 0, totalRounds: 8, cue: "p1", stage: 1, stages: 2, clues: ["Avocado"], target: null, players: ["p2"], done: [], mine: [{ col: 1, row: 2 }], earlier: [{ player: "p2", square: { col: 3, row: 4 } }] }),
  serverMsg({ type: "shadeReveal", round: 0, totalRounds: 8, cue: "p1", clues: ["Avocado", "Ripe avocado"], target: { col: 5, row: 6 }, picks: [{ player: "p2", stage: 1, square: { col: 5, row: 7 }, distance: 1, points: 2 }], cuePoints: 1, scores: [], last: true }),
  serverMsg({ type: "shadeResults", scores: [] }),
  serverMsg({
    type: "harvestBoard",
    size: "small",
    hexes: [{ terrain: "forest", number: 6 }, { terrain: "desert", number: null }],
    harbours: [{ edge: 10, kind: "any" }, { edge: 11, kind: "ore" }],
    robber: 1,
    buildings: [{ vertex: 3, owner: "p1", city: false }],
    roads: [{ edge: 4, owner: "p1" }],
    players: [{ id: "p1", colour: 0, points: 1, cards: 3, devCards: 1, knights: 0, road: 1, left: { road: 14, settlement: 4, city: 4 }, discard: 0, hidden: null }],
    turn: "p1",
    special: null,
    turnNo: 2,
    stage: "main",
    dice: [3, 4],
    freeRoads: 0,
    devPlayed: false,
    offer: { id: 1, give: { wood: 1 }, want: { ore: 1 }, answers: [{ player: "p2", answer: "accept", give: null, want: null }] },
    longestRoad: null,
    largestArmy: null,
    bank: { wood: 19, brick: 19, wool: 19, grain: 19, ore: 19 },
    deck: 24,
    last: { id: 4, kind: "roll", by: "p1", other: null, dice: [3, 4], piece: null, card: null, resource: null, count: null, give: null, want: null },
    log: [],
    winner: null,
    hand: { wood: 1, brick: 0, wool: 2, grain: 0, ore: 0 },
    dev: [{ card: "knight", fresh: true }],
    myPoints: 1,
    moves: { settlements: [], roads: [5], cities: [3], robber: [], canRoll: false, canBuy: false, canEnd: true, canTrade: true, play: [], rates: { wood: 4, brick: 4, wool: 3, grain: 4, ore: 2 } },
  }),
  serverMsg({ type: "townsState", turn: 2, order: ["p1", "p2"], current: "p1", tile: "Vg", options: [{ x: 1, y: 0, rot: 2, follower: [0, 1], abbot: [3] }], hand: null, recall: false, left: 70, board: [{ x: 0, y: 0, kind: "r1", rot: 0 }], pieces: [{ player: "p2", kind: "abbot", tile: 0, seg: 0 }], seats: [{ player: "p1", points: 4, followers: 6, abbot: true }], last: { id: 1, player: "p2", scores: [{ feature: "city", players: ["p2"], points: 4, tiles: 2, done: true }], discarded: ["X"] } }),
  serverMsg({ type: "townsState", turn: 14, order: ["p1", "p2"], current: "p2", tile: null, options: [], hand: [{ kind: "U", options: [] }, { kind: "Eg", options: [] }], recall: false, left: 300, board: [{ x: 0, y: 0, kind: "D", rot: 0 }], pieces: [], seats: [{ player: "p1", points: 0, followers: 28, abbot: true, held: 5 }], last: null }),
  serverMsg({ type: "townsResults", order: ["p1", "p2"], board: [], pieces: [], end: [{ feature: "field", players: ["p1", "p2"], points: 6, tiles: 9, done: false, cities: 2 }], tally: [{ player: "p1", road: 3, city: 10, monastery: 0, garden: 9, field: 6 }], scores: [{ player: "p1", points: 28 }], last: null }),
  serverMsg({ type: "dialRound", round: 0, totalRounds: 8, left: "Cold", right: "Hot", reader: "p1", clue: null, target: 40, players: ["p2"], done: [], mine: null }),
  serverMsg({ type: "dialReveal", round: 0, totalRounds: 8, left: "Cold", right: "Hot", reader: "p1", clue: "Tea", target: 40, guesses: [{ player: "p2", dial: 43, off: 3, points: 4 }], readerPoints: 4, scores: [{ player: "p1", points: 4 }], last: false }),
  serverMsg({ type: "dialResults", scores: [] }),
  serverMsg({ type: "timelineRound", round: 1, totalRounds: 8, title: "The Battle of Hastings", line: [{ title: "The fall of the Berlin Wall", date: "1989", year: 1989 }], guess: "slot", bets: false, players: ["p1"], done: [], mine: { slot: 0, year: null } }),
  serverMsg({ type: "timelineBets", round: 1, totalRounds: 8, title: "Woodstock", line: [], options: [{ year: 1968, players: ["p1", "p2"] }], players: ["p1", "p2"], done: ["p2"], mine: null }),
  serverMsg({ type: "timelineReveal", round: 1, totalRounds: 8, card: { title: "Woodstock", date: "1969", year: 1969 }, guess: "year", right: [], line: [{ title: "Woodstock", date: "1969", year: 1969 }], at: 0, guesses: [{ player: "p1", slot: null, year: 1968, off: 1, points: 3, bet: 1968, betPoints: 2 }], scores: [{ player: "p1", points: 5 }], last: false }),
  serverMsg({ type: "timelineResults", scores: [{ player: "p1", points: 5 }], line: [] }),
  serverMsg({ type: "mindLevel", level: 2, levels: 8, lives: 3, stars: 2, reward: "star" }),
  serverMsg({ type: "mindResults", won: false, level: 3, levels: 8, lives: 0, stars: 1, mistakes: 4, last: null }),
  serverMsg({ type: "commentPosted", from: "p1", name: "K", text: "hi", at: 3 }),
  serverMsg({ type: "reactionsPosted", counts: { laugh: 4 } }),
  serverMsg({ type: "error", code: "notHost", message: "Only the host can do that" }),
];

describe("protocol round-trips", () => {
  it.each(clientSamples.map((m) => [m.type, m] as const))("client %s", (_t, m) => {
    const r = parseClientMessage(JSON.stringify(m));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual(m);
  });
  it.each(serverSamples.map((m) => [m.type, m] as const))("server %s", (_t, m) => {
    const r = parseServerMessage(JSON.stringify(m));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual(m);
  });
});

describe("malformed messages are rejected, not crashed on", () => {
  const bad: unknown[] = [
    "not json{",
    "null",
    "42",
    JSON.stringify({}),
    JSON.stringify({ v: PROTOCOL_VERSION }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "nope" }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "startGame", extra: 1 }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "join", role: "admin" }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "comment", text: "x".repeat(LIMITS.commentMax + 1) }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "comment", text: "   " }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "submitDrawing", round: 1, drawing: { ...drawing, bg: "red" } }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "submitDrawing", round: 1, drawing: { ...BLANK_DRAWING, ops: [{ k: "stroke", id: 0, tool: "laser", color: "#000000", size: 0.01, opacity: 1, pts: [[0, 0, 0, 0]] }] } }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "submitGuess", round: -1, text: "x" }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "updateSettings", settings: { generations: 50 } }),
    JSON.stringify({ v: PROTOCOL_VERSION, type: "join", role: "player", avatar: { kind: "selfie", dataUrl: "javascript:alert(1)" } }),
    "x".repeat(LIMITS.maxMessageBytes + 1),
  ];
  it.each(bad.map((b, i) => [i, b] as const))("case %i", (_i, b) => {
    const r = parseClientMessage(b);
    expect(r.ok).toBe(false);
  });

  it("asks old clients to refresh", () => {
    const r = parseClientMessage(JSON.stringify({ v: PROTOCOL_VERSION - 1, type: "startGame" }));
    expect(r).toMatchObject({ ok: false, code: "version" });
  });

  it("caps total points per drawing", () => {
    const pts = Array.from({ length: LIMITS.maxPointsPerStroke }, (_, i) => [0.5, 0.5, 0.5, i] as [number, number, number, number]);
    const ops = Array.from({ length: Math.ceil(LIMITS.maxPointsPerDrawing / LIMITS.maxPointsPerStroke) + 1 }, (_, id) => ({
      k: "stroke" as const, id, tool: "pen" as const, color: "#000000", size: 0.01, opacity: 1, pts,
    }));
    const r = parseClientMessage({ v: PROTOCOL_VERSION, type: "submitDrawing", round: 1, drawing: { fv: 1, bg: "#ffffff", ops, dur: 10 } });
    expect(r.ok).toBe(false);
  });
});

describe("animated drawings", () => {
  const frame = { ops: [{ k: "stroke" as const, id: 0, tool: "pen" as const, color: "#000000", size: 0.01, opacity: 1, pts: [[0.3, 0.3, 0.5, 0], [0.4, 0.4, 0.5, 50]] as [number, number, number, number][] }], dur: 60 };
  it("accepts extra frames and counts their points", () => {
    const d: Drawing = { ...drawing, frames: [frame, frame] };
    expect(checkDrawing(d)).toBeNull();
    expect(countPoints(d)).toBe(countPoints(drawing) + 4);
    expect(drawingFrames(d)).toHaveLength(3);
    expect(isAnimated(d)).toBe(true);
    expect(isAnimated(drawing)).toBe(false);
  });
  it("rejects too many frames, bad frames, and too many points across frames", () => {
    expect(checkDrawing({ ...drawing, frames: Array.from({ length: LIMITS.maxFrames }, () => frame) })).not.toBeNull();
    expect(checkDrawing({ ...drawing, frames: [{ ops: [], dur: 0, extra: 1 }] })).not.toBeNull();
    const pts = Array.from({ length: LIMITS.maxPointsPerStroke }, (_, i) => [0.5, 0.5, 0.5, i] as [number, number, number, number]);
    const big = { ops: [{ ...frame.ops[0]!, pts }], dur: 10 };
    const frames = Array.from({ length: Math.ceil(LIMITS.maxPointsPerDrawing / LIMITS.maxPointsPerStroke) }, () => big);
    expect(checkDrawing({ ...drawing, frames })).toMatch(/points/);
  });
});

describe("close codes", () => {
  it("round-trips every error code and stays in the application range", () => {
    for (const code of ERROR_CODES) {
      const n = closeCodeFor(code);
      expect(n).toBeGreaterThanOrEqual(4000);
      expect(n).toBeLessThan(5000);
      expect(errorCodeFromClose(n)).toBe(code);
    }
  });

  it("returns null for ordinary close codes", () => {
    expect(errorCodeFromClose(1000)).toBeNull();
    expect(errorCodeFromClose(1006)).toBeNull();
    expect(errorCodeFromClose(4000 + ERROR_CODES.length)).toBeNull();
  });
});

describe("Tile Towns tiles", () => {
  it("has the 72 base tiles, 7 of them with a garden, and the river's 12", () => {
    expect(townsCount(TOWNS_BASE)).toBe(72);
    expect(townsCount(TOWNS_RIVER)).toBe(12);
    expect(townsCount(TOWNS_BASE.filter((k) => townsTile(k).segments.some((s) => s.type === "garden")))).toBe(7);
  });

  it("gives every port to one segment, and leaves only the river's middle ports to none", () => {
    for (const kind of TOWNS_KINDS) {
      const owned = townsTile(kind).segments.flatMap((s) => [...s.ports]);
      expect(new Set(owned).size, kind).toBe(owned.length);
      const free = [...Array(12).keys()].filter((p) => !owned.includes(p));
      if (!townsTile(kind).river) expect(free, kind).toEqual([]);
      else expect(free.every((p) => p % 3 === 1) && free.length > 0, kind).toBe(true);
      // A city or road edge is that all the way across its middle; a city edge is city at all three ports.
      for (const seg of townsTile(kind).segments) {
        if (seg.type === "city") for (const p of seg.ports) expect(seg.ports.includes(Math.floor(p / 3) * 3 + 1), `${kind} ${p}`).toBe(true);
        if (seg.type === "field") for (const c of seg.cities ?? []) expect(townsTile(kind).segments[c]!.type).toBe("city");
      }
    }
  });

  it("turns ports and points clockwise, and faces each port with its neighbour's", () => {
    expect(townsTurnPort(1, 1)).toBe(4);
    expect(townsTurnPort(11, 1)).toBe(2);
    expect(townsFacingPort(0)).toBe(8);
    expect(townsFacingPort(4)).toBe(10);
    expect(townsFacingPort(9)).toBe(5);
    for (let p = 0; p < 12; p++) expect(townsFacingPort(townsFacingPort(p))).toBe(p);
    expect(townsTurnPoint([50, 0], 1)).toEqual([100, 50]);
    expect(townsTurnPoint([50, 0], 2)).toEqual([50, 100]);
    expect(townsSide("D", 0, 0)).toBe("city");
    expect(townsSide("D", 1, 1)).toBe("city");
    expect(townsSide("D", 0, 2)).toBe("field");
    expect(townsSide("r1", 0, 2)).toBe("river");
  });
});
