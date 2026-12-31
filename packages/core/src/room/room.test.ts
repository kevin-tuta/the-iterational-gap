import { BLANK_DRAWING, DEADLINE_GRACE_MS, type Drawing } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { Harness } from "../testing/harness.js";
import { Room } from "./room.js";

const doodle: Drawing = { fv: 1, bg: "#ffffff", dur: 500, ops: [{ k: "stroke", id: 0, tool: "pen", color: "#000000", size: 0.01, opacity: 1, pts: [[0.1, 0.1, 0.5, 0], [0.9, 0.9, 0.5, 400]] }] };

function lobbyWith(n: number, seed = 1): { h: Harness; conns: string[] } {
  const h = new Harness(seed);
  const conns = Array.from({ length: n }, (_, i) => `c${i}`);
  conns.forEach((c, i) => h.join(c, `Player${i}`));
  return { h, conns };
}

/** Every listed connection does whatever its current task asks. */
function playRound(h: Harness, conns: string[], text = (c: string) => `thing from ${c}`): void {
  const round = h.state.game!.round;
  for (const c of conns) {
    const task = h.last(c, "phase")?.task;
    if (!task) continue;
    if (task.kind === "prompt") h.send(c, { type: "submitPrompt", round, text: text(c) });
    if (task.kind === "draw") h.send(c, { type: "submitDrawing", round, drawing: doodle });
    if (task.kind === "guess") h.send(c, { type: "submitGuess", round, text: text(c) });
  }
}

describe("lobby", () => {
  it("first player hosts; everyone sees the roster", () => {
    const { h } = lobbyWith(3);
    expect(h.state.hostId).toBe(h.ids.get("c0"));
    expect(h.last("c0", "roomUpdate")!.players).toHaveLength(3);
  });

  it("makes duplicate names unique", () => {
    const h = new Harness();
    h.join("a", "Sam");
    h.join("b", "sam");
    expect(h.state.players.map((p) => p.name)).toEqual(["Sam", "sam 2"]);
  });

  it("only the host changes settings or starts, and only with 3+ players", () => {
    const h = new Harness();
    h.join("a");
    h.join("b");
    h.send("b", { type: "updateSettings", settings: { drawSeconds: 30 } });
    expect(h.last("b", "error")!.code).toBe("notHost");
    h.send("a", { type: "updateSettings", settings: { drawSeconds: 30 } });
    expect(h.state.settings.drawSeconds).toBe(30);
    h.start("a");
    expect(h.last("a", "error")!.code).toBe("tooFewPlayers");
    h.join("c");
    h.start("a");
    expect(h.state.phase).toBe("prompts");
  });

  it("rejects malformed and old-version messages without crashing", () => {
    const h = new Harness();
    h.raw("x", "{nope");
    expect(h.last("x", "error")!.code).toBe("badMessage");
    h.raw("x", JSON.stringify({ v: 0, type: "join", role: "player", name: "A" }));
    expect(h.last("x", "error")!.code).toBe("version");
    h.start("x");
    expect(h.last("x", "error")!.code).toBe("notAllowed");
  });

  it("answers clock sync", () => {
    const h = new Harness();
    h.send("x", { type: "timeSync", clientSent: 42 });
    expect(h.last("x", "timeSync")).toMatchObject({ clientSent: 42, serverNow: h.now });
  });

  it("reconnect token returns the player to their seat", () => {
    const { h } = lobbyWith(3);
    const id = h.ids.get("c1")!;
    const tok = h.tokens.get("c1")!;
    h.close("c1");
    expect(h.state.players.find((p) => p.id === id)!.connected).toBe(false);
    h.send("c1b", { type: "join", role: "player", token: tok });
    expect(h.last("c1b", "welcome")!.you).toBe(id);
    expect(h.state.players).toHaveLength(3);
    expect(h.state.players.find((p) => p.id === id)!.connected).toBe(true);
  });

  it("host role passes on after a grace period, or at once if the host leaves", () => {
    const { h } = lobbyWith(3);
    h.close("c0");
    expect(h.state.hostId).toBe(h.ids.get("c0"));
    h.runToAlarm();
    expect(h.state.hostId).toBe(h.ids.get("c1"));
    h.send("c1", { type: "leave" });
    expect(h.state.hostId).toBe(h.ids.get("c2"));
  });

  it("kicked players cannot come back with their token", () => {
    const { h } = lobbyWith(4);
    const tok = h.tokens.get("c3")!;
    h.send("c0", { type: "kick", player: h.ids.get("c3")! });
    expect(h.closed.has("c3")).toBe(true);
    h.send("c3b", { type: "join", role: "player", token: tok });
    expect(h.closed.has("c3b")).toBe(true);
    expect(h.state.players).toHaveLength(3);
  });

  it("family mode filters names, prompts and comments", () => {
    const h = new Harness();
    h.join("a");
    h.send("a", { type: "updateSettings", settings: { familyMode: true } });
    h.join("b", "shithead");
    expect(h.state.players[1]!.name).not.toContain("shit");
    h.send("b", { type: "comment", text: "what the fuck" });
    expect(h.last("a", "commentPosted")!.text).toBe("what the ****");
  });

  it("rate-limits comments", () => {
    const { h } = lobbyWith(3);
    h.send("c1", { type: "comment", text: "one" });
    h.send("c1", { type: "comment", text: "two" });
    expect(h.messages("c0", "commentPosted")).toHaveLength(1);
    expect(h.last("c1", "error")!.code).toBe("rateLimited");
    h.tick(3000);
    h.send("c1", { type: "comment", text: "three" });
    expect(h.messages("c0", "commentPosted")).toHaveLength(2);
  });
});

