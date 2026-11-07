import { DEFAULT_SETTINGS, GAME_MAX_PLAYERS, freeColour, type PlayerId, GAME_MIN_PLAYERS, GAME_MODES, LIMITS, SettingsSchema, gameFits, leadingGames, modeOf, modeWinner, resolveModes, type Settings } from "@dtg/protocol";
import { prepareText, uniqueName } from "../../lib/text/sanitize.js";
import type { Ctx, Feature } from "../../shared/context.js";
import { token } from "../../shared/rng.js";
import type { PlayerState, RoomState, ScreenState } from "../../shared/types.js";
import { canHost, connsOf, findPlayer, findScreen, modeVotes, phaseMessage, playingPlayers, roomUpdate, screenConnsOf, setPhase, snapshot } from "../../shared/view.js";

/** How long a disconnected host keeps the role before it passes on. */
export const HOST_GRACE_MS = 12_000;

/** Before a game starts: the vote in the lobby, or the chosen game's setup. */
const beforeGame = (s: RoomState): boolean => s.phase === "lobby" || s.phase === "setup";

/** Joining, reconnecting, the vote, setup and settings, kicking, leaving and host hand-off. */
export const lobby: Feature = {
  name: "lobby",
  messages: {
    join(ctx, from, msg) {
      const s = ctx.state;
      if (from.player || from.isDisplay) return ctx.error(from.conn, "notAllowed", "Already joined");

      if (msg.role === "display") return joinScreen(ctx, from.conn, msg.token);

      if (msg.token) {
        if (s.banned.includes(msg.token)) return ctx.close(from.conn, "kicked", "You were removed from this room");
        const existing = s.players.find((p) => p.token === msg.token && !p.bot);
        if (existing) return reattach(ctx, from.conn, existing);
        // Unknown token (the room was reset, or the player left in the lobby): join fresh.
      }

      // Coming back on another device (or with the seat forgotten): the same name takes back an offline seat.
      if (msg.name) {
        const wanted = normName(msg.name);
        const seat = s.players.find((p) => !p.bot && !p.connected && !s.banned.includes(p.token) && normName(p.name) === wanted);
        if (seat) return reattach(ctx, from.conn, seat);
      }

      if (!msg.name) return ctx.error(from.conn, "badMessage", "A name is required");
      const present = s.players.filter((p) => p.status !== "left");
      if (present.length >= LIMITS.maxPlayers) return ctx.close(from.conn, "roomFull", "This room is full");
      const name = uniqueName(prepareText(msg.name, LIMITS.nameMax, s.settings.familyMode) || "Player", present.map((p) => p.name));
      const midGame = !beforeGame(s);
      const player: PlayerState = {
        id: ctx.nextId("p"),
        token: token(ctx.rng, 32),
        name,
        avatar: msg.avatar ?? { kind: "none" },
        order: s.seq,
        connected: true,
        status: midGame ? "waiting" : "playing",
        missed: 0,
        lastCommentAt: 0,
        lastReactionAt: 0,
        colour: freeColour(coloursTaken(s)),
      };
      s.players.push(player);
      s.conns[from.conn] = player.id;
      const host = findPlayer(s, s.hostId);
      // A person always holds the host crown, beside any big screen that hosts too.
      if (!host || host.status === "left" || host.bot) s.hostId = player.id;
      ctx.send(from.conn, { type: "welcome", you: player.id, screen: null, token: player.token, room: snapshot(s), serverNow: ctx.now });
      ctx.send(from.conn, phaseMessage(s, player.id));
      ctx.broadcast(roomUpdate(s));
      ctx.emit({ type: "playerJoined", player: player.id, midGame });
    },

    updateSettings(ctx, from, msg) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can change settings");
      if (!beforeGame(s)) return ctx.error(from.conn, "wrongPhase", "Settings can only change before a game starts");
      // Rooms saved before a setting existed get its default.
      const merged = SettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...s.settings, ...stripUndefined(msg.settings) });
      if (!merged.success) return ctx.error(from.conn, "badMessage", "Invalid settings");
      s.settings = merged.data;
      ctx.broadcast(roomUpdate(s));
    },

    voteGame(ctx, from, msg) {
      const s = ctx.state;
      if (!from.player) return ctx.error(from.conn, "notAllowed", "Only players vote");
      if (s.phase !== "lobby") return ctx.error(from.conn, "wrongPhase", "Voting is open in the lobby");
      const votes = (s.votes ??= {});
      if (msg.game === null) delete votes[from.player.id];
      else votes[from.player.id] = msg.game;
      ctx.broadcast(roomUpdate(s));
    },

    startGame(ctx, from) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can start");
      if (s.phase !== "lobby") return ctx.error(from.conn, "wrongPhase", "The game has already started");
      // The game with the most votes plays; a tie is settled at random among the tied games that have enough players.
      const playing = playingPlayers(s);
      const leaders = leadingGames(playing.flatMap((p) => s.votes?.[p.id] ?? []));
      const ready = leaders.filter((g) => gameFits(g, playing.length));
      if (ready.length === 0) {
        const need = Math.min(...leaders.map((g) => GAME_MIN_PLAYERS[g]));
        if (playing.length < need) return ctx.error(from.conn, "tooFewPlayers", `At least ${need} players are needed`);
        return ctx.error(from.conn, "notAllowed", `No more than ${Math.max(...leaders.map((g) => GAME_MAX_PLAYERS[g]))} players can play that game`);
      }
      s.gameId = ready.length === 1 ? ready[0]! : ready[ctx.rng.int(ready.length)]!;
      // The game is chosen; the players vote on its modes, the host sets its options, then begins.
      s.modeVotes = {};
      setPhase(ctx, "setup", null);
    },

    beginGame(ctx, from) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can start");
      const game = s.gameId;
      if (s.phase !== "setup" || !game) return ctx.error(from.conn, "wrongPhase", "There is no game to start");
      // People may have come or gone since the vote closed.
      const playing = playingPlayers(s).length;
      if (playing < GAME_MIN_PLAYERS[game]) return ctx.error(from.conn, "tooFewPlayers", `At least ${GAME_MIN_PLAYERS[game]} players are needed`);
      if (!gameFits(game, playing)) return ctx.error(from.conn, "notAllowed", `No more than ${GAME_MAX_PLAYERS[game]} players can play that game`);
      // The game plays with the rules for modes that don't go together applied; the host's own choices come back afterwards.
      const chosen = { ...DEFAULT_SETTINGS, ...s.settings };
      s.hostSettings = chosen;
      s.settings = resolveModes(game, chosen, playing).settings;
      delete s.modeVotes;
      ctx.broadcast(roomUpdate(s));
      ctx.emit({ type: "gameStarting", game });
    },

    voteMode(ctx, from, msg) {
      const s = ctx.state;
      const me = from.player;
      if (!me || me.status !== "playing") return ctx.error(from.conn, "notAllowed", "Only players vote");
      const mode = s.phase === "setup" && s.gameId ? modeOf(s.gameId, msg.key) : undefined;
      if (!mode) return ctx.error(from.conn, "wrongPhase", "That isn't up for a vote");
      const mine = ((s.modeVotes ??= {})[me.id] ??= {});
      if (msg.value === null) delete mine[msg.key];
      else if (mode.values.includes(msg.value)) mine[msg.key] = msg.value;
      else return ctx.error(from.conn, "badMessage", "That isn't one of the choices");
      ctx.broadcast(roomUpdate(s));
    },

    applyModeVotes(ctx, from) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can change settings");
      const game = s.gameId;
      if (s.phase !== "setup" || !game) return ctx.error(from.conn, "wrongPhase", "There is no vote to use");
      const votes = modeVotes(s);
      const picks: Record<string, unknown> = {};
      // A mode nobody voted on, or with the lead shared, stays as the host has it.
      for (const mode of GAME_MODES[game]) {
        const winner = modeWinner(mode, votes);
        if (winner !== null) picks[mode.key] = winner;
      }
      const merged = SettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...s.settings, ...picks });
      if (!merged.success) return ctx.error(from.conn, "badMessage", "Invalid settings");
      s.settings = merged.data;
      ctx.broadcast(roomUpdate(s));
    },

    backToVote(ctx, from) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can go back to the vote");
      if (s.phase !== "setup") return ctx.error(from.conn, "wrongPhase", "The vote is already open");
      s.gameId = null;
      delete s.modeVotes;
      setPhase(ctx, "lobby", null);
    },

    rename(ctx, from, msg) {
      const s = ctx.state;
      const me = from.player;
      if (!me) return ctx.error(from.conn, "notAllowed", "Only players have names");
      if (!beforeGame(s)) return ctx.error(from.conn, "wrongPhase", "Names can only change before a game starts");
      const others = s.players.filter((p) => p.status !== "left" && p.id !== me.id).map((p) => p.name);
      me.name = uniqueName(prepareText(msg.name, LIMITS.nameMax, s.settings.familyMode) || "Player", others);
      ctx.broadcast(roomUpdate(s));
    },

    setColour(ctx, from, msg) {
      const s = ctx.state;
      const me = from.player;
      if (!me) return ctx.error(from.conn, "notAllowed", "Only players have colours");
      if (!beforeGame(s)) return ctx.error(from.conn, "wrongPhase", "Colours can only change before a game starts");
      if (coloursTaken(s, me.id).includes(msg.colour)) return ctx.error(from.conn, "notAllowed", "Someone else has that colour");
      me.colour = msg.colour;
      ctx.broadcast(roomUpdate(s));
    },

    kick(ctx, from, msg) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can remove players");
      const target = findPlayer(s, msg.player);
      if (!target || target.id === from.player?.id || target.status === "left") return ctx.error(from.conn, "notAllowed", "Cannot remove that player");
      s.banned.push(target.token);
      for (const c of connsOf(s, target.id)) {
        delete s.conns[c];
        ctx.close(c, "kicked", "The host removed you from the room");
      }
      ctx.emit({ type: "playerRemoved", player: target.id, reason: "kicked" });
    },

    leave(ctx, from) {
      if (!from.player) return;
      const id = from.player.id;
      for (const c of connsOf(ctx.state, id)) delete ctx.state.conns[c];
      ctx.emit({ type: "playerRemoved", player: id, reason: "left" });
    },

    addBot(ctx, from) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can add bots");
      if (!beforeGame(s)) return ctx.error(from.conn, "wrongPhase", "Bots can only join before a game starts");
      const present = s.players.filter((p) => p.status !== "left");
      if (present.length >= LIMITS.maxPlayers) return ctx.error(from.conn, "roomFull", "This room is full");
      const taken = present.map((p) => p.name);
      const free = BOT_NAMES.filter((n) => !taken.includes(n));
      const name = uniqueName(free[ctx.rng.int(free.length)] ?? "Bot", taken);
      s.players.push({
        id: ctx.nextId("p"),
        token: token(ctx.rng, 32),
        name,
        avatar: { kind: "none" },
        order: s.seq,
        connected: true,
        status: "playing",
        missed: 0,
        lastCommentAt: 0,
        lastReactionAt: 0,
        bot: true,
        colour: freeColour(coloursTaken(s)),
      });
      ctx.broadcast(roomUpdate(s));
    },

    removeBots(ctx, from) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can remove bots");
      if (!beforeGame(s)) return ctx.error(from.conn, "wrongPhase", "Bots can only leave before a game starts");
      s.players = s.players.filter((p) => !p.bot);
      ctx.broadcast(roomUpdate(s));
    },

    makeHost(ctx, from, msg) {
      const s = ctx.state;
      if (!canHost(s, from)) return ctx.error(from.conn, "notHost", "Only the host can hand on the host role");
      const target = findPlayer(s, msg.player);
      if (!target || target.bot || target.status === "left") return ctx.error(from.conn, "notAllowed", "That player can't host");
      s.hostId = target.id;
      if (!target.connected) s.hostHandoffAt = ctx.now + HOST_GRACE_MS;
      else if (hostsSettled(s)) s.hostHandoffAt = null;
      ctx.broadcast(roomUpdate(s));
    },

    endGame(ctx, from) {
      if (!canHost(ctx.state, from)) return ctx.error(from.conn, "notHost", "Only the host can end the game");
      if (beforeGame(ctx.state)) return ctx.error(from.conn, "wrongPhase", "No game is running");
      ctx.emit({ type: "backToLobby" });
    },

    playAgain(ctx, from) {
      if (!canHost(ctx.state, from)) return ctx.error(from.conn, "notHost", "Only the host can start a new game");
      if (ctx.state.phase !== "results") return ctx.error(from.conn, "wrongPhase", "The game is not over yet");
      ctx.emit({ type: "backToLobby" });
    },
  },

  events: {
    roundsComplete(ctx) {
      // Someone who came back mid-game but never got a round to re-enter still votes in the reveal.
      const game = ctx.state.game;
      if (!game) return;
      for (const p of ctx.state.players) if (p.status === "waiting" && p.id in game.scores) p.status = "playing";
    },

    playerConnected(ctx) {
      ctx.broadcast(roomUpdate(ctx.state));
      const host = findPlayer(ctx.state, ctx.state.hostId);
      if (host?.connected && hostsSettled(ctx.state)) ctx.state.hostHandoffAt = null;
    },

    playerDisconnected(ctx, e) {
      const s = ctx.state;
      const p = findPlayer(s, e.player);
      if (p) p.connected = false;
      if (s.hostId === e.player) s.hostHandoffAt = ctx.now + HOST_GRACE_MS;
      ctx.broadcast(roomUpdate(s));
    },

    hostTimeout(ctx) {
      const s = ctx.state;
      if (s.hostScreen && !findScreen(s, s.hostScreen)?.connected) {
        // The hosting screen is gone: another screen hosts, or else the host player alone.
        const next = (s.screens ?? []).filter((x) => x.connected).sort((a, b) => a.order - b.order)[0];
        s.hostScreen = next?.id ?? null;
        ctx.broadcast(roomUpdate(s));
      }
      const host = findPlayer(s, s.hostId);
      if (host?.connected && host.status !== "left") return;
      passHost(ctx);
    },

    screenDisconnected(ctx, e) {
      const s = ctx.state;
      const screen = findScreen(s, e.screen);
      if (!screen || screenConnsOf(s, screen.id).length > 0) return;
      screen.connected = false;
      // A refresh or a sleeping laptop shouldn't lose the host role: it passes on only if the screen stays away.
      if (s.hostScreen === screen.id) s.hostHandoffAt = ctx.now + HOST_GRACE_MS;
    },

    playerRemoved(ctx, e) {
      const s = ctx.state;
      const p = findPlayer(s, e.player);
      if (!p) return;
      p.connected = false;
      if (beforeGame(s)) s.players = s.players.filter((x) => x.id !== e.player);
      else p.status = "left";
      if (s.votes) delete s.votes[e.player];
      if (s.modeVotes) delete s.modeVotes[e.player];
      if (s.hostId === e.player) passHost(ctx);
      ctx.broadcast(roomUpdate(s));
    },

    backToLobby(ctx) {
      const s = ctx.state;
      s.players = s.players.filter((p) => p.status !== "left");
      for (const p of s.players) {
        p.status = "playing";
        p.missed = 0;
        // Selfies are for one game only.
        if (p.avatar.kind === "selfie") p.avatar = { kind: "none" };
      }
      s.game = null;
      s.gameId = null;
      if (s.hostSettings) s.settings = s.hostSettings;
      s.hostSettings = null;
      setPhase(ctx, "lobby", null);
      ctx.broadcast(roomUpdate(s));
    },
  },
};

