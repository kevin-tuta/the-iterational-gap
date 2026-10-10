import {
  BLANK_DRAWING,
  type ClientMessageBody,
  type Drawing,
  PROTOCOL_VERSION,
  type ServerMessage,
  ServerMessageSchema,
  type StoryStep,
  type Task,
} from "@dtg/protocol";
import { Room, type RoomOutput } from "../room/room.js";
import { createRng, type Rng } from "../shared/rng.js";

/**
 * Whole-game simulation without a server: virtual devices join a Room, play with random
 * behaviour (slow players, drops and rejoins, late joins, leaves, kicks), and the harness checks
 * the rules after every step. Seeded, so any failure can be replayed exactly.
 */

export interface SimOptions {
  seed: number;
  players: number;
  /** Probability per tick that a working player submits. */
  diligence?: number;
  /** Probability per tick that a connected device drops. */
  dropRate?: number;
  /** Probability per tick that a dropped device comes back. */
  rejoinRate?: number;
  /** Late joiners arriving during the rounds. */
  lateJoiners?: number;
  /** Players who leave for good during the rounds. */
  leavers?: number;
  /** Players the host kicks during the rounds. */
  kicks?: number;
  withDisplay?: boolean;
  promptSource?: "players" | "packs" | "mix";
  voting?: "reactions" | "favourite" | "both" | "none";
  generations?: number;
  maxTicks?: number;
}

interface Device {
  conn: string;
  name: string;
  token: string | null;
  id: string | null;
  connected: boolean;
  gone: boolean;
  task: Task | null;
  submittedRound: number;
  /** Authors learned from unmask messages: step → player. */
  authors: Map<string, string | null>;
  storySteps: StoryStep[];
  storyIndex: number;
  canAdvance: boolean;
  votedStory: number;
  lateJoiner: boolean;
}

export interface SimResult {
  room: Room;
  ticks: number;
  finished: boolean;
  messages: number;
  violations: string[];
  results: Extract<ServerMessage, { type: "results" }> | null;
  repeats: number;
  disrupted: boolean;
  /** Players dropped for missing rounds who came back as themselves. */
  returned: number;
}

const sampleDrawing = (rng: Rng): Drawing => ({
  fv: 1,
  bg: "#ffffff",
  dur: 1000,
  ops: [{ k: "stroke", id: 0, tool: "pen", color: "#222222", size: 0.01, opacity: 1, pts: [[rng.next(), rng.next(), 0.5, 0], [rng.next(), rng.next(), 0.5, 500]] }],
});

const WORDS = ["cat", "dog", "moon", "pizza", "robot", "ghost", "dragon", "castle", "banana", "shark"];