describe("rounds", () => {
  it("sends each player only their own task", () => {
    const { h, conns } = lobbyWith(4);
    h.start("c0");
    playRound(h, conns);
    expect(h.state.phase).toBe("draw");
    const texts = conns.map((c) => (h.last(c, "phase")!.task as { kind: "draw"; text: string }).text);
    expect(new Set(texts).size).toBe(4);
    conns.forEach((c, i) => expect(texts[i]).not.toBe(`thing from ${c}`));
  });

  it("ends a round early when everyone has submitted", () => {
    const { h, conns } = lobbyWith(3);
    h.start("c0");
    const deadline = h.state.deadline!;
    playRound(h, conns);
    expect(h.now).toBeLessThan(deadline);
    expect(h.state.phase).toBe("draw");
  });

  it("auto-submits at the deadline (after the grace period), blank included", () => {
    const { h, conns } = lobbyWith(3);
    h.start("c0");
    playRound(h, conns);
    // Nobody draws.
    const deadline = h.state.deadline!;
    h.now = deadline + DEADLINE_GRACE_MS - 1;
    h.tick(0);
    expect(h.state.phase).toBe("draw");
    h.tick(1);
    expect(h.state.phase).toBe("guess");
    const guess = h.last("c0", "phase")!.task;
    expect(guess).toEqual({ kind: "guess", drawing: BLANK_DRAWING });
  });

  it("curated-pack games skip straight to drawing", () => {
    const { h } = lobbyWith(3);
    h.send("c0", { type: "updateSettings", settings: { promptSource: "packs" } });
    h.start("c0");
    expect(h.state.phase).toBe("draw");
    expect(h.state.game!.chains.every((c) => c.steps[0]!.curated)).toBe(true);
  });

  it("mix mode lets a player ask for a surprise prompt", () => {
    const { h } = lobbyWith(3);
    h.start("c0");
    h.send("c1", { type: "submitPrompt", round: 0, text: "", surprise: true });
    const st = h.state.game!.chains.flatMap((c) => c.steps).find((s) => s.author === h.ids.get("c1"))!;
    expect(st.curated).toBe(true);
    expect(st.text!.length).toBeGreaterThan(3);
  });

  it("refuses work for the wrong round or someone else's task", () => {
    const { h } = lobbyWith(3);
    h.start("c0");
    h.send("c1", { type: "submitDrawing", round: 0, drawing: doodle });
    expect(h.last("c1", "error")!.code).toBe("wrongPhase");
    h.send("c1", { type: "submitGuess", round: 5, text: "x" });
    expect(h.last("c1", "error")).toBeDefined();
  });

  it("a player who leaves mid-round is skipped and the schedule regenerates", () => {
    const { h, conns } = lobbyWith(6, 3);
    h.send("c0", { type: "updateSettings", settings: { generations: 2 } });
    h.start("c0");
    playRound(h, conns);
    h.send("c5", { type: "leave" });
    const game = h.state.game!;
    expect(game.active).toHaveLength(5);
    playRound(h, conns.slice(0, 5));
    expect(h.state.phase).toBe("guess");
    const left = h.ids.get("c5")!;
    for (let r = game.round; r < game.totalRounds; r++) expect(Object.values(game.plan[r]!)).not.toContain(left);
  });

  it("late joiners write a prompt at the next guessing round and start a new chain", () => {
    const { h, conns } = lobbyWith(5, 4);
    h.send("c0", { type: "updateSettings", settings: { generations: 2 } });
    h.start("c0");
    playRound(h, conns); // prompts
    h.join("late", "Latecomer");
    expect(h.last("late", "phase")!.task).toEqual({ kind: "wait", reason: "lateJoin" });
    playRound(h, conns); // draw → guess opens; late joiner enters
    expect(h.state.phase).toBe("guess");
    expect(h.last("late", "phase")!.task!.kind).toBe("prompt");
    expect(h.state.game!.chains).toHaveLength(6);
    playRound(h, [...conns, "late"], (c) => (c === "late" ? "a penguin juggling" : `guess ${c}`));
    expect(h.state.phase).toBe("draw");
    // Someone (not the joiner) now draws the joiner's prompt.
    const drawers = [...conns, "late"].filter((c) => (h.last(c, "phase")!.task as { text?: string }).text === "a penguin juggling");
    expect(drawers).toHaveLength(1);
    expect(drawers[0]).not.toBe("late");
  });

  it("restores from persisted state mid-game", () => {
    const { h, conns } = lobbyWith(4);
    h.start("c0");
    playRound(h, conns);
    const restored = Room.restore(JSON.parse(JSON.stringify(h.room.state)));
    expect(restored.state.phase).toBe("draw");
    expect(restored.nextAlarm()).toBe(h.room.nextAlarm());
  });
});

