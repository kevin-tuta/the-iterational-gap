import { BLUFF, CODES, DEFAULT_SETTINGS, GAMES, GAME_MAX_PLAYERS, GAME_MIN_PLAYERS, IMPOSTER, MAP, mapPoints, MIND, mindLevels, mindLives, PATCH, PATCH_GRIDS, PROBE, THINGS, TILES, TIMELINE, DIAL, SHADE, HARVEST, HARVEST_DECK, HARVEST_HARBOURS, HARVEST_COSTS, TILE_VALUES, tilesHandSize, type GameId, TOWNS, TOWNS_BASE, TOWNS_RIVER, TOWNS_TILES, townsCount } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { RULES, findRules, searchTerms } from "./rules.js";

const ids = (q: string, game: GameId = "tiles") => findRules(q, game).map((r) => r.id);

describe("the rule book", () => {
  it("has rules for every game, with ids that are all different", () => {
    for (const g of GAMES) expect(RULES.some((r) => r.game === g)).toBe(true);
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });

  it("with nothing typed, lists the chosen game's rules in order", () => {
    expect(findRules("", "tiles").every((r) => r.game === "tiles")).toBe(true);
    expect(findRules("  ", "telephone")[0]!.id).toBe("tel-goal");
  });

  it("finds rules by keyword, whatever the case, including words only in the search terms", () => {
    expect(ids("dump")[0]).toBe("tiles-dump");
    expect(ids("PEEL")[0]).toBe("tiles-peel");
    expect(ids("proper nouns")).toContain("tiles-words");
    expect(ids("triple word")[0]).toBe("tiles-premiums");
    expect(ids("tie")).toEqual(expect.arrayContaining(["tiles-ties", "tel-awards"]));
    expect(ids("xyzzy")).toEqual([]);
  });

  it("needs every word typed, matches the start of words, and puts the current game first", () => {
    expect(ids("dump xyzzy")).toEqual([]);
    expect(ids("late")).toEqual(expect.arrayContaining(["tiles-joining", "tel-missing"]));
    expect(ids("late")[0]).toBe("tiles-joining");
    expect(ids("late", "telephone")[0]!.startsWith("tel-")).toBe(true);
    // "ate" is inside "late" but is not the start of a word.
    expect(ids("ate")).not.toContain("tiles-joining");
    expect(searchTerms("  Triple-word, score! ")).toEqual(["triple", "word", "score"]);
  });

  it("states the numbers the game actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("tiles-start")).toContain(`${tilesHandSize(4)} tiles`);
    expect(text("tiles-start")).toContain(`${tilesHandSize(6)};`);
    expect(text("tiles-start")).toContain(`${tilesHandSize(7)}.`);
    expect(text("tiles-start")).toContain(`${TILES.peelsPerPlayer} tiles for each player`);
    expect(text("tiles-time")).toContain(`${TILES.maxSeconds / 60} minutes`);
    expect(text("tiles-scrabble")).toContain(`${TILES.outBonus} points`);
    expect(text("tiles-dump")).toContain("draw three");
    expect(TILES.dumpDraw).toBe(3);
    expect(text("tiles-board")).toContain(`${TILES.board} squares by ${TILES.board}`);
    // "No edge": a grid built out from the middle with every tile a player can hold stops short of it.
    expect(TILES.openBoard / 2).toBeGreaterThan(TILES.maxHand);
    // The letter values quoted in the rule book are the ones the room scores with.
    const quoted: Record<number, string> = { 1: "AEILNORSTU", 2: "DG", 3: "BCMP", 4: "FHVWY", 5: "K", 8: "JX", 10: "QZ" };
    for (const [value, letters] of Object.entries(quoted)) for (const l of letters) expect(TILE_VALUES[l], l).toBe(Number(value));
    expect(Object.values(quoted).join("")).toHaveLength(26);
  });

  it("states the numbers Imposter actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("imp-players")).toContain(`At least ${GAME_MIN_PLAYERS.imposter} players`);
    expect(text("imp-players")).toContain(`${IMPOSTER.minRounds} to ${IMPOSTER.maxRounds} rounds`);
    expect(text("imp-players")).toContain(`${DEFAULT_SETTINGS.imposterRounds} rounds unless`);
    expect(text("imp-words")).toContain(`at least ${IMPOSTER.minWordsEach} each`);
    expect(text("imp-categories")).toContain(`from ${IMPOSTER.categoriesOffered} drawn`);
    expect(text("imp-categories")).toContain(`at least ${IMPOSTER.minCategories} stay on`);
    expect(text("imp-end")).toContain(`${IMPOSTER.countdownMaxSeconds} seconds starts`);
    expect(text("imp-end")).toContain(`down to ${IMPOSTER.countdownMinSeconds} seconds`);
    expect(text("imp-scoring")).toContain(`earns ${IMPOSTER.points.vote} point.`);
    expect(text("imp-scoring")).toContain(`earns ${IMPOSTER.points.found} more point`);
    expect(text("imp-scoring")).toContain(`not found earns ${IMPOSTER.points.escaped} points`);
    expect(text("imp-joining")).toContain(`fewer than ${GAME_MIN_PLAYERS.imposter} players`);
    expect(text("imp-grid")).toContain(`${IMPOSTER.gridWords} words`);
    expect(text("imp-grid")).toContain(`${IMPOSTER.guessSeconds} seconds`);
    expect(text("imp-grid")).toContain(`scores ${IMPOSTER.points.guessed} points`);
    expect(text("imp-grid")).toContain(`score ${IMPOSTER.points.vote} each instead of ${IMPOSTER.points.vote + IMPOSTER.points.found}`);
    expect(ids("countdown", "imposter")[0]).toBe("imp-end");
    expect(ids("reveal", "imposter")[0]).toBe("imp-hidden");
  });

  it("states the numbers Fake Definitions actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("bluff-players")).toContain(`${GAME_MIN_PLAYERS.bluff} to ${GAME_MAX_PLAYERS.bluff} players`);
    expect(text("bluff-players")).toContain(`${BLUFF.minRounds} to ${BLUFF.maxRounds} words`);
    expect(text("bluff-players")).toContain(`${DEFAULT_SETTINGS.bluffRounds} words unless`);
    expect(text("bluff-write")).toContain(`${BLUFF.writeSeconds} seconds`);
    expect(text("bluff-write")).toContain(`up to ${BLUFF.definitionMax} letters`);
    expect(text("bluff-knew")).toContain(`score ${BLUFF.points.knew} points`);
    expect(text("bluff-pick")).toContain(`${BLUFF.voteSeconds} seconds`);
    expect(text("bluff-scoring")).toContain(`scores ${BLUFF.points.real} points`);
    expect(text("bluff-scoring")).toContain(`scores you ${BLUFF.points.fooled} point`);
  });

  it("states the numbers Who Wrote That? actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("things-players")).toContain(`${GAME_MIN_PLAYERS.things} to ${GAME_MAX_PLAYERS.things} players`);
    expect(text("things-players")).toContain(`${THINGS.minRounds} to ${THINGS.maxRounds} prompts`);
    expect(text("things-players")).toContain(`${DEFAULT_SETTINGS.thingsRounds} prompts unless`);
    expect(text("things-write")).toContain(`${THINGS.writeSeconds} seconds`);
    expect(text("things-write")).toContain(`up to ${THINGS.answerMax} letters`);
    expect(text("things-write")).toContain(`fewer than ${THINGS.minAnswers} answers`);
    expect(text("things-turn")).toContain(`score ${THINGS.points.match} point`);
    expect(text("things-turn")).toContain(`${THINGS.turnSeconds} seconds`);
    expect(text("things-end")).toContain(`scores ${THINGS.points.last} points`);
  });

  it("states the numbers Cover Names actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(CODES.size).toBe(25); // "Twenty-five words"
    expect(text("codes-teams")).toContain(`${GAME_MIN_PLAYERS.codes} to ${GAME_MAX_PLAYERS.codes} players`);
    expect(text("codes-teams")).toContain(`has ${CODES.first} words to find; the other has ${CODES.second}`);
    expect(text("codes-teams")).toContain(`${CODES.neutral} bystanders and ${CODES.assassin} assassin`);
    expect(CODES.first + CODES.second + CODES.neutral + CODES.assassin).toBe(CODES.size);
    expect(text("codes-clue")).toContain(`from 1 to ${CODES.maxCount}`);
    expect(text("codes-clock")).toContain(`${CODES.turnSeconds.slice(1, -1).join(", ")} or ${CODES.turnSeconds.at(-1)} seconds`);
    expect(DEFAULT_SETTINGS.codesTurnSeconds).toBe(0);
  });

  it("states the numbers In Sync actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("mind-goal")).toContain(`from 1 to ${MIND.cards}`);
    expect(text("mind-players")).toContain(`${GAME_MIN_PLAYERS.mind} to ${GAME_MAX_PLAYERS.mind} players`);
    expect(text("mind-players")).toContain(`${mindLevels(2)} levels with 2 players, ${mindLevels(3)} with 3, ${mindLevels(4)} with 4, ${mindLevels(5)} with 5, ${mindLevels(6)} with 6, and ${mindLevels(7)} with 7 or 8`);
    expect(mindLevels(8)).toBe(mindLevels(7));
    expect(text("mind-play")).toContain(`after ${MIND.dealPauseMs / 1000} seconds`);
    expect(text("mind-mistake")).toContain(`up to ${MIND.maxLives}.`);
    expect(mindLives(8)).toBe(MIND.maxLives);
    expect(MIND.backMs).toBe(200); // "a fifth of a second"
    expect(text("mind-timing")).toContain(`within ${DEFAULT_SETTINGS.mindGraceMs / 1000} seconds`);
    expect(text("mind-timing")).toContain(`(${MIND.graceOptions[2] / 1000} seconds)`);
    expect(MIND.graceOptions[0]).toBe(0);
    expect(text("mind-stars")).toContain(`start with ${MIND.startStars} throwing star`);
    expect(text("mind-rewards")).toContain(`level ${MIND.starLevels.slice(0, -1).join(", ")} or ${MIND.starLevels.at(-1)} earns a throwing star (${MIND.maxStars} at most)`);
    expect(text("mind-rewards")).toContain(`level ${MIND.lifeLevels.slice(0, -1).join(", ")} or ${MIND.lifeLevels.at(-1)} earns a life (${MIND.maxLives} at most)`);
    expect(text("mind-joining")).toContain(`fewer than ${MIND.minPlayers} players`);
  });

  it("states the numbers Pinpoint actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("map-players")).toContain(`${GAME_MIN_PLAYERS.map} to ${GAME_MAX_PLAYERS.map} players`);
    expect(text("map-players")).toContain(`${MAP.minRounds} to ${MAP.maxRounds} places`);
    expect(text("map-players")).toContain(`${DEFAULT_SETTINGS.mapRounds} places unless`);
    expect(text("map-round")).toContain(`for ${DEFAULT_SETTINGS.mapPauseSeconds} seconds unless`);
    expect(text("map-round")).toContain(`(0 to ${MAP.maxPauseSeconds} seconds)`);
    expect(text("map-round")).toContain(`from ${MAP.minSeconds} to ${MAP.maxSeconds} seconds`);
    expect(text("map-round")).toContain(`it is ${DEFAULT_SETTINGS.mapSeconds} seconds unless`);
    expect(text("map-scoring")).toContain(`scores ${MAP.points} points`);
    expect(text("map-scoring")).toContain(`within ${MAP.freeKm} kilometres`);
    // "About 370" is what a pin one scale-distance (plus the free distance) off scores.
    const atScale = mapPoints(MAP.worldScaleKm + MAP.freeKm, MAP.worldScaleKm, 1, 1).distance;
    expect(Math.round(atScale / 10) * 10).toBe(370);
    expect(text("map-scoring")).toContain(`a pin ${MAP.worldScaleKm} kilometres off scores about 370`);
    expect(text("map-scoring")).toContain(`in Europe, ${MAP.scaleKm.europe} kilometres off scores about 370`);
    expect(text("map-scoring")).toContain(`up to ${MAP.speedBonus} more points`);
    expect(text("map-modes")).toContain(`only the closest pin scores, ${MAP.roundPoint} point a round`);
    expect(text("map-modes")).toContain(`Staying in scores ${MAP.roundPoint} point a round`);
    expect(text("map-modes")).toContain(`at least ${MAP.eliminationPlayers} players`);
    expect(MAP.clueWorth).toHaveLength(3);
    expect(text("map-teams")).toContain(`${MAP.minTeams} to ${MAP.maxTeams} teams`);
    expect(text("map-teams")).toContain(`at least ${MAP.teamPlayers} players`);
    expect(text("map-teams")).toContain(`${MAP.teamVoteSeconds} seconds to vote`);
    expect(text("map-modes")).toContain(`worth ${MAP.clueWorth[0]} times its points, on the second ${MAP.clueWorth[1]} times`);
    expect(text("map-bets")).toContain(`${MAP.betSeconds} seconds to back`);
    expect(text("map-bets")).toContain(`scores ${MAP.betPoints} points`);
    expect(text("map-bets")).toContain(`it scores ${MAP.roundPoint} point`);
    expect(text("map-bets")).toContain(`at least ${MAP.betPlayers} players`);
  });

  it("states the numbers Hex Harvest actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(text("harvest-players")).toContain(`${GAME_MIN_PLAYERS.harvest} to ${GAME_MAX_PLAYERS.harvest} players`);
    expect(text("harvest-players")).toContain(`9 harbours`);
    expect(HARVEST_HARBOURS.small).toHaveLength(9);
    expect(HARVEST_HARBOURS.large).toHaveLength(11);
    expect(text("harvest-players")).toContain(`${HARVEST.pieces.road} roads, ${HARVEST.pieces.settlement} settlements and ${HARVEST.pieces.city} cities`);
    expect(text("harvest-goal")).toContain(`${HARVEST.winPoints} points`);
    expect(text("harvest-seven")).toContain(`more than ${HARVEST.handLimit} cards`);
    expect(text("harvest-dev")).toContain(`${sum(HARVEST_DECK.small)} cards with 3 or 4 players: ${HARVEST_DECK.small.knight} knights, ${HARVEST_DECK.small.point} victory points, ${HARVEST_DECK.small.roads} road building, ${HARVEST_DECK.small.plenty} year of plenty and ${HARVEST_DECK.small.monopoly} monopoly`);
    expect(text("harvest-dev")).toContain(`there are ${sum(HARVEST_DECK.large)}: ${HARVEST_DECK.large.knight} knights, ${HARVEST_DECK.large.point} victory points, ${HARVEST_DECK.large.roads} road building, ${HARVEST_DECK.large.plenty} year of plenty and ${HARVEST_DECK.large.monopoly} monopoly`);
    expect(text("harvest-points")).toContain(`at least ${HARVEST.longestRoadMin} roads`);
    expect(text("harvest-points")).toContain(`play ${HARVEST.largestArmyMin} knights`);
    expect(text("harvest-points")).toContain(`${HARVEST.bonusPoints} points for the longest`);
    expect(HARVEST_COSTS.city).toEqual({ grain: 2, ore: 3 });
    expect(text("harvest-building")).toContain("A city costs 2 grain and 3 ore");
    expect(HARVEST_COSTS.dev).toEqual({ wool: 1, grain: 1, ore: 1 });
  });

  it("states the numbers Shade Hunt actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("shade-goal")).toContain(`${SHADE.cols * SHADE.rows} colours`);
    expect(text("shade-players")).toContain(`${GAME_MIN_PLAYERS.shade} to ${GAME_MAX_PLAYERS.shade} players`);
    expect(text("shade-players")).toContain(`${SHADE.minRounds} to ${SHADE.maxRounds} rounds`);
    expect(text("shade-players")).toContain(`a game is ${DEFAULT_SETTINGS.shadeRounds} rounds unless`);
    expect(text("shade-players")).toContain(`${SHADE.clueSeconds} seconds for each clue`);
    expect(text("shade-players")).toContain(`${SHADE.secondsOptions.slice(0, -1).join(", ")} or ${SHADE.secondsOptions.at(-1)} seconds`);
    expect(text("shade-players")).toContain(`it is ${DEFAULT_SETTINGS.shadeSeconds} seconds unless`);
    expect(SHADE.words).toEqual([1, 2]); // "one word", "up to two words"
    expect(text("shade-clues")).toContain(`${SHADE.banned.slice(0, -1).join(", ")} or ${SHADE.banned.at(-1)}`);
    expect(text("shade-scoring")).toContain(`on the colour scores ${SHADE.points[0]} points, a pick on one of the 8 squares around it scores ${SHADE.points[1]}, and a pick one square further out scores ${SHADE.points[2]}`);
    expect(text("shade-scoring")).toContain(`scores ${SHADE.cuePoint} point for each pick`);
  });

  it("states the numbers Tile Towns actually uses, and lists every tile with its count", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("towns-players")).toContain(`${GAME_MIN_PLAYERS.towns} to ${GAME_MAX_PLAYERS.towns} players`);
    expect(text("towns-players")).toContain(`${TOWNS.followers} followers and 1 abbot`);
    expect(text("towns-players")).toContain(`All ${townsCount(TOWNS_BASE)} tiles`);
    const P = TOWNS.points;
    expect(text("towns-scoring")).toContain(`${P.road} point a tile`);
    expect(text("towns-scoring")).toContain(`${P.city} points a tile and ${P.pennant} for each pennant`);
    expect(text("towns-scoring")).toContain(`scores ${P.cloister} as soon as`);
    expect(text("towns-end")).toContain(`1 a tile and ${P.pennantOpen} a pennant`);
    expect(P.cityOpen).toBe(1);
    expect(text("towns-end")).toContain(`scores ${P.farm} points for every finished city`);
    expect(text("towns-river")).toContain(`the ${townsCount(TOWNS_RIVER)} river tiles`);
    expect(DEFAULT_SETTINGS.townsRiver).toBe(true);
    // Every base tile kind with its count (the ones with a garden counted in), and the gardens.
    const list = text("towns-tiles");
    const letters = [...new Set(TOWNS_BASE.map((k) => k[0]!))];
    expect(letters).toHaveLength(24);
    for (const l of letters) expect(list, l).toContain(`${l} (${townsCount(TOWNS_BASE.filter((k) => k[0] === l))}):`);
    expect(list).toContain(`That is ${townsCount(TOWNS_BASE)} tiles, ${townsCount(TOWNS_BASE.filter((k) => k.endsWith("g")))} of them with a garden.`);
    expect(list).toContain(`The river (${townsCount(TOWNS_RIVER)})`);
    const riverCounts = [...list.matchAll(/\((\d+)\)/g)].map((m) => Number(m[1])).slice(-10);
    expect(riverCounts).toEqual(TOWNS_RIVER.map((k) => TOWNS_TILES[k].count));
    // Our own name: the game it is like is never named.
    expect(RULES.filter((r) => r.game === "towns").some((r) => /carcassonne/i.test(JSON.stringify(r)))).toBe(false);
  });

  it("states the numbers On the Dial actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("dial-players")).toContain(`${GAME_MIN_PLAYERS.dial} to ${GAME_MAX_PLAYERS.dial} players`);
    expect(text("dial-players")).toContain(`${DIAL.minRounds} to ${DIAL.maxRounds} rounds`);
    expect(text("dial-players")).toContain(`a game is ${DEFAULT_SETTINGS.dialRounds} rounds unless`);
    expect(text("dial-players")).toContain(`${DIAL.clueSeconds} seconds to give a clue of up to ${DIAL.clueMax} letters`);
    expect(text("dial-players")).toContain(`${DIAL.secondsOptions.slice(0, -1).join(", ")} or ${DIAL.secondsOptions.at(-1)} seconds`);
    expect(text("dial-players")).toContain(`it is ${DEFAULT_SETTINGS.dialSeconds} seconds unless`);
    expect(text("dial-scoring")).toContain(`from 0 at the left end to ${DIAL.max} at the right`);
    const [b4, b3, b2] = DIAL.bands;
    expect(text("dial-scoring")).toContain(`Within ${b4.within} of the target scores ${b4.points} points, within ${b3.within} scores ${b3.points}, and within ${b2.within} scores ${b2.points}`);
  });

  it("states the numbers Then & Now actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("timeline-players")).toContain(`${GAME_MIN_PLAYERS.timeline} to ${GAME_MAX_PLAYERS.timeline} players`);
    expect(text("timeline-players")).toContain(`${TIMELINE.minRounds} to ${TIMELINE.maxRounds} cards`);
    expect(text("timeline-players")).toContain(`a game is ${DEFAULT_SETTINGS.timelineRounds} cards unless`);
    expect(text("timeline-players")).toContain(`${TIMELINE.secondsOptions.slice(0, -1).join(", ")} or ${TIMELINE.secondsOptions.at(-1)} seconds`);
    expect(text("timeline-players")).toContain(`it is ${DEFAULT_SETTINGS.timelineSeconds} seconds unless`);
    expect(text("timeline-levels")).toContain(`at least ${TIMELINE.minGap.easy} years from every other`);
    expect(text("timeline-levels")).toContain(`at least ${TIMELINE.minGap.medium} years apart`);
    expect(TIMELINE.minGap.historian).toBe(0); // "two can be from the same year"
    expect(text("timeline-levels")).toContain(`older than ${-TIMELINE.minYear} BC`);
    expect(text("timeline-place")).toContain(`The right spot scores ${TIMELINE.points.slot} points`);
    expect(text("timeline-place")).toContain(`has ${TIMELINE.nearFrom} cards, a spot one away from the right one scores ${TIMELINE.points.nearSlot}`);
    expect(text("timeline-years")).toContain(`closest guess scores ${TIMELINE.points.closest} points and the next closest ${TIMELINE.points.second}`);
    expect(text("timeline-years")).toContain(`exact year scores ${TIMELINE.points.exact} more`);
    expect(text("timeline-bets")).toContain(`${TIMELINE.betSeconds} seconds to back`);
    expect(text("timeline-bets")).toContain(`scores ${TIMELINE.points.bet} points`);
    expect(text("timeline-bets")).toContain(`at least ${TIMELINE.betPlayers} players`);
  });

  it("states the numbers Patchwork actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("patch-players")).toContain(`${GAME_MIN_PLAYERS.patch} to ${GAME_MAX_PLAYERS.patch} players`);
    expect(text("patch-players")).toContain(PATCH_GRIDS.map((g) => g.replace("x", " × ")).slice(0, -1).join(", "));
    expect(text("patch-players")).toContain(`it is ${DEFAULT_SETTINGS.patchGrid.replace("x", " × ")} unless`);
    expect(text("patch-players")).toContain(`${PATCH.minGames} to ${PATCH.maxGames} games`);
    expect(text("patch-players")).toContain(`it is ${DEFAULT_SETTINGS.patchGames} game unless`);
    expect(text("patch-prompt")).toContain(`${PATCH.promptSeconds} seconds`);
    expect(text("patch-prompt")).toContain(`up to ${PATCH.promptMax} letters`);
    expect(text("patch-turns")).toContain(`from ${PATCH.minDrawSeconds} to ${PATCH.maxDrawSeconds} seconds`);
    expect(text("patch-turns")).toContain(`it is ${DEFAULT_SETTINGS.patchDrawSeconds} seconds unless`);
    expect(text("patch-reveal")).toContain(`from 0 to ${PATCH.maxStars} stars`);
    expect(text("patch-reveal")).toContain(`${PATCH.voteSeconds} seconds`);
    expect(text("patch-scoring")).toContain(`scores ${PATCH.points.perStar} points for each star`);
    expect(text("patch-scoring")).toContain(`scores ${PATCH.points.authorPerStar} more points per star`);
    expect(text("patch-joining")).toContain(`after ${PATCH.missesBeforeGone} turns missed`);
  });

  it("states the numbers Letter Probe actually uses", () => {
    const text = (id: string) => RULES.find((r) => r.id === id)!.text.join(" ");
    expect(text("probe-players")).toContain(`${GAME_MIN_PLAYERS.probe} to ${GAME_MAX_PLAYERS.probe} players`);
    expect(text("probe-word")).toContain(`${PROBE.minWord} to ${PROBE.maxWord} letters`);
    expect(text("probe-word")).toContain(`up to ${PROBE.maxDots} dots`);
    expect(text("probe-word")).toContain(`holds ${PROBE.slots} cards`);
    expect(text("probe-word")).toContain(`${PROBE.wordSeconds} seconds to choose`);
    expect(text("probe-values")).toContain(PROBE.values.slice(0, 6).join(", "));
    expect(PROBE.values.slice(6)).toEqual(PROBE.values.slice(0, 6));
    expect(text("probe-turn")).toContain(`${PROBE.turnSeconds} seconds for each question`);
    expect(text("probe-repeats")).toContain(`${PROBE.chooseSeconds} seconds`);
    expect(text("probe-dots")).toContain(`lose ${PROBE.points.dotWrong} points`);
    expect(text("probe-guess")).toContain(`${PROBE.guessMinHidden} or more of its cards`);
    expect(text("probe-guess")).toContain(`score ${PROBE.points.wordRight} points`);
    expect(text("probe-guess")).toContain(`lose ${PROBE.points.wordWrong} points`);
    expect(text("probe-last")).toContain(`scores ${PROBE.points.lastCard} points`);
    expect(text("probe-last")).toContain(`gets ${PROBE.finalTurns} more turns`);
    expect(text("probe-last")).toContain(`plus ${PROBE.points.survivor} points`);
    expect(text("probe-last")).toContain(`plus ${PROBE.points.survivorHidden} more if ${PROBE.guessMinHidden} or more`);
    expect(ids("asking dot", "probe")[0]).toBe("probe-dots");
  });
});
