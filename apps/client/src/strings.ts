/**
 * Every piece of UI text lives here, so translation can be added later (English only for now).
 * Functions are used where a string has a number or a name in it.
 */
import type { Phase, Settings } from "@dtg/protocol";
import type { FatalCode } from "./room-state.js";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const S = {
  appName: "Drawing Telephone",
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
    soloTitle: "Just testing?",
    soloBody: "Start a room with three bots and play a whole game on your own.",
    soloPlay: "Play solo with bots",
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
    nameHint: "Shown to everyone in the room. No account needed. Coming back? Use the same name to get your seat back.",
    submit: "Join room",
    missingTitle: "Room not found",
    missingBody: (code: string) => `There's no room ${code}. Rooms close after sitting empty for a while. Check the code and try again.`,
    unreachableTitle: "Can't reach the server",
    unreachableBody: "Check your connection, then try again.",
    retry: "Try again",
    home: "Back to start",
    connecting: "Joining the room…",
    reconnecting: "Reconnecting…",
    welcomeBack: (name: string) => `Welcome back, ${name}`,
    returnBody: (code: string) => `You were playing in room ${code} on this device. Your seat and your score are waiting.`,
    returnTo: "Return to game",
    joinAsNew: "Join as someone new",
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
    bot: "Bot",
  },

  settings: {
    title: "Game settings",
    edit: "Settings",
    editTitle: "Game settings",
    editBody: "Changes show up for everyone straight away.",
    roundsLabel: "Generations",
    generations: (g: number) => plural(g, "generation", "generations"),
    roundsHint: (g: number, playing: number) =>
      `Each story: a prompt, then ${plural(g, "drawing", "drawings")} and ${plural(g, "guess", "guesses")} (${1 + 2 * g} steps).` +
      (1 + 2 * g > playing && playing >= 3 ? " That's more steps than players, so people will see a story again (never twice in a row)." : ""),
    timersLabel: "Timers",
    promptTime: "Write",
    drawTime: "Draw",
    guessTime: "Guess",
    seconds: (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s}s`),
    promptSourceLabel: "Opening prompts",
    promptSources: { players: "Players write", mix: "Write or surprise", packs: "From a pack" } as const,
    packLabel: "Prompt pack",
    packs: { classic: "Classic", silly: "Silly", animals: "Animals" } as const,
    votingLabel: "Voting",
    votings: { reactions: "Thumbs", both: "Thumbs + favourite", favourite: "Favourite only", none: "No voting" } as const,
    votingHint: "Thumbs: 👍 +1 and 👎 −1 on any step, and ✓ Match on a guess that got it right (+2 to the drawer and the guesser). Favourite: one pick at the end, +2.",
    familyLabel: "Family mode",
    familyHint: "Filters rude words from names, prompts, guesses and comments.",
    less: (what: string) => `Less ${what}`,
    more: (what: string) => `More ${what}`,
    testingLabel: "Testing",
    testingHint: "Bots join as players: they write prompts, draw doodles, make guesses and vote, so you can play a whole game on your own.",
    addBot: "Add a bot",
    removeBots: (n: number) => `Remove ${plural(n, "bot", "bots")}`,
    done: "Done",
    rounds: (g: number) => plural(g, "generation", "generations"),
    draw: (s: number) => `Draw ${s}s`,
    guess: (s: number) => `Guess ${s}s`,
    prompts: { players: "Prompts: players", packs: "Prompts: packs", mix: "Prompts: mix" } as const,
    voting: { reactions: "Thumbs", favourite: "Favourite vote", both: "Thumbs + favourite", none: "No voting" } as const,
    family: "Family mode",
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
    rejoin: "Join or rejoin",
  },

  inGame: {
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

  game: {
    roundOf: (r: number, total: number) => `Round ${r} of ${total}`,
    writePrompt: "Write a prompt",
    writePromptHint: "Something fun to draw. The next player draws it; nobody sees who wrote it.",
    promptPlaceholder: "A cat riding a skateboard",
    surprise: "Surprise me",
    surpriseHint: "or let the game pick one for you",
    send: "Send",
    drawThis: "Draw this",
    guessThis: "What is this?",
    guessHint: "Describe the drawing in a few words.",
    guessPlaceholder: "Your guess",
    blankDrawing: "This drawing is blank. Take a wild guess!",
    animatedHint: "It's an animation: watch it loop.",
    watchDrawn: "Watch it being drawn",
    timeLeft: (s: number) => `${s} seconds left`,
    sent: "Sent!",
    waitingOthers: "Waiting for everyone else",
    progress: (done: number, total: number) => `${done} of ${total} done`,
    lateJoin: "You're in! You'll join at the next guessing round by writing a prompt.",
    sittingOut: "You sit this round out. The next one starts soon.",
    spectator: "Watching this one.",
    autoSubmitted: "Time's up, sent what you had.",
    // reveal
    storyOf: (i: number, total: number) => `Story ${i} of ${total}`,
    stepOf: (i: number, total: number) => `Step ${i} of ${total}`,
    prompt: "The prompt",
    drew: "Drew",
    guessed: "Guessed",
    hiddenAuthor: "Someone",
    noGuess: "(no guess)",
    next: "Next",
    endStory: "End story",
    nextStory: "Next story",
    toFavourites: "On to the favourites",
    toResults: "See the results",
    waitingFor: (name: string) => `${name} moves the story on`,
    up: "Thumbs up",
    down: "Thumbs down",
    match: "Match",
    matchLabel: (target: string) => `Matches “${target}”`,
    matched: "Match!",
    reactHint: "👍 or 👎 any step, and ✓ Match when a guess got the drawing right. Votes count when the story ends.",
    counting: "Counting the votes…",
    whoDidWhat: "Who did what",
    points: (n: number) => (n >= 0 ? `+${n}` : `−${-n}`),
    scoringNote: "👍 +1 · 👎 −1 · a match: +2 to the drawer and the guesser · favourite +2. Best artist and best guesser: most matches.",
    noPoints: "No points this story",
    frames: (n: number) => `${n} frames`,
    // favourite
    finalVote: "Final vote",
    gameOver: "Game over",
    favouriteTitle: "Pick your favourite",
    favouriteHint: "Your favourite drawing or guess from the whole game. Your own don't count.",
    picked: "Your pick",
    favouriteWaiting: "Vote on your phone",
    // results
    resultsTitle: "Results",
    scoreboard: "Scores",
    pts: (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n)} ${Math.abs(n) === 1 ? "pt" : "pts"}`,
    awardsTitle: "Awards",
    awards: {
      mostLiked: "Most 👍",
      bestArtist: "Best artist",
      bestGuesser: "Best guesser",
      crowdFavourite: "Crowd favourite",
      mostBooed: "Most 👎",
    } as const,
    topFavourite: "Favourite of the game",
    votes: (n: number) => plural(n, "vote", "votes"),
    playAgain: "Play again",
    waitPlayAgain: (name: string) => `Waiting for ${name} to start another game`,
    emojiBar: "Send a reaction",
  },

  fullscreen: {
    enter: "Full screen",
    exit: "Leave full screen",
  },

  sound: {
    mute: "Mute music and sound",
    unmute: "Turn on music and sound",
    clickForSound: "Click anywhere for sound",
    themeLabel: "Music",
    themes: { classical: "Classical", jazz: "Jazz", party: "Party" } as const,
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

/** One line summarising the host's settings, as short labels. */
export function settingsLabels(settings: Settings): string[] {
  const labels = [
    S.settings.rounds(settings.generations),
    S.settings.draw(settings.drawSeconds),
    S.settings.guess(settings.guessSeconds),
    S.settings.prompts[settings.promptSource],
    S.settings.voting[settings.voting],
  ];
  if (settings.familyMode) labels.push(S.settings.family);
  return labels;
}