describe("reveal and voting", () => {
  /** One generation: every story is prompt → drawing → guess (3 steps). */
  function playToReveal(n = 4, voting: "both" | "none" | "reactions" | "favourite" = "both", text = (r: number) => `thing ${r}`) {
    const { h, conns } = lobbyWith(n, 11);
    h.send("c0", { type: "updateSettings", settings: { generations: 1, voting } });
    h.start("c0");
    for (let r = 0; r < 3; r++) playRound(h, conns, () => text(r));
    return { h, conns };
  }

  it("sends each story without authorship, then unmasks it", () => {
    const { h, conns } = playToReveal();
    expect(h.state.phase).toBe("reveal");
    const story = h.last("c1", "story")!;
    expect(story.steps).toHaveLength(3);
    expect(JSON.stringify(story)).not.toMatch(/author|p\d/);
    // Only the host and the originator may pace.
    const pacers = conns.filter((c) => h.last(c, "story")!.canAdvance);
    expect(pacers.length).toBeGreaterThanOrEqual(1);
    expect(pacers.length).toBeLessThanOrEqual(2);
    const notPacer = conns.find((c) => !h.last(c, "story")!.canAdvance)!;
    h.send(notPacer, { type: "advanceReveal" });
    expect(h.last(notPacer, "error")!.code).toBe("notAllowed");
    for (let i = 0; i < 3; i++) h.advance("c0");
    expect(h.state.phase).toBe("unmask");
    expect(h.messages("c1", "unmask")).toHaveLength(0);
  });

  it("discards mock votes but counts them in progress", () => {
    const { h, conns } = playToReveal(4, "both", (r) => ["a dog", "", "two cats", ""][r]!);
    for (let i = 0; i < 3; i++) h.advance("c0");
    const story = h.last("c0", "story")!;
    const game = h.state.game!;
    const authorOf = (stepId: string) => game.chains.flatMap((c) => c.steps).find((s) => s.id === stepId)!.author;
    // c0 votes thumbs up on every step, including its own.
    h.send("c0", { type: "storyVotes", story: 0, votes: story.steps.map((s) => ({ step: s.id, reaction: "up" as const })) });
    expect(h.last("c1", "progress")).toMatchObject({ done: 1, total: 4 });
    for (const c of conns.slice(1)) h.send(c, { type: "storyVotes", story: 0, votes: [] });
    const unmask = h.last("c2", "unmask")!;
    const me = h.ids.get("c0")!;
    const ownSteps = story.steps.filter((s) => authorOf(s.id) === me).length;
    const counted = unmask.reactions.reduce((n, r) => n + r.up, 0);
    expect(counted).toBe(story.steps.length - ownSteps);
    expect(unmask.authors.every((a) => a.player !== null)).toBe(true);
    expect(game.votes.every((v) => authorOf(v.step) !== v.voter)).toBe(true);
  });

  it("closes vote collection at the deadline if a device never answers", () => {
    const { h } = playToReveal();
    for (let i = 0; i < 3; i++) h.advance("c0");
    h.runToAlarm();
    expect(h.last("c0", "unmask")).toBeDefined();
  });

  it("runs the favourite vote and scores it; own steps can't be picked", () => {
    const { h, conns } = playToReveal(3, "favourite");
    const game = h.state.game!;
    for (let s = 0; s < game.reveal!.order.length; s++) {
      for (let i = 0; i < 3; i++) h.advance("c0");
      h.advance("c0"); // past unmask
    }
    expect(h.state.phase).toBe("favourite");
    const steps = game.chains.flatMap((c) => c.steps);
    const mine = steps.find((s) => s.author === h.ids.get("c1"))!;
    h.send("c1", { type: "favouriteVote", step: mine.id });
    expect(h.last("c1", "error")!.code).toBe("notAllowed");
    const target = steps.find((s) => s.author === h.ids.get("c2"))!;
    for (const c of conns) {
      const pick = c === "c2" ? steps.find((s) => s.author === h.ids.get("c0"))! : target;
      h.send(c, { type: "favouriteVote", step: pick.id });
    }
    expect(h.state.phase).toBe("results");
    const results = h.last("c0", "results")!;
    expect(results.awards.find((a) => a.award === "crowdFavourite")!.players).toEqual([h.ids.get("c2")]);
  });

  it("voting 'none' is played for laughs: no points, no awards", () => {
    const { h } = playToReveal(3, "none");
    for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) h.advance("c0");
    expect(h.state.phase).toBe("results");
    const results = h.last("c0", "results")!;
    expect(results.scores.every((s) => s.points === 0)).toBe(true);
    expect(results.awards).toHaveLength(0);
  });

  /** Reveals story 0 to its last step and returns its steps with their authors' connections. */
  function toVotes(text = (r: number) => `thing ${r}`) {
    const { h, conns } = playToReveal(4, "reactions", text);
    for (let i = 0; i < 3; i++) h.advance("c0");
    const story = h.last("c0", "story")!;
    const all = h.state.game!.chains.flatMap((c) => c.steps);
    const connOf = (stepId: string) => conns.find((c) => h.ids.get(c) === all.find((st) => st.id === stepId)!.author)!;
    const [prompt, drawing, guess] = story.steps as [typeof story.steps[0], typeof story.steps[0], typeof story.steps[0]];
    return { h, conns, story, prompt, drawing, guess, connOf };
  }
  const pointsOf = (h: Harness, conn: string) => h.last("c0", "unmask")!.points.find((p) => p.player === h.ids.get(conn))?.points ?? 0;

  it("thumbs: +1 up, −1 down, one thumb per voter per step, none on your own", () => {
    const { h, conns, drawing, connOf } = toVotes();
    const artist = connOf(drawing.id);
    const others = conns.filter((c) => c !== artist);
    h.send(others[0]!, { type: "storyVotes", story: 0, votes: [{ step: drawing.id, reaction: "up" }, { step: drawing.id, reaction: "down" }] });
    h.send(others[1]!, { type: "storyVotes", story: 0, votes: [{ step: drawing.id, reaction: "up" }] });
    h.send(others[2]!, { type: "storyVotes", story: 0, votes: [{ step: drawing.id, reaction: "down" }] });
    h.send(artist, { type: "storyVotes", story: 0, votes: [{ step: drawing.id, reaction: "up" }] });
    const r = h.last("c0", "unmask")!.reactions.find((x) => x.step === drawing.id)!;
    expect(r).toMatchObject({ up: 2, down: 1 });
    expect(pointsOf(h, artist)).toBe(1);
  });

  it("a guess is a match when most of the other voters say so: both drawer and guesser score", () => {
    const { h, conns, guess, drawing, connOf } = toVotes();
    const guesser = connOf(guess.id);
    const drawer = connOf(drawing.id);
    const judges = conns.filter((c) => c !== guesser && c !== drawer);
    expect(judges).toHaveLength(2);
    for (const c of conns) h.send(c, { type: "storyVotes", story: 0, votes: judges.includes(c) || c === drawer ? [{ step: guess.id, reaction: "match" }] : [] });
    const r = h.last("c0", "unmask")!.reactions.find((x) => x.step === guess.id)!;
    expect(r.matched).toBe(true);
    expect(r.match).toBe(2); // the drawer's own match vote is a mock vote
    expect(pointsOf(h, guesser)).toBe(2);
    expect(pointsOf(h, drawer)).toBe(2);
  });

  it("half the judges is not enough for a match, and only a guess after a drawing can match", () => {
    const { h, conns, guess, drawing, prompt, connOf } = toVotes();
    const judges = conns.filter((c) => c !== connOf(guess.id) && c !== connOf(drawing.id));
    for (const c of conns) {
      const votes = c === judges[0] ? [{ step: guess.id, reaction: "match" as const }, { step: prompt.id, reaction: "match" as const }, { step: drawing.id, reaction: "match" as const }] : [];
      h.send(c, { type: "storyVotes", story: 0, votes });
    }
    const unmask = h.last("c0", "unmask")!;
    expect(unmask.reactions.every((x) => !x.matched)).toBe(true);
    expect(unmask.reactions.find((x) => x.step === prompt.id)!.match).toBe(0);
    expect(unmask.points.every((p) => p.points === 0)).toBe(true);
  });

  it("scores run all game and the awards follow the votes", () => {
    const { h, conns, guess, drawing, connOf } = toVotes();
    const judges = conns.filter((c) => c !== connOf(guess.id) && c !== connOf(drawing.id));
    for (const c of conns) h.send(c, { type: "storyVotes", story: 0, votes: judges.includes(c) ? [{ step: guess.id, reaction: "match" }, { step: guess.id, reaction: "up" }] : [] });
    // Play out the remaining stories without votes.
    for (let guard = 0; guard < 100 && h.state.phase !== "results"; guard++) {
      if (h.state.phase === "unmask" && h.state.game!.reveal!.collecting) h.runToAlarm();
      else h.advance("c0");
    }
    const results = h.last("c0", "results")!;
    const score = (c: string) => results.scores.find((s) => s.player === h.ids.get(c))!.points;
    expect(score(connOf(guess.id))).toBe(2 + 2);
    expect(score(connOf(drawing.id))).toBe(2);
    expect(results.awards.find((a) => a.award === "bestGuesser")!.players).toEqual([h.ids.get(connOf(guess.id))]);
    expect(results.awards.find((a) => a.award === "bestArtist")!.players).toEqual([h.ids.get(connOf(drawing.id))]);
    expect(results.awards.find((a) => a.award === "mostLiked")!.count).toBe(2);
  });

  it("play again returns everyone to the lobby and forgets selfies", () => {
    const { h } = playToReveal(3, "none");
    h.state.players[0]!.avatar = { kind: "selfie", dataUrl: "data:image/jpeg;base64,AAAA" };
    for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) h.advance("c0");
    h.send("c0", { type: "playAgain" });
    expect(h.state.phase).toBe("lobby");
    expect(h.state.game).toBeNull();
    expect(h.state.players[0]!.avatar).toEqual({ kind: "none" });
  });
});

