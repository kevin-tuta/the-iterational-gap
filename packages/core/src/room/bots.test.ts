import { checkDrawing, type Drawing } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { createRng } from "../shared/rng.js";
import { Harness } from "../testing/harness.js";
import { botDoodle, botGuess } from "./bots.js";

const doodle: Drawing = { fv: 1, bg: "#ffffff", dur: 500, ops: [{ k: "stroke", id: 0, tool: "pen", color: "#000000", size: 0.01, opacity: 1, pts: [[0.1, 0.1, 0.5, 0], [0.9, 0.9, 0.5, 400]] }] };

function soloWithBots(bots: number, seed = 3, settings: Record<string, unknown> = {}): Harness {
  const h = new Harness(seed);
  h.join("me", "Kevin");
  if (Object.keys(settings).length) h.send("me", { type: "updateSettings", settings });
  for (let i = 0; i < bots; i++) h.send("me", { type: "addBot" });
  return h;
}

/** The one person does whatever their screen asks; bots act on the alarm. Returns when results arrive. */
function playSolo(h: Harness, maxSteps = 2000): boolean {
  for (let i = 0; i < maxSteps; i++) {
    const s = h.state;
    if (s.phase === "results") return true;
    const game = s.game!;
    const phase = h.last("me", "phase");
    const task = phase?.task;
    if ((s.phase === "prompts" || s.phase === "draw" || s.phase === "guess") && game.roundOpen && !game.submitted.includes(h.ids.get("me")!)) {
      const round = game.round;
      if (task?.kind === "prompt") h.send("me", { type: "submitPrompt", round, text: "A cat on a bike" });
      else if (task?.kind === "draw") h.send("me", { type: "submitDrawing", round, drawing: doodle });
      else if (task?.kind === "guess") h.send("me", { type: "submitGuess", round, text: "a cat" });
    } else if (s.phase === "reveal") {
      h.send("me", { type: "advanceReveal" });
    } else if (s.phase === "unmask" && game.reveal?.collecting && !game.votedThisStory.includes(h.ids.get("me")!)) {
      const story = h.last("me", "story")!;
      h.send("me", { type: "storyVotes", story: story.index, votes: [{ step: story.steps[0]!.id, reaction: "up" }] });
    } else if (s.phase === "unmask" && !game.reveal?.collecting) {
      h.send("me", { type: "advanceReveal" });
    } else if (s.phase === "favourite" && !(h.ids.get("me")! in game.favourites)) {
      const mine = h.ids.get("me");
      const pick = game.chains.flatMap((c) => c.steps).find((st) => st.author && st.author !== mine && !st.skipped);
      h.send("me", { type: "favouriteVote", step: pick!.id });
    } else if (h.room.nextAlarm() !== null) {
      h.runToAlarm();
    } else {
      return false;
    }
  }
  return false;
}

describe("testing bots", () => {
  it("only the host adds bots, only in the lobby, and they show as bots", () => {
    const h = new Harness();
    h.join("a");
    h.join("b");
    h.send("b", { type: "addBot" });
    expect(h.last("b", "error")!.code).toBe("notHost");
    h.send("a", { type: "addBot" });
    const update = h.last("a", "roomUpdate")!;
    expect(update.players).toHaveLength(3);
    expect(update.players[2]).toMatchObject({ bot: true, connected: true, status: "playing" });
    expect(update.players[0]!.bot).toBeUndefined();
    h.send("a", { type: "startGame" });
    h.send("a", { type: "addBot" });
    expect(h.last("a", "error")!.code).toBe("wrongPhase");
  });

  it("removeBots clears them from the lobby", () => {
    const h = soloWithBots(3);
    expect(h.state.players).toHaveLength(4);
    h.send("me", { type: "removeBots" });
    expect(h.state.players.map((p) => p.name)).toEqual(["Kevin"]);
  });

  it("gives bots different names", () => {
    const h = soloWithBots(6);
    const names = h.state.players.filter((p) => p.bot).map((p) => p.name);
    expect(new Set(names).size).toBe(6);
  });

  it("one person and three bots play a whole game to the results", () => {
    const h = soloWithBots(3, 3, { voting: "both" });
    h.send("me", { type: "startGame" });
    expect(h.state.phase).toBe("prompts");
    expect(playSolo(h)).toBe(true);
    const results = h.last("me", "results")!;
    expect(results.scores).toHaveLength(4);
    // Every chain has a step from every player except where the schedule says otherwise, and bot work is real.
    const steps = h.state.game!.chains.flatMap((c) => c.steps);
    const botSteps = steps.filter((st) => h.state.players.find((p) => p.id === st.author)?.bot);
    expect(botSteps.length).toBeGreaterThan(0);
    for (const st of botSteps) {
      if (st.kind === "drawing") expect(st.drawing!.ops.length).toBeGreaterThan(0);
      else expect(st.text).toBeTruthy();
    }
    // Bots voted during the reveal and picked favourites.
    expect(h.state.game!.votes.some((v) => h.state.players.find((p) => p.id === v.voter)?.bot)).toBe(true);
    expect(Object.keys(h.state.game!.favourites)).toHaveLength(4);
  });

  it("bots act before the deadline, so a round ends as soon as the person submits", () => {
    const h = soloWithBots(3);
    h.send("me", { type: "startGame" });
    const deadline = h.state.deadline!;
    h.send("me", { type: "submitPrompt", round: 0, text: "A cat on a bike" });
    while (h.state.game!.round === 0) h.runToAlarm();
    expect(h.now).toBeLessThan(deadline);
  });

  it("plays again: bots take part in the second game too", () => {
    const h = soloWithBots(2, 9, { voting: "none", promptSource: "packs" });
    h.send("me", { type: "startGame" });
    expect(playSolo(h)).toBe(true);
    h.send("me", { type: "playAgain" });
    expect(h.state.phase).toBe("lobby");
    h.send("me", { type: "startGame" });
    expect(playSolo(h)).toBe(true);
  });

  it("a bot never becomes host; the offline host keeps the role", () => {
    const h = soloWithBots(3);
    const me = h.ids.get("me");
    h.close("me");
    h.tick(60_000);
    expect(h.state.hostId).toBe(me);
    // A person who joins later takes over only if the host left for good.
    h.send("x", { type: "join", role: "player", name: "Ann" });
    expect(h.state.hostId).toBe(me);
  });

  it("a newcomer hosts when the host leaves a room of bots", () => {
    const h = soloWithBots(2);
    h.send("me", { type: "leave" });
    expect(h.state.hostId).toBeNull();
    h.join("x", "Ann");
    expect(h.state.hostId).toBe(h.ids.get("x"));
  });

  it("bot doodles are valid drawings (some animated) and guesses are short text", () => {
    const rng = createRng(42);
    let animated = 0;
    for (let i = 0; i < 200; i++) {
      const d = botDoodle(rng);
      expect(checkDrawing(d)).toBeNull();
      if (d.frames?.length) animated++;
      const g = botGuess("A dragon at the dentist", rng);
      expect(g.length).toBeGreaterThan(0);
      expect(g.length).toBeLessThanOrEqual(80);
    }
    expect(botGuess("", rng).length).toBeGreaterThan(0);
    expect(animated).toBeGreaterThan(30);
    expect(animated).toBeLessThan(120);
  });
});
