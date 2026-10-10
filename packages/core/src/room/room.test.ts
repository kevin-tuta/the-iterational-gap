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
    h.send("a", { type: "startGame" });
    expect(h.last("a", "error")!.code).toBe("tooFewPlayers");
    h.join("c");
    h.send("a", { type: "startGame" });
    expect(h.state.phase).toBe("prompts");
  });

  it("rejects malformed and old-version messages without crashing", () => {
    const h = new Harness();
    h.raw("x", "{nope");
    expect(h.last("x", "error")!.code).toBe("badMessage");
    h.raw("x", JSON.stringify({ v: 0, type: "join", role: "player", name: "A" }));
    expect(h.last("x", "error")!.code).toBe("version");
    h.send("x", { type: "startGame" });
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

  it("players join with an avatar and can change it; everyone sees the change", () => {
    const h = new Harness();
    h.send("c0", { type: "join", role: "player", name: "Ann", avatar: { kind: "preset", id: "fox" } });
    h.join("c1", "Ben");
    h.send("tv", { type: "join", role: "display" });
    expect(h.state.players[0]!.avatar).toEqual({ kind: "preset", id: "fox" });
    h.clear();
    h.send("c1", { type: "setAvatar", avatar: { kind: "drawn", drawing: doodle } });
    expect(h.state.players[1]!.avatar).toEqual({ kind: "drawn", drawing: doodle });
    for (const c of ["c0", "c1", "tv"]) expect(h.last(c, "roomUpdate")!.players[1]!.avatar.kind).toBe("drawn");
  });

  it("avatar changes are throttled, and only players have one", () => {
    const h = new Harness();
    h.join("c0", "Ann");
    h.send("tv", { type: "join", role: "display" });
    h.send("c0", { type: "setAvatar", avatar: { kind: "preset", id: "cat" } });
    h.send("c0", { type: "setAvatar", avatar: { kind: "preset", id: "dog" } });
    expect(h.last("c0", "error")!.code).toBe("rateLimited");
    expect(h.state.players[0]!.avatar).toEqual({ kind: "preset", id: "cat" });
    h.now += 1000;
    h.send("c0", { type: "setAvatar", avatar: { kind: "preset", id: "dog" } });
    expect(h.state.players[0]!.avatar).toEqual({ kind: "preset", id: "dog" });
    h.send("tv", { type: "setAvatar", avatar: { kind: "preset", id: "cat" } });
    expect(h.last("tv", "error")!.code).toBe("notAllowed");
  });

  it("a returning player keeps the avatar they had", () => {
    const h = new Harness();
    h.send("c0", { type: "join", role: "player", name: "Ann", avatar: { kind: "preset", id: "owl" } });
    const tok = h.tokens.get("c0")!;
    h.close("c0");
    h.send("c0b", { type: "join", role: "player", name: "Ann", token: tok });
    expect(h.state.players[0]!.avatar).toEqual({ kind: "preset", id: "owl" });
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
    h.send("c0", { type: "startGame" });
    playRound(h, conns);
    expect(h.state.phase).toBe("draw");
    const texts = conns.map((c) => (h.last(c, "phase")!.task as { kind: "draw"; text: string }).text);
    expect(new Set(texts).size).toBe(4);
    conns.forEach((c, i) => expect(texts[i]).not.toBe(`thing from ${c}`));
  });

  it("ends a round early when everyone has submitted", () => {
    const { h, conns } = lobbyWith(3);
    h.send("c0", { type: "startGame" });
    const deadline = h.state.deadline!;
    playRound(h, conns);
    expect(h.now).toBeLessThan(deadline);
    expect(h.state.phase).toBe("draw");
  });

  it("auto-submits at the deadline (after the grace period), blank included", () => {
    const { h, conns } = lobbyWith(3);
    h.send("c0", { type: "startGame" });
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
    h.send("c0", { type: "startGame" });
    expect(h.state.phase).toBe("draw");
    expect(h.state.game!.chains.every((c) => c.steps[0]!.curated)).toBe(true);
  });

  it("mix mode lets a player ask for a surprise prompt", () => {
    const { h } = lobbyWith(3);
    h.send("c0", { type: "startGame" });
    h.send("c1", { type: "submitPrompt", round: 0, text: "", surprise: true });
    const st = h.state.game!.chains.flatMap((c) => c.steps).find((s) => s.author === h.ids.get("c1"))!;
    expect(st.curated).toBe(true);
    expect(st.text!.length).toBeGreaterThan(3);
  });

  it("refuses work for the wrong round or someone else's task", () => {
    const { h } = lobbyWith(3);
    h.send("c0", { type: "startGame" });
    h.send("c1", { type: "submitDrawing", round: 0, drawing: doodle });
    expect(h.last("c1", "error")!.code).toBe("wrongPhase");
    h.send("c1", { type: "submitGuess", round: 5, text: "x" });
    expect(h.last("c1", "error")).toBeDefined();
  });

  it("a player who leaves mid-round is skipped and the schedule regenerates", () => {
    const { h, conns } = lobbyWith(6, 3);
    h.send("c0", { type: "updateSettings", settings: { generations: 6 } });
    h.send("c0", { type: "startGame" });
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
    h.send("c0", { type: "updateSettings", settings: { generations: 5 } });
    h.send("c0", { type: "startGame" });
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

  it("a player dropped for missing rounds comes back as themselves and re-enters like a late joiner", () => {
    const { h, conns } = lobbyWith(7, 4);
    h.send("c0", { type: "updateSettings", settings: { generations: 7 } });
    h.send("c0", { type: "startGame" });
    expect(h.state.game!.totalRounds).toBe(7);
    const id = h.ids.get("c6")!;
    const tok = h.tokens.get("c6")!;
    h.close("c6"); // phone dies
    const others = conns.slice(0, 6);
    const finishRound = (): void => {
      const round = h.state.game!.round;
      playRound(h, others);
      while (h.state.game!.round === round && h.room.nextAlarm() !== null) h.runToAlarm();
    };
    finishRound(); // prompts: missed 1
    expect(h.state.players.find((p) => p.id === id)!.status).toBe("playing");
    finishRound(); // draw: missed 2, counted as gone
    const gone = h.state.players.find((p) => p.id === id)!;
    expect(gone.status).toBe("left");
    expect(h.state.game!.active).not.toContain(id);
    h.state.game!.scores[id] = 7; // stand-in for points earned before the drop

    // Back, with the token the phone remembered: same seat, no new player.
    h.send("c6b", { type: "join", role: "player", name: "Player6", token: tok });
    expect(h.last("c6b", "welcome")!.you).toBe(id);
    expect(h.state.players).toHaveLength(7);
    const back = h.state.players.find((p) => p.id === id)!;
    expect(back.status).toBe("waiting");
    expect(back.name).toBe("Player6");
    expect(back.connected).toBe(true);
    expect(h.state.game!.pendingJoin).toContain(id);

    // We are in a guessing round already, so they enter at the next one.
    expect(h.state.phase).toBe("guess");
    expect(h.last("c6b", "phase")!.task).toEqual({ kind: "wait", reason: "lateJoin" });
    finishRound(); // guess
    finishRound(); // draw → next guess: they enter
    expect(h.state.phase).toBe("guess");
    expect(h.state.players.find((p) => p.id === id)!.status).toBe("playing");
    expect(h.state.game!.active).toContain(id);
    expect(h.last("c6b", "phase")!.task!.kind).toBe("prompt");
    expect(h.state.game!.scores[id]).toBe(7);
  });

  it("a player who left mid-game can come back as themselves", () => {
    const { h, conns } = lobbyWith(4);
    h.send("c0", { type: "startGame" });
    playRound(h, conns);
    const id = h.ids.get("c3")!;
    const tok = h.tokens.get("c3")!;
    h.send("c3", { type: "leave" });
    expect(h.state.players.find((p) => p.id === id)!.status).toBe("left");
    h.send("c3b", { type: "join", role: "player", name: "Someone", token: tok });
    expect(h.last("c3b", "welcome")!.you).toBe(id);
    expect(h.state.players.find((p) => p.id === id)!.name).toBe("Player3");
    expect(h.state.players).toHaveLength(4);
  });

  it("a returning player whose name was taken meanwhile gets a unique one", () => {
    const { h, conns } = lobbyWith(4);
    h.send("c0", { type: "startGame" });
    playRound(h, conns);
    const tok = h.tokens.get("c3")!;
    h.send("c3", { type: "leave" });
    h.join("new", "Player3");
    h.send("c3b", { type: "join", role: "player", token: tok });
    const names = h.state.players.filter((p) => p.status !== "left").map((p) => p.name);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
  });

  it("a big screen or phone that reconnects mid-round gets the round's progress at once", () => {
    const { h } = lobbyWith(3);
    h.send("tv", { type: "join", role: "display" });
    h.send("c0", { type: "startGame" });
    h.send("c1", { type: "submitPrompt", round: 0, text: "a cat" });
    h.close("tv");
    h.send("tv2", { type: "join", role: "display" });
    expect(h.last("tv2", "progress")).toMatchObject({ done: 1, total: 3 });
    const tok = h.tokens.get("c2")!;
    h.close("c2");
    h.send("c2b", { type: "join", role: "player", token: tok });
    expect(h.last("c2b", "progress")).toMatchObject({ done: 1, total: 3 });
  });

  it("restores from persisted state mid-game", () => {
    const { h, conns } = lobbyWith(4);
    h.send("c0", { type: "startGame" });
    playRound(h, conns);
    const restored = Room.restore(JSON.parse(JSON.stringify(h.room.state)));
    expect(restored.state.phase).toBe("draw");
    expect(restored.nextAlarm()).toBe(h.room.nextAlarm());
  });
});

describe("reveal and voting", () => {
  function playToReveal(n = 4, voting: "both" | "none" | "reactions" | "favourite" = "both", text = (r: number) => `thing ${r}`) {
    const { h, conns } = lobbyWith(n, 11);
    h.send("c0", { type: "updateSettings", settings: { generations: n, voting } });
    h.send("c0", { type: "startGame" });
    for (let r = 0; r < n; r++) playRound(h, conns, () => text(r));
    return { h, conns };
  }

  it("sends each story without authorship, then unmasks it", () => {
    const { h, conns } = playToReveal();
    expect(h.state.phase).toBe("reveal");
    const story = h.last("c1", "story")!;
    expect(story.steps).toHaveLength(4);
    expect(JSON.stringify(story)).not.toMatch(/author|p\d/);
    // Only the host and the originator may pace.
    const pacers = conns.filter((c) => h.last(c, "story")!.canAdvance);
    expect(pacers.length).toBeGreaterThanOrEqual(1);
    expect(pacers.length).toBeLessThanOrEqual(2);
    const notPacer = conns.find((c) => !h.last(c, "story")!.canAdvance)!;
    h.send(notPacer, { type: "advanceReveal" });
    expect(h.last(notPacer, "error")!.code).toBe("notAllowed");
    for (let i = 0; i < 4; i++) h.send("c0", { type: "advanceReveal" });
    expect(h.state.phase).toBe("unmask");
    expect(h.messages("c1", "unmask")).toHaveLength(0);
  });

  it("discards mock votes but counts them in progress", () => {
    const { h, conns } = playToReveal(4, "both", (r) => ["a dog", "", "two cats", ""][r]!);
    for (let i = 0; i < 4; i++) h.send("c0", { type: "advanceReveal" });
    const story = h.last("c0", "story")!;
    const game = h.state.game!;
    const authorOf = (stepId: string) => game.chains.flatMap((c) => c.steps).find((s) => s.id === stepId)!.author;
    // c0 votes "funny" on every step, including its own.
    h.send("c0", { type: "storyVotes", story: 0, votes: story.steps.map((s) => ({ step: s.id, reaction: "funny" as const })) });
    expect(h.last("c1", "progress")).toMatchObject({ done: 1, total: 4 });
    for (const c of conns.slice(1)) h.send(c, { type: "storyVotes", story: 0, votes: [] });
    const unmask = h.last("c2", "unmask")!;
    const me = h.ids.get("c0")!;
    const ownSteps = story.steps.filter((s) => authorOf(s.id) === me).length;
    const counted = unmask.reactions.reduce((n, r) => n + r.funny, 0);
    expect(counted).toBe(story.steps.length - ownSteps);
    expect(unmask.authors.every((a) => a.player !== null)).toBe(true);
    expect(game.votes.every((v) => authorOf(v.step) !== v.voter)).toBe(true);
  });

  it("closes vote collection at the deadline if a device never answers", () => {
    const { h } = playToReveal();
    for (let i = 0; i < 4; i++) h.send("c0", { type: "advanceReveal" });
    h.runToAlarm();
    expect(h.last("c0", "unmask")).toBeDefined();
  });

  it("runs the favourite vote and scores it; own steps can't be picked", () => {
    const { h, conns } = playToReveal(3, "favourite");
    const game = h.state.game!;
    for (let s = 0; s < game.reveal!.order.length; s++) {
      for (let i = 0; i < 3; i++) h.send("c0", { type: "advanceReveal" });
      h.send("c0", { type: "advanceReveal" }); // past unmask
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
    for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) h.send("c0", { type: "advanceReveal" });
    expect(h.state.phase).toBe("results");
    const results = h.last("c0", "results")!;
    expect(results.scores.every((s) => s.points === 0)).toBe(true);
    expect(results.awards).toHaveLength(0);
  });

  it("awards a clean handoff when a drawing leads to a correct guess", () => {
    // Every prompt and guess is the same phrase, so each prompt → drawing → guess is a clean handoff.
    const { h } = playToReveal(4, "reactions", () => "A cat on a skateboard");
    for (let i = 0; i < 4; i++) h.send("c0", { type: "advanceReveal" });
    h.runToAlarm();
    const unmask = h.last("c0", "unmask")!;
    expect(unmask.points.reduce((n, p) => n + p.points, 0)).toBe(2 * 15);
    expect(unmask.points).toHaveLength(2);
  });

  it("play again returns everyone to the lobby and keeps their avatars", () => {
    const { h } = playToReveal(3, "none");
    h.state.players[0]!.avatar = { kind: "preset", id: "owl" };
    for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) h.send("c0", { type: "advanceReveal" });
    h.send("c0", { type: "playAgain" });
    expect(h.state.phase).toBe("lobby");
    expect(h.state.game).toBeNull();
    expect(h.state.players[0]!.avatar).toEqual({ kind: "preset", id: "owl" });
  });
});