describe("coming back", () => {
  it("a player who left by mistake returns with their token: same seat, score kept, back in at the next guessing round", () => {
    const { h, conns } = lobbyWith(4, 21);
    h.send("c0", { type: "updateSettings", settings: { generations: 3 } });
    h.start("c0");
    playRound(h, conns); // prompts
    const id = h.ids.get("c3")!;
    const tok = h.tokens.get("c3")!;
    h.state.game!.scores[id] = 7;
    h.send("c3", { type: "leave" });
    expect(h.state.players.find((p) => p.id === id)!.status).toBe("left");
    playRound(h, conns.slice(0, 3)); // draw
    h.send("back", { type: "join", role: "player", token: tok });
    expect(h.last("back", "welcome")!.you).toBe(id);
    expect(h.state.players.find((p) => p.id === id)).toMatchObject({ status: "waiting", connected: true });
    expect(h.state.players.filter((p) => p.name === "Player3")).toHaveLength(1);
    // The guessing round is open now; they re-enter at the next one (round 4) by writing a prompt.
    playRound(h, conns.slice(0, 3)); // guess (round 2)
    playRound(h, conns.slice(0, 3)); // draw (round 3)
    expect(h.state.phase).toBe("guess");
    expect(h.last("back", "phase")!.task!.kind).toBe("prompt");
    expect(h.state.players.find((p) => p.id === id)!.status).toBe("playing");
    expect(h.state.game!.scores[id]).toBe(7);
  });

  it("on another device, the same name takes back an offline seat", () => {
    const { h } = lobbyWith(3, 22);
    h.start("c0");
    const id = h.ids.get("c2")!;
    h.close("c2");
    h.send("phone2", { type: "join", role: "player", name: "  player2 " });
    expect(h.last("phone2", "welcome")!.you).toBe(id);
    expect(h.state.players).toHaveLength(3);
  });

  it("the same name never takes a seat that is online, and a removed player can't come back by name", () => {
    const { h } = lobbyWith(3, 23);
    h.send("x", { type: "join", role: "player", name: "Player1" });
    expect(h.state.players.map((p) => p.name)).toContain("Player1 2");
    h.send("c0", { type: "kick", player: h.ids.get("c2")! });
    h.start("c0");
    h.send("y", { type: "join", role: "player", name: "Player2" });
    expect(h.last("y", "welcome")!.you).not.toBe(h.ids.get("c2"));
  });

  it("returning during the reveal: straight back in, and their votes count", () => {
    const { h, conns } = lobbyWith(3, 24);
    h.send("c0", { type: "updateSettings", settings: { generations: 1 } });
    h.start("c0");
    for (let r = 0; r < 3; r++) playRound(h, conns);
    expect(h.state.phase).toBe("reveal");
    const tok = h.tokens.get("c1")!;
    h.send("c1", { type: "leave" });
    h.send("again", { type: "join", role: "player", token: tok });
    expect(h.state.players.find((p) => p.id === h.ids.get("c1"))!.status).toBe("playing");
    expect(h.last("again", "story")).toBeDefined();
  });
});