/**
 * A big screen joins (or comes back with its token). Whenever a screen is connected, a screen hosts: the
 * first one to join takes the role from a player, and a hosting screen that comes back keeps it.
 */
function joinScreen(ctx: Ctx, conn: string, tok: string | undefined): void {
  const s = ctx.state;
  const screens = (s.screens ??= []);
  s.screenConns ??= {};
  let screen: ScreenState | undefined = tok ? screens.find((x) => x.token === tok) : undefined;
  if (screen) {
    for (const c of screenConnsOf(s, screen.id)) {
      delete s.conns[c];
      delete s.screenConns[c];
      ctx.close(c, "notAllowed", "Opened on another tab or device");
    }
  } else {
    screen = { id: ctx.nextId("d"), token: token(ctx.rng, 32), order: s.seq, connected: true };
    screens.push(screen);
  }
  screen.connected = true;
  s.conns[conn] = null;
  s.screenConns[conn] = screen.id;
  const hostChanged = !s.hostScreen || !findScreen(s, s.hostScreen);
  // The screen hosts alongside the host player, whose phone keeps the host's buttons too.
  if (hostChanged) s.hostScreen = screen.id;
  if (s.hostScreen === screen.id && hostsSettled(s)) s.hostHandoffAt = null;
  ctx.send(conn, { type: "welcome", you: null, screen: screen.id, token: screen.token, room: snapshot(s), serverNow: ctx.now });
  ctx.send(conn, phaseMessage(s, null));
  if (hostChanged) ctx.broadcast(roomUpdate(s));
  ctx.emit({ type: "screenJoined", conn });
}