export function simulate(opts: SimOptions): SimResult {
  const rng = createRng(opts.seed);
  const room = Room.create({ seed: opts.seed ^ 0x9e3779b9 });
  let now = 1_700_000_000_000;
  let connSeq = 0;
  const devices: Device[] = [];
  const violations: string[] = [];
  let messages = 0;
  let results: SimResult["results"] = null;
  let disrupted = false;
  let returned = 0;
  const checkedTypes = new Set<string>();

  const deliver = (outs: RoomOutput[]) => {
    for (const o of outs) {
      messages++;
      const d = devices.find((x) => x.conn === o.conn);
      if (o.type === "close") {
        if (d) d.connected = false;
        continue;
      }
      const m = o.message;
      // Strict schema check (catches any leaked field). Every message type is checked the first
      // time it appears, then a sample, to keep thousands of games fast.
      if (!checkedTypes.has(m.type) || messages % 13 === 0) {
        checkedTypes.add(m.type);
        const check = ServerMessageSchema.safeParse(m);
        if (!check.success) violations.push(`invalid server message ${m.type}: ${check.error.issues[0]?.message}`);
      }
      if (!d) continue;
      switch (m.type) {
        case "welcome":
          d.id = m.you;
          d.token = m.token;
          break;
        case "phase":
          d.task = m.task;
          break;
        case "story":
          d.storySteps = m.steps;
          d.storyIndex = m.index;
          d.canAdvance = m.canAdvance;
          for (const st of m.steps) if ("author" in st) violations.push("story step carries authorship");
          break;
        case "unmask":
          for (const a of m.authors) d.authors.set(a.step, a.player);
          break;
        case "results":
          results = m;
          break;
        case "error":
          if (m.code === "badMessage") violations.push(`server rejected a valid client message: ${m.message}`);
          break;
      }
    }
  };

  const send = (d: Device, body: ClientMessageBody) => {
    deliver(room.handle({ type: "message", conn: d.conn, data: JSON.stringify({ v: PROTOCOL_VERSION, ...body }) }, now));
  };

  const addDevice = (name: string, late = false): Device => {
    const d: Device = {
      conn: `c${++connSeq}`, name, token: null, id: null, connected: true, gone: false, task: null, submittedRound: -1,
      authors: new Map(), storySteps: [], storyIndex: -1, canAdvance: false, votedStory: -1, lateJoiner: late,
    };
    devices.push(d);
    send(d, { type: "join", role: "player", name, avatar: { kind: "none" } });
    return d;
  };

  if (opts.withDisplay) {
    const disp: Device = { conn: "display", name: "TV", token: null, id: null, connected: true, gone: false, task: null, submittedRound: -1, authors: new Map(), storySteps: [], storyIndex: -1, canAdvance: false, votedStory: -1, lateJoiner: false };
    devices.push(disp);
    send(disp, { type: "join", role: "display" });
  }
  for (let i = 0; i < opts.players; i++) addDevice(`P${i}`);
  const host = () => devices.find((d) => d.id && d.id === room.state.hostId && d.connected);
  const h0 = host()!;
  send(h0, {
    type: "updateSettings",
    settings: {
      generations: opts.generations ?? 10,
      promptSource: opts.promptSource ?? "mix",
      voting: opts.voting ?? "both",
      drawSeconds: 60,
      guessSeconds: 30,
      promptSeconds: 30,
    },
  });
  send(h0, { type: "startGame" });

  let lateLeft = opts.lateJoiners ?? 0;
  let leaversLeft = opts.leavers ?? 0;
  let kicksLeft = opts.kicks ?? 0;
  const maxTicks = opts.maxTicks ?? 20_000;
  let ticks = 0;

  for (; ticks < maxTicks && room.state.phase !== "results"; ticks++) {
    const s = room.state;
    const game = s.game;
    const players = devices.filter((d) => d.id && !d.gone);
    const inRounds = s.phase === "prompts" || s.phase === "draw" || s.phase === "guess";

    // Disruptions during the rounds.
    if (inRounds && game) {
      if (lateLeft > 0 && rng.next() < 0.02) {
        lateLeft--;
        disrupted = true;
        addDevice(`Late${lateLeft}`, true);
      }
      if (leaversLeft > 0 && rng.next() < 0.01) {
        const cand = players.filter((d) => d.connected && d.id !== s.hostId);
        if (cand.length > 2) {
          leaversLeft--;
          disrupted = true;
          const d = cand[rng.int(cand.length)]!;
          send(d, { type: "leave" });
          d.gone = true;
          deliver(room.handle({ type: "close", conn: d.conn }, now));
        }
      }
      if (kicksLeft > 0 && rng.next() < 0.01) {
        const h = host();
        const cand = players.filter((d) => d.id !== s.hostId);
        if (h && cand.length > 2) {
          kicksLeft--;
          disrupted = true;
          const d = cand[rng.int(cand.length)]!;
          send(h, { type: "kick", player: d.id! });
          d.gone = true;
        }
      }
    }
    for (const d of players) {
      if (d.connected && (opts.dropRate ?? 0) > 0 && rng.next() < opts.dropRate!) {
        d.connected = false;
        disrupted = true;
        deliver(room.handle({ type: "close", conn: d.conn }, now));
      } else if (!d.connected && rng.next() < (opts.rejoinRate ?? 0.3)) {
        const wasDropped = room.state.players.find((p) => p.id === d.id)?.status === "left";
        const before = d.id;
        d.conn = `c${++connSeq}`;
        d.connected = true;
        send(d, { type: "join", role: "player", name: d.name, token: d.token! });
        if (wasDropped) {
          if (d.id !== before) violations.push(`dropped player ${before} came back as a new player ${d.id}`);
          else returned++;
        }
      }
    }

    // Players act on their tasks.
    if (inRounds && game) {
      for (const d of players) {
        if (!d.connected || !d.task || d.submittedRound === game.round) continue;
        if (rng.next() > (opts.diligence ?? 0.35)) continue;
        d.submittedRound = game.round;
        const round = game.round;
        if (d.task.kind === "prompt") {
          const surprise = d.task.allowSurprise && rng.next() < 0.3;
          send(d, { type: "submitPrompt", round, text: surprise ? "" : `${WORDS[rng.int(WORDS.length)]} on a ${WORDS[rng.int(WORDS.length)]}`, surprise });
        } else if (d.task.kind === "draw") {
          send(d, { type: "submitDrawing", round, drawing: rng.next() < 0.1 ? BLANK_DRAWING : sampleDrawing(rng) });
        } else if (d.task.kind === "guess") {
          send(d, { type: "submitGuess", round, text: rng.next() < 0.5 ? WORDS[rng.int(WORDS.length)]! : `${WORDS[rng.int(WORDS.length)]} on a ${WORDS[rng.int(WORDS.length)]}` });
        }
        if (rng.next() < 0.05) send(d, { type: "comment", text: "haha" });
      }
    }

    // Reveal: someone allowed paces it; votes are batched per story.
    if (s.phase === "reveal") {
      const pacer = players.find((d) => d.connected && d.canAdvance && d.storyIndex === game?.reveal?.story);
      if (pacer && rng.next() < 0.6) send(pacer, { type: "advanceReveal" });
    }
    if (s.phase === "unmask" && game?.reveal) {
      if (game.reveal.collecting) {
        for (const d of players) {
          if (!d.connected || d.votedStory === game.reveal.story || rng.next() < 0.3) continue;
          d.votedStory = game.reveal.story;
          const votes = d.storySteps.filter(() => rng.next() < 0.4).map((st) => ({ step: st.id, reaction: rng.next() < 0.5 ? ("nailed" as const) : ("funny" as const) }));
          send(d, { type: "storyVotes", story: game.reveal.story, votes });
          if (rng.next() < 0.1) send(d, { type: "reactions", counts: { laugh: 2 } });
        }
      } else {
        const pacer = players.find((d) => d.connected && d.canAdvance);
        if (pacer && rng.next() < 0.6) send(pacer, { type: "advanceReveal" });
      }
    }
    if (s.phase === "favourite" && game) {
      for (const d of players) {
        if (!d.connected || !d.id || d.id in game.favourites || rng.next() < 0.4) continue;
        const choices = [...d.authors.entries()].filter(([, a]) => a !== null && a !== d.id).map(([st]) => st);
        if (choices.length) send(d, { type: "favouriteVote", step: choices[rng.int(choices.length)]! });
      }
    }

    // Time passes; fire the alarm when due.
    now += 1000;
    const alarm = room.nextAlarm();
    if (alarm !== null && now >= alarm) deliver(room.handle({ type: "alarm" }, now));
    // If nobody can pace the reveal (host gone and originator gone), the test harness lets time run.
    if (alarm === null && (s.phase === "reveal" || s.phase === "unmask") && !players.some((d) => d.connected && d.canAdvance)) {
      // reconnect everyone so someone can advance
      for (const d of players) if (!d.connected) {
        d.conn = `c${++connSeq}`;
        d.connected = true;
        send(d, { type: "join", role: "player", name: d.name, token: d.token! });
      }
    }
  }

  // Check routing rules on the final game state.
  const game = room.state.game;
  let repeats = 0;
  if (game) {
    const seenPairs = new Set<string>();
    const byRound = new Map<number, Set<string>>();
    for (const ch of game.chains) {
      const authors = new Set<string>();
      let last: string | null = null;
      let haveText = false;
      let haveDrawing = false;
      for (const st of ch.steps) {
        if (st.author) {
          if (authors.has(st.author)) violations.push(`player ${st.author} touched chain ${ch.id} twice`);
          authors.add(st.author);
          const r = byRound.get(st.round) ?? new Set<string>();
          if (r.has(st.author)) violations.push(`player ${st.author} worked two chains in round ${st.round}`);
          r.add(st.author);
          byRound.set(st.round, r);
        }
        if (st.skipped) continue;
        if (st.kind === "drawing" && !haveText) violations.push(`chain ${ch.id}: drawing with no text before it`);
        if (st.kind === "guess" && !haveDrawing) violations.push(`chain ${ch.id}: guess with no drawing before it`);
        if (st.kind === "drawing") {
          haveDrawing = true;
          if (!st.drawing) violations.push(`chain ${ch.id}: drawing step without data`);
        } else {
          haveText = true;
          if (st.text === null) violations.push(`chain ${ch.id}: text step without text`);
        }
        if (last && st.author) {
          const k = `${last}>${st.author}`;
          if (seenPairs.has(k)) repeats++;
          seenPairs.add(k);
        }
        if (st.author) last = st.author;
      }
    }
    for (const v of game.votes) {
      const st = game.chains.flatMap((c) => c.steps).find((x) => x.id === v.step);
      if (st?.author === v.voter) violations.push("a mock vote was counted");
    }
  }
  return { room, ticks, finished: room.state.phase === "results", messages, violations, results, repeats, disrupted, returned };
}