describe("the big screen hosts", () => {
  function withScreen(players = 3) {
    const h = new Harness(31);
    h.send("tv", { type: "join", role: "display" });
    const conns = Array.from({ length: players }, (_, i) => `c${i}`);
    conns.forEach((c, i) => h.join(c, `Player${i}`));
    return { h, conns };
  }

  it("a screen that joins first hosts, beside the first phone, which holds the crown; other phones don't host", () => {
    const { h } = withScreen();
    const welcome = h.last("tv", "welcome")!;
    expect(welcome.screen).toBeTruthy();
    expect(h.state.hostScreen).toBe(welcome.screen);
    expect(h.state.hostId).toBe(h.ids.get("c0"));
    expect(h.last("c0", "roomUpdate")!.hostScreen).toBe(welcome.screen);
    h.send("c1", { type: "startGame" });
    expect(h.last("c1", "error")!.code).toBe("notHost");
  });

  it("the host's phone moves things on too, and the crown can be handed on", () => {
    const { h } = withScreen();
    h.send("tv", { type: "makeHost", player: h.ids.get("c1")! });
    expect(h.state.hostId).toBe(h.ids.get("c1"));
    h.send("c1", { type: "updateSettings", settings: { generations: 1 } });
    expect(h.state.settings.generations).toBe(1);
    h.send("c0", { type: "makeHost", player: h.ids.get("c0")! });
    expect(h.last("c0", "error")!.code).toBe("notHost");
  });

  it("the big screen hands the crown on in the middle of a game", () => {
    const { h } = withScreen();
    h.start("tv");
    expect(h.state.phase).toBe("prompts");
    h.send("tv", { type: "makeHost", player: h.ids.get("c2")! });
    expect(h.last("c1", "roomUpdate")!.hostId).toBe(h.ids.get("c2"));
    expect(h.state.phase).toBe("prompts");
    h.send("c0", { type: "endGame" });
    expect(h.last("c0", "error")!.code).toBe("notHost");
    h.send("c2", { type: "endGame" });
    expect(h.state.phase).toBe("lobby");
  });

  it("the host ends a game mid-way and everyone is back in the lobby", () => {
    const { h } = withScreen();
    h.send("tv", { type: "endGame" });
    expect(h.last("tv", "error")!.code).toBe("wrongPhase");
    h.start("tv");
    expect(h.state.phase).toBe("prompts");
    h.send("c2", { type: "endGame" });
    expect(h.last("c2", "error")!.code).toBe("notHost");
    h.send("c0", { type: "endGame" });
    expect(h.state.phase).toBe("lobby");
    expect(h.state.game).toBeNull();
    expect(h.state.gameId).toBeNull();
  });

  it("the screen changes settings, adds bots, removes players and starts", () => {
    const { h } = withScreen();
    h.send("tv", { type: "updateSettings", settings: { generations: 2 } });
    expect(h.state.settings.generations).toBe(2);
    h.send("tv", { type: "addBot" });
    expect(h.state.players.filter((p) => p.bot)).toHaveLength(1);
    h.send("tv", { type: "kick", player: h.ids.get("c2")! });
    expect(h.closed.has("c2")).toBe(true);
    h.start("tv");
    expect(h.state.phase).toBe("prompts");
  });

  it("a screen that joins later hosts beside the phone that hosted", () => {
    const { h } = lobbyWith(3, 32);
    expect(h.state.hostId).toBe(h.ids.get("c0"));
    h.send("tv", { type: "join", role: "display" });
    expect(h.state.hostScreen).toBe(h.last("tv", "welcome")!.screen);
    expect(h.state.hostId).toBe(h.ids.get("c0"));
  });

  it("paces the reveal: its story messages say it may advance", () => {
    const { h, conns } = withScreen();
    h.send("tv", { type: "updateSettings", settings: { generations: 1 } });
    h.start("tv");
    for (let r = 0; r < 3; r++) playRound(h, conns);
    expect(h.last("tv", "story")!.canAdvance).toBe(true);
    for (let i = 0; i < 3; i++) h.advance("tv");
    expect(h.state.phase).toBe("unmask");
  });

  it("a refresh keeps the role (token); a screen gone for good hands it to another screen, then to a person", () => {
    const { h } = withScreen();
    const first = h.last("tv", "welcome")!;
    h.close("tv");
    h.send("tv2", { type: "join", role: "display", token: first.token! });
    expect(h.last("tv2", "welcome")!.screen).toBe(first.screen);
    expect(h.state.hostScreen).toBe(first.screen);
    // A second screen joins as a viewer; the first goes away for good.
    h.send("tv3", { type: "join", role: "display" });
    const second = h.last("tv3", "welcome")!.screen;
    expect(h.state.hostScreen).toBe(first.screen);
    h.close("tv2");
    h.tick(5000);
    expect(h.state.hostScreen).toBe(first.screen); // still within the grace period
    h.tick(10_000);
    expect(h.state.hostScreen).toBe(second);
    h.close("tv3");
    h.tick(20_000);
    expect(h.state.hostScreen).toBeNull();
    expect(h.state.hostId).toBe(h.ids.get("c0"));
  });

  it("a screen that rejoins mid-reveal gets the story in progress", () => {
    const { h, conns } = withScreen();
    const tok = h.last("tv", "welcome")!.token!;
    h.send("tv", { type: "updateSettings", settings: { generations: 1 } });
    h.start("tv");
    for (let r = 0; r < 3; r++) playRound(h, conns);
    h.advance("tv");
    h.close("tv");
    h.send("tv-again", { type: "join", role: "display", token: tok });
    expect(h.last("tv-again", "story")).toBeDefined();
    expect(h.last("tv-again", "revealStep")!.step).toBe(1);
  });
});