/** Neither the hosting screen nor the host player is away, so no hand-off is due. */
function hostsSettled(s: RoomState): boolean {
  const screenOk = !s.hostScreen || findScreen(s, s.hostScreen)?.connected === true;
  const host = findPlayer(s, s.hostId);
  return screenOk && (!host || host.connected);
}

const normName = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Puts a player back in their seat on a new connection: a refresh, an app switch, another device, or
 * coming back after leaving by mistake. Their score and their steps in the stories stay theirs. Someone
 * who left mid-round re-enters like a late joiner (at the next guessing round); during the reveal they
 * are straight back in.
 */
function reattach(ctx: Ctx, conn: string, p: PlayerState): void {
  const s = ctx.state;
  for (const c of connsOf(s, p.id)) {
    delete s.conns[c];
    ctx.close(c, "notAllowed", "Opened on another tab or device");
  }
  s.conns[conn] = p.id;
  const wasConnected = p.connected;
  const returning = p.status === "left";
  p.connected = true;
  p.missed = 0;
  // Back after leaving: if someone has their colour now, they get a free one.
  if (returning && (p.colour === undefined || coloursTaken(s, p.id).includes(p.colour))) p.colour = freeColour(coloursTaken(s, p.id));
  if (returning) {
    const inRounds = s.phase === "prompts" || s.phase === "draw" || s.phase === "guess";
    p.status = inRounds ? "waiting" : "playing";
  }
  ctx.send(conn, { type: "welcome", you: p.id, screen: null, token: p.token, room: snapshot(s), serverNow: ctx.now });
  ctx.send(conn, phaseMessage(s, p.id));
  if (returning) {
    if (!findPlayer(s, s.hostId) || findPlayer(s, s.hostId)?.status === "left") s.hostId = p.id;
    ctx.broadcast(roomUpdate(s));
    if (p.status === "waiting") ctx.emit({ type: "playerJoined", player: p.id, midGame: true });
  } else if (!wasConnected) ctx.emit({ type: "playerConnected", player: p.id });
  ctx.emit({ type: "playerResumed", player: p.id, conn });
}

