/**
 * Every piece of UI text lives here, so translation can be added later (English only for now).
 * Functions are used where a string has a number or a name in it.
 */
import type { Phase, Settings } from "@dtg/protocol";
import type { FatalCode } from "./room-state.js";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** 45 → "45s", 120 → "2 min". */
const duration = (s: number): string => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s}s`);

export const S = {
  appName: "The Iterational Gap",
  tagline: "Draw what you're told. Guess what you see. Watch the story fall apart.",

  notFound: {
    title: "Page not found",
    body: "That link doesn't go anywhere. Start from the home page.",
  },

  home: {
    joinTitle: "Join a game",
    codeLabel: "Room code",
    codeHint: "Four letters, shown on the big screen",
    join: "Join",
    joinBigScreen: "Show on big screen",
    hostTitle: "Start a new room",
    hostBody: "Pick how this device takes part. Everyone else joins with the code or the QR code.",
    hostPlay: "Host and play on this device",
    hostScreen: "Use this screen as the big screen",
    creating: "Creating room…",
    createFailed: "Couldn't create a room. Check your connection and try again.",
    createRateLimited: "Too many rooms created from this network. Wait a minute and try again.",
  },

  join: {
    checking: (code: string) => `Looking for room ${code}…`,
    title: (code: string) => `Join room ${code}`,
    nameLabel: "Your name",
    namePlaceholder: "What should we call you?",
    nameHint: "Shown to everyone in the room. No account needed.",
    avatarHint: "Draw one or pick one. This phone remembers it for next time.",
    submit: "Join room",
    missingTitle: "Room not found",
    missingBody: (code: string) => `There's no room ${code}. Rooms close after sitting empty for a while. Check the code and try again.`,
    unreachableTitle: "Can't reach the server",
    unreachableBody: "Check your connection, then try again.",
    retry: "Try again",
    home: "Back to start",
    otherTab: (name: string) => `${name} is already playing in another tab on this device. Join as someone new below, or move ${name} to this tab.`,
    takeOver: (name: string) => `Continue as ${name} here`,
    connecting: "Joining the room…",
    reconnecting: "Reconnecting…",
  },

  lobby: {
    room: "Room",
    players: "Players",
    you: "You",
    host: "Host",
    offline: "Offline",
    waitingToPlay: "Joins next round",
    invite: "Invite",
    inviteTitle: "Invite players",
    inviteBody: "Scan this code, or share the link.",
    copyLink: "Copy link",
    copied: "Link copied",
    share: "Share",
    close: "Close",
    start: "Start game",
    needMore: (n: number) => `Need ${plural(n, "more player", "more players")} to start`,
    waitingForHost: (name: string) => `Waiting for ${name} to start the game`,
    waitingForHostUnknown: "Waiting for a host…",
    offlineNote: (n: number) => `${plural(n, "player is", "players are")} offline right now`,
    leave: "Leave room",
    leaveConfirm: "Tap again to leave",
    remove: "Remove",
    removeConfirm: "Remove?",
    removeLabel: (name: string) => `Remove ${name} from the room`,
    removeConfirmLabel: (name: string) => `Tap again to remove ${name}`,
    emptyRoster: "Nobody here yet",
  },

  settings: {
    title: "Game settings",
    rounds: (n: number) => `${n} rounds`,
    draw: (s: number) => `Draw ${duration(s)}`,
    guess: (s: number) => `Guess ${duration(s)}`,
    prompts: { players: "Prompts: players", packs: "Prompts: packs", mix: "Prompts: mix" } as const,
    voting: { reactions: "Reactions", favourite: "Favourite vote", both: "Reactions and favourite", none: "No voting" } as const,
    family: "Family mode",
    hostOnly: "Only the host can change these.",
    edit: "Settings",
    done: "Done",
    roundsLabel: "Rounds",
    roundsHint: "Each round, every story passes to the next player.",
    roundsCapped: (rounds: number, players: number) => `With ${plural(players, "player", "players")}, the game plays ${rounds} rounds: a story can't come back to someone who has already had it.`,
    fewer: "Fewer rounds",
    more: "More rounds",
    promptsLabel: "Starting prompts",
    promptSource: { players: "Players write", packs: "From a pack", mix: "Mix" } as const,
    promptSourceHint: {
      players: "Everyone writes something to draw. If someone runs out of time, a prompt from the pack fills in.",
      packs: "Every story starts from the prompt pack, so the game goes straight to drawing.",
      mix: "Everyone writes a prompt, or taps Surprise me for one from the pack.",
    } as const,
    packLabel: "Prompt pack",
    pack: { classic: "Classic", silly: "Silly", animals: "Animals" } as const,
    timersLabel: "Time limits",
    promptTime: "Writing",
    drawTime: "Drawing",
    guessTime: "Guessing",
    seconds: duration,
    votingLabel: "Voting at the end",
    votingShort: { reactions: "Reactions", favourite: "Favourite", both: "Both", none: "None" } as const,
    familyHint: "Filters bad words from names, prompts, guesses and comments.",
  },

  avatar: {
    title: "Your avatar",
    choose: "Choose avatar",
    change: "Change avatar",
    pickTab: "Pick one",
    drawTab: "Draw your own",
    tools: "Drawing tools",
    pen: "Pen",
    fill: "Fill",
    eraser: "Eraser",
    thin: "Thin",
    medium: "Medium",
    thick: "Thick",
    undo: "Undo",
    clear: "Clear",
    colour: "Colour",
    useDrawing: "Use this drawing",
    tooBusy: "That's a lot of detail for a little avatar. Try fewer lines, or use fill for big areas.",
  },

  screen: {
    joinAt: "Join at",
    roomCode: "Room code",
    scan: "Scan to join",
    players: "Players",
    waitingForHost: (name: string) => `Waiting for ${name} to start the game`,
    waitingForHostUnknown: "Waiting for a host to join…",
    needMore: (n: number) => `${plural(n, "more player", "more players")} needed to start`,
    readyToStart: (name: string) => `Ready when you are, ${name}`,
    emptyRoster: "Waiting for players to join…",
    countOf: (n: number) => plural(n, "player", "players"),
    fixAddressTitle: "Phones can't open “localhost”",
    fixAddressBody: "Enter this computer's address on your network so the QR code works, for example 192.168.1.20:8787.",
    fixAddressLabel: "Address for phones",
    fixAddressSet: "Use this address",
    fixAddressBad: "That doesn't look like an address phones can reach.",
    fixAddressReset: "Use the current address",
    connecting: "Connecting to the room…",
  },

  focus: {
    enter: "Play full screen",
    exit: "Exit full screen",
    returnBar: "Tap for full screen",
    dismiss: "Hide",
    iphoneTipTitle: "On an iPhone? Play without the browser bars",
    iphoneTipBody: (code: string) =>
      `Tap the Share button, then "Add to Home Screen". Open the game from your Home Screen and enter room code ${code}. Join from there, not from here, so your seat is saved in the app.`,
    leaveTitle: "Leave the game?",
    leaveBody: "The others carry on without you. If you only meant to switch apps, choose Keep playing: your seat waits for you.",
    stay: "Keep playing",
    leave: "Leave game",
  },

  inGame: {
    title: "Game in progress",
    body: "The play screens (prompt, draw, guess, reveal) arrive in the next milestones. The room is running on the server.",
    round: (r: number, total: number) => `Round ${r} of ${total}`,
    playAgain: "Play again",
    phase: {
      lobby: "Lobby",
      prompts: "Writing prompts",
      draw: "Drawing",
      guess: "Guessing",
      reveal: "Reveal",
      unmask: "Who did what",
      favourite: "Picking favourites",
      results: "Results",
    } satisfies Record<Phase, string>,
  },

  notices: {
    dismiss: "Dismiss",
  },

  fatal: {
    kicked: { title: "You were removed", body: "The host removed you from this room.", action: "Back to start" },
    roomFull: { title: "This room is full", body: "A room holds up to 30 players.", action: "Back to start" },
    version: { title: "Time to refresh", body: "The game was updated while you were away. Refresh to continue.", action: "Refresh" },
    badToken: { title: "Couldn't restore your seat", body: "Your place in the room couldn't be found. You can join again with your name.", action: "Join again" },
    dailyLimit: {
      title: "Daily limit reached",
      body: "The free hosting limit for today has been used up. It resets at midnight UTC, so try again then.",
      action: "Back to start",
    },
    notAllowed: {
      title: "Open somewhere else",
      body: "Your seat in this room is now open in another tab or on another device.",
      action: "Play here instead",
    },
    roomGone: {
      title: "This room has closed",
      body: "Rooms close after sitting empty for a while. Start a new one to keep playing.",
      action: "Back to start",
    },
    other: { title: "Something went wrong", body: "The connection to the room closed.", action: "Back to start" },
  } as const,
} as const;

/** The fatal-screen text for an error code, with a fallback for codes that have no screen of their own. */
export function fatalText(code: FatalCode): { title: string; body: string; action: string } {
  const table: Partial<Record<FatalCode, { title: string; body: string; action: string }>> = S.fatal;
  return table[code] ?? S.fatal.other;
}

/** One line summarising the host's settings, as short labels. `playing` caps the round count the way the server does. */
export function settingsLabels(settings: Settings, playing: number): string[] {
  const rounds = Math.min(settings.generations, Math.max(playing, 3));
  const labels = [
    S.settings.rounds(rounds),
    S.settings.draw(settings.drawSeconds),
    S.settings.guess(settings.guessSeconds),
    S.settings.prompts[settings.promptSource],
    S.settings.voting[settings.voting],
  ];
  if (settings.familyMode) labels.push(S.settings.family);
  return labels;
}