describe("reveal pacing", () => {
  it("each step, and each unmask, shows at least 5 seconds before the host can move on", () => {
    const h = new Harness(41);
    const conns = ["a", "b", "c"];
    conns.forEach((c) => h.join(c));
    h.send("a", { type: "updateSettings", settings: { generations: 1, voting: "none" } });
    h.start("a");
    for (let r = 0; r < 3; r++) playRound(h, conns);
    expect(h.state.phase).toBe("reveal");
    h.send("a", { type: "advanceReveal" });
    expect(h.last("a", "error")!.message).toMatch(/moment/);
    expect(h.state.game!.reveal!.step).toBe(0);
    // The first step starts 1.5 s after the story is sent, then must show for 5 s.
    h.tick(6000);
    h.send("a", { type: "advanceReveal" });
    expect(h.state.game!.reveal!.step).toBe(0);
    h.tick(600);
    h.send("a", { type: "advanceReveal" });
    expect(h.state.game!.reveal!.step).toBe(1);
    h.advance("a");
    h.advance("a"); // past the last step: authors shown
    expect(h.state.phase).toBe("unmask");
    const unmask = h.last("a", "unmask")!;
    expect(unmask.at).toBe(h.now);
    h.send("a", { type: "advanceReveal" });
    expect(h.state.game!.reveal!.story).toBe(0);
    h.advance("a");
    expect(h.state.game!.reveal!.story).toBe(1);
  });
});