/** Testing bots' names (each gets a different one while there are enough). */
export const BOT_NAMES = ["Robo Rita", "Bot Benny", "Pixel Pat", "Doodle Dan", "Sketchy Sam", "Crayon Cleo", "Scribble Sue", "Inky Ivan", "Glitch Gus", "Beep Bea"];

/**
 * Gives the host role to the longest-present connected person (or anyone left). Bots are never host:
 * when only bots remain, a host who is merely offline keeps the role so they get it back on return.
 */
function passHost(ctx: Ctx): void {
  const s: RoomState = ctx.state;
  const candidates = s.players.filter((p) => p.status !== "left" && !p.bot && p.id !== s.hostId).sort((a, b) => a.order - b.order);
  const next = candidates.find((p) => p.connected) ?? candidates[0] ?? null;
  const current = findPlayer(s, s.hostId);
  s.hostId = next?.id ?? (current && current.status !== "left" && !current.bot ? current.id : null);
  s.hostHandoffAt = null;
  ctx.broadcast(roomUpdate(s));
}

function stripUndefined(o: Partial<Settings>): Partial<Settings> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<Settings>;
}

export function initialRoomState(seed: number, settings: Settings = DEFAULT_SETTINGS): RoomState {
  return {
    sv: 1,
    rng: seed >>> 0,
    seq: 0,
    phase: "lobby",
    players: [],
    hostId: null,
    settings,
    conns: {},
    deadline: null,
    closeAt: null,
    hostHandoffAt: null,
    game: null,
    banned: [],
  };
}

/** The colours players still in the room have (leaving one out), so no two share one. */
export function coloursTaken(s: RoomState, except?: PlayerId): number[] {
  return s.players.filter((p) => p.status !== "left" && p.id !== except && p.colour !== undefined).map((p) => p.colour!);
}