describe("setup, between picking a game and playing it", () => {
  it("going on with the picked game waits for the host to start it", () => {
    const { h } = lobbyWith(3);
    h.send("c0", { type: "pickGame", game: "map" });
    h.send("c0", { type: "startGame" });
    expect(h.state.phase).toBe("setup");
    expect(h.last("c2", "phase")).toMatchObject({ phase: "setup", game: "map", deadline: null });
    expect(h.state.map ?? null).toBeNull();
    // Options are the host's to set, here as in the lobby.
    h.send("c1", { type: "updateSettings", settings: { mapRounds: 4 } });
    expect(h.last("c1", "error")).toMatchObject({ code: "notHost" });
    h.send("c0", { type: "updateSettings", settings: { mapRounds: 4, mapSpeedBonus: false } });
    expect(h.last("c2", "roomUpdate")!.settings).toMatchObject({ mapRounds: 4, mapSpeedBonus: false });
    h.send("c1", { type: "beginGame" });
    expect(h.last("c1", "error")).toMatchObject({ code: "notHost" });
    expect(h.state.phase).toBe("setup");
    h.send("c0", { type: "beginGame" });
    expect(h.state.phase).toBe("mapGuess");
    expect(h.state.map).toMatchObject({ speedBonus: false });
    expect(h.state.map!.deck).toHaveLength(4);
  });

  it("the host can go back to the games, and the pick stands", () => {
    const { h } = lobbyWith(3);
    h.send("c0", { type: "pickGame", game: "bluff" });
    h.send("c0", { type: "startGame" });
    h.send("c1", { type: "backToGames" });
    expect(h.state.phase).toBe("setup");
    h.send("c0", { type: "backToGames" });
    expect(h.state.phase).toBe("lobby");
    expect(h.last("c1", "phase")).toMatchObject({ phase: "lobby", game: null });
    expect(h.state.pick).toBe("bluff");
    h.send("c0", { type: "beginGame" });
    expect(h.last("c0", "error")).toMatchObject({ code: "wrongPhase" });
  });

  it("someone who joins or leaves during setup is in or out of the game, and too few can't start", () => {
    const { h } = lobbyWith(3);
    h.send("c0", { type: "pickGame", game: "bluff" });
    h.send("c0", { type: "startGame" });
    h.join("late", "Late");
    expect(h.state.players.find((p) => p.name === "Late")!.status).toBe("playing");
    h.send("late", { type: "leave" });
    h.send("c2", { type: "leave" });
    expect(h.state.players.map((p) => p.name)).toEqual(["Player0", "Player1"]);
    h.send("c0", { type: "beginGame" });
    expect(h.last("c0", "error")).toMatchObject({ code: "tooFewPlayers" });
    expect(h.state.phase).toBe("setup");
  });
});

describe("changing a name", () => {
  it("renames a player before a game, keeping names apart", () => {
    const { h } = lobbyWith(3);
    h.send("c1", { type: "rename", name: "  Kev  " });
    expect(h.last("c0", "roomUpdate")!.players.map((p) => p.name)).toEqual(["Player0", "Kev", "Player2"]);
    h.send("c2", { type: "rename", name: "kev" });
    expect(h.state.players.map((p) => p.name)).toEqual(["Player0", "Kev", "kev 2"]);
    // Keeping your own name is not a clash with yourself.
    h.send("c1", { type: "rename", name: "Kev" });
    expect(h.state.players[1]!.name).toBe("Kev");
    // The seat is the same one: score, host role and token are untouched.
    expect(h.state.hostId).toBe(h.ids.get("c0"));
  });

  it("is closed once a game is running", () => {
    const { h } = lobbyWith(3);
    h.start("c0");
    h.send("c1", { type: "rename", name: "Kev" });
    expect(h.last("c1", "error")).toMatchObject({ code: "wrongPhase" });
    expect(h.state.players[1]!.name).toBe("Player1");
  });
});

describe("player colours", () => {
  it("gives each player and bot a different colour, and lets them pick any colour nobody else has", () => {
    const { h } = lobbyWith(3);
    h.send("c0", { type: "addBot" });
    expect(h.state.players.map((p) => p.colour)).toEqual([0, 1, 2, 3]);
    expect(h.last("c0", "roomUpdate")!.players.map((p) => p.colour)).toEqual([0, 1, 2, 3]);
    h.send("c1", { type: "setColour", colour: 12 });
    expect(h.state.players[1]!.colour).toBe(12);
    // Taken by someone else: refused.
    h.send("c2", { type: "setColour", colour: 12 });
    expect(h.last("c2", "error")).toMatchObject({ code: "notAllowed" });
    expect(h.state.players[2]!.colour).toBe(2);
    // Their old colour is free again, for the next to join.
    h.join("late");
    expect(h.state.players.at(-1)!.colour).toBe(1);
  });

  it("frees a colour when its player leaves, and keeps colours for every game in the room", () => {
    const { h } = lobbyWith(4);
    h.send("c2", { type: "setColour", colour: 20 });
    h.send("c1", { type: "leave" });
    const colourOf = (n: string) => h.state.players.find((p) => p.id === h.ids.get(n))!.colour;
    h.send("c0", { type: "setColour", colour: 1 });
    expect(colourOf("c0")).toBe(1);
    h.start("c0");
    h.send("c2", { type: "setColour", colour: 5 });
    expect(h.last("c2", "error")).toMatchObject({ code: "wrongPhase" });
    expect(colourOf("c2")).toBe(20);
  });
});

describe("modes: the players vote, the host decides", () => {
  function setup(game: "map" | "imposter" | "telephone"): Harness {
    const { h } = lobbyWith(4);
    h.send("c0", { type: "pickGame", game });
    h.send("c0", { type: "startGame" });
    return h;
  }
  const votes = (h: Harness, conn = "c3") => h.last(conn, "roomUpdate")!.modeVotes;

  it("counts each player's vote on a mode, lets them change it or take it back", () => {
    const h = setup("map");
    h.send("c1", { type: "voteMode", key: "mapSpeedBonus", value: false });
    h.send("c2", { type: "voteMode", key: "mapSpeedBonus", value: false });
    h.send("c3", { type: "voteMode", key: "mapSpeedBonus", value: true });
    expect(votes(h)).toEqual([
      { key: "mapSpeedBonus", value: true, players: [h.ids.get("c3")] },
      { key: "mapSpeedBonus", value: false, players: [h.ids.get("c1"), h.ids.get("c2")] },
    ]);
    // A vote changes nothing by itself.
    expect(h.state.settings.mapSpeedBonus).toBe(true);
    h.send("c3", { type: "voteMode", key: "mapSpeedBonus", value: false });
    h.send("c2", { type: "voteMode", key: "mapSpeedBonus", value: null });
    expect(votes(h)).toEqual([{ key: "mapSpeedBonus", value: false, players: [h.ids.get("c1"), h.ids.get("c3")] }]);
  });

  it("refuses a vote on another game's mode, a value that isn't a choice, and any vote outside setup", () => {
    const h = setup("map");
    h.send("c1", { type: "voteMode", key: "tilesScrabble", value: true });
    expect(h.last("c1", "error")).toMatchObject({ code: "wrongPhase" });
    h.send("c1", { type: "voteMode", key: "mapSpeedBonus", value: "fast" });
    expect(h.last("c1", "error")).toMatchObject({ code: "badMessage" });
    h.send("c0", { type: "backToGames" });
    h.send("c1", { type: "voteMode", key: "mapSpeedBonus", value: false });
    expect(h.last("c1", "error")).toMatchObject({ code: "wrongPhase" });
    expect(votes(h)).toEqual([]);
  });

  it("the host can take the room's picks: the leader wins, a shared lead changes nothing", () => {
    const h = setup("telephone");
    h.send("c1", { type: "voteMode", key: "voting", value: "none" });
    h.send("c2", { type: "voteMode", key: "voting", value: "none" });
    h.send("c3", { type: "voteMode", key: "voting", value: "both" });
    h.send("c1", { type: "voteMode", key: "promptSource", value: "packs" });
    h.send("c2", { type: "voteMode", key: "promptSource", value: "players" });
    h.send("c1", { type: "applyModeVotes" });
    expect(h.last("c1", "error")).toMatchObject({ code: "notHost" });
    h.send("c0", { type: "applyModeVotes" });
    expect(h.state.settings).toMatchObject({ voting: "none", promptSource: "mix" });
    // The votes stay on show until the game starts or the room goes back to the games.
    expect(votes(h).length).toBe(4);
    h.send("c0", { type: "beginGame" });
    expect(h.last("c3", "roomUpdate")!.modeVotes).toEqual([]);
  });

  it("drops the votes of someone who leaves", () => {
    const h = setup("map");
    h.send("c1", { type: "voteMode", key: "mapSpeedBonus", value: false });
    h.send("c1", { type: "leave" });
    expect(votes(h)).toEqual([]);
  });

  it("starts the game with clashing modes switched off, and gives the host's choice back afterwards", () => {
    const h = setup("imposter");
    // The guess is on by default, but it needs a word grid: without one the game plays with it off.
    expect(h.state.settings).toMatchObject({ imposterSource: "players", imposterGuess: true });
    h.send("c0", { type: "beginGame" });
    expect(h.state.phase).toBe("imposterWords");
    expect(h.last("c1", "roomUpdate")!.settings.imposterGuess).toBe(false);
    h.state.phase = "results";
    h.send("c0", { type: "playAgain" });
    expect(h.state.phase).toBe("lobby");
    expect(h.last("c1", "roomUpdate")!.settings.imposterGuess).toBe(true);
  });
});
