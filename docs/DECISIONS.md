# Implementation decisions

Choices made while building, where the plans left room for interpretation. Each one is easy to
change; flag any you disagree with.

## Milestone 1 — Foundations

**Generations include the opening prompt.** A chain with 8 generations is prompt, draw, guess,
draw, guess, draw, guess, draw. That is what lets "capped at the player count" hold with no player
touching a chain twice. The minimum is 3 (prompt, draw, guess).

**Curated prompts still have an originator.** In packs-only games the prompt round is dealt
instantly (no writing phase), but each chain still belongs to one player, who never draws or
guesses on it and may pace its reveal.

**Odd player counts at full length.** When every player touches every chain (generations equal
to players) with 3, 5, 7 or 9 players, a schedule with zero predecessor repeats is impossible
for 3, 5 and 7 (no row-complete Latin square of those orders exists). The generator uses
precomputed tables with 3, 5, 5 and 6 repeats respectively (`odd-tables.ts`). Every other case,
including the default 8 generations with 9 or more players, has zero repeats: Williams squares for
even counts, cyclic partial sequencings for odd counts.

**Departures.** A player who leaves for good mid-round has their unfinished step skipped; the next
person on that chain works from the most recent step of the kind they need. The remaining rounds
are re-planned with an optimal assignment per round (Hungarian algorithm), so the skips are spread
across chains rather than one chain stalling. A player who is disconnected for 2 rounds in a row
counts as gone for good. Skipped steps are left out of the reveal.

**Dropped players** get a blank step at the deadline (empty drawing or empty guess), as designed.
A dropped prompt becomes a curated prompt.

**Deadline grace.** Clients see the real deadline and auto-submit at it; the server waits 2.5 s more
before closing the round so those submissions arrive.

**Host hand-off.** If the host disconnects, the role passes after 12 seconds (so a refresh or app
switch doesn't lose it); if the host leaves or is kicked, it passes at once, to the longest-present
connected player.

**Reveal pacing.** Each story's data goes out once (`story`) with a start time; the host or the
story's originator steps through it, and each step is a tiny `revealStep` message. After the last
step the room collects each device's batched votes for 6 seconds (or until all are in), then sends
`unmask` with authors, points and reaction counts.

**Scoring (placeholders).** Nailed it 10, Funniest 10, clean hand-off 15 to both artist and guesser,
favourite 30. A guess "matches" when it shares most meaningful words with the text that was drawn,
ignoring case, articles, plurals and small typos. With voting set to none there are no points or
awards. Tie-breaking is still undecided, so tied players share awards and rank.

**Protocol additions** beyond the plan's tables: `leave`, `playAgain`, `reactions` /
`reactionsPosted` (batched emoji), `revealStep`, and a `left` player status so players who left
are still credited at the unmask.

**Fast drawing validation.** Drawings are checked by a hand-written validator (wrapped as a Zod
schema) instead of per-point Zod tuples. It is about 6× faster, which matters under Cloudflare's
CPU limits and kept 2,000+ simulated games under 30 seconds.

**Boundaries.** `boundaries.json` is the single source of truth. `scripts/check-boundaries.mjs`
enforces it with the TypeScript parser (no installs needed), including core's rule that features
never import each other (`features/*` may use only `lib/` and `shared/`; they communicate through
events). ESLint reads the same file.

## Milestone 2 — Drawing engine

**Sizes are in "reference pixels".** A size of 6 px means 6/1000 of the canvas width, so a stroke
looks the same on a phone and a monitor. The raster resolution adapts to the screen (640–1600 px
square); the stored drawing is resolution-free.

**Pen mode can be switched off.** Once a stylus is seen, fingers only pan and zoom. Tapping the
"Pencil mode" pill (or the link under the canvas on phones) lets fingers draw again, in case a pen
was used by mistake.

**Shape snap works two ways.** The Shapes tool snaps every stroke; with any other drawing tool,
holding still for about half a second at the end of a stroke snaps it, as in common drawing apps.

**Clear on phones** is a long-press on Undo (the bottom bar has no room for it); tablets and PCs
have it in the tool rail and the Delete key.

**Undo is instant for the last 3–24 steps** (memory-bounded raster snapshots); older steps and
erases re-render the visible operations.

**Eraser (pixel mode) paints the paper colour.** The canvas is a single opaque layer, which keeps
fills and replays identical on every device.

**Performance so far.** Under 6× CPU throttling the live stroke holds 60 fps at the median (24 ms at
the 95th percentile) and undo of a recent step takes about 35 ms. A fill of a large empty area costs
~20 ms at full speed. A full re-render of a very busy drawing is still slow on weak hardware; that is
for the budget-phone pass in milestone 7.

**The drawing lab** (`apps/drawing-lab`) is a throwaway harness for this milestone, not the game
client. Its timer and "Round 3 of 8" header are decoration; when the timer hits zero it auto-submits,
as the game will.

## Milestone 3 — Room server (server pass)

**Logic outside the Cloudflare file.** `RoomDO` only talks to Cloudflare. Everything else (feeding
`Room`, sending outputs, saving, the alarm, idle expiry) is in `RoomHost`, which sees its
surroundings through small interfaces (`Sockets`, `AlarmClock`, `StateStore`). That is what lets the
tests run it in plain Node with fakes.

**Four-consonant room codes.** 19 letters (no vowels, so no accidental words; no L or Y), 4 long,
about 130,000 codes. Creating a room asks the code's room to initialise itself; a taken code answers
409 and the Worker tries another (up to 8 times).

**State is saved as several rows.** One SQLite value is capped at 2 MB and a game of long drawings
can exceed that, so the core state, each chain and a small meta row are separate rows. Only rows that
changed are written. Clock-sync pings never trigger a save.

**Empty rooms last 30 minutes.** A room with nobody connected is deleted 30 minutes after the last
person left (so a locked or suspended phone can come back). A game with pending deadlines keeps
running to its end first.

**After a restart, the room trusts the live sockets.** When the Durable Object wakes, any connection
the saved state lists but that has no open socket is treated as closed, so that player shows as
disconnected and can rejoin with their token.

**Rate limits are per running instance.** Per-IP limits in the Worker (5 room creations a burst, then
5 a minute; 30 lookups; 20 connects) and per-connection limits in the room (burst of 40, then 20 a
second) live in memory. They stop floods but are not a global quota; the daily free-tier guard and the
"daily limit reached" screen are milestone 7.

**Close codes.** The server closes a connection with 4000 plus the error code's position in
`ERROR_CODES`, so the client can tell "kicked" from a dropped network. Adding a code to the end of
`ERROR_CODES` is safe; inserting one in the middle changes the numbers.

**Origin check.** Browsers don't apply CORS to WebSockets, so the Worker refuses an upgrade whose
`Origin` host differs from its own. Requests with no `Origin` (scripts, the smoke test) are allowed.

**Not yet verified.** This code was written where the npm registry was unreachable, so it has been
syntax-checked but not type-checked against Cloudflare's types or run. Expect to fix small things
on the first `pnpm check`.

## Milestone 3 — Client pass (lobby and big screen)

**Served by the Worker, not a separate dev server.** The server refuses a WebSocket whose `Origin` host differs
from its own, so the page must come from the same origin as the API. `apps/server/wrangler.jsonc` now serves
`apps/client/dist` as static assets (unknown paths get `index.html`; `/api/*` always runs the Worker). Build with
esbuild like the drawing lab, no Vite. Run `pnpm client:build` before `pnpm server:dev`.

**Four pages, no router library.** `/` (join), `/host` (start a room), `/ABCD` (a player), `/screen/ABCD` (the
big screen for room ABCD; it was `/ABCD/screen`, which still forwards). The client only checks that a code is four letters; the server decides whether a room
exists, so the code alphabet lives in one place.

**The seat lives in sessionStorage.** Token and name are kept per room per tab: a refresh or app switch returns to
the seat, and several tabs on one computer are separate players. The name is sent along with the token, so a seat
the room has forgotten falls back to a fresh join with the same name instead of an error. The last name used is
also kept in localStorage to prefill the form.

**Duplicated tabs don't fight.** Duplicating a tab copies sessionStorage, so two tabs hold one token and each join
closes the other's socket. `RoomConnection` now treats a `notAllowed` *close* as final (the tab shows "Open
somewhere else" with a "Play here instead" button) instead of retrying forever. A `notAllowed` *message* is still
an ordinary refusal. It also gained `disconnect()`, which closes the socket but keeps the token, for unmounting.

**Rooms that vanish.** While reconnecting, the client asks the server whether the room still exists (after 4 s,
then every 10 s). If it is gone (deleted after 30 empty minutes) it says so instead of retrying forever.

**The QR code needs an address phones can reach.** A page open at `localhost` would encode `localhost`, useless on
a phone. The big screen (and the invite sheet) then ask for the computer's network address, validate it
(no loopback, http or https only) and remember it in localStorage. On a deployed `https://…workers.dev` address
nothing is asked.

**QR as SVG.** The `qrcode` package computes the symbol (error correction M); we draw the dark modules as one
path of horizontal runs on a white card with a 4-module quiet zone, so it is crisp at any size and stays
scannable in a dark theme.

**Big-screen layout never hides a player.** Columns and rows come from the player count (`tile-grid.ts`) and the
rows share the panel's height, so up to 30 players always fit; avatars and text shrink in the denser grids.
Everything is sized with `clamp()` so one layout serves a laptop and a 4K TV. The host is marked with a labelled
crown badge and offline players with a text label and dashed outline, never colour alone. Avatar colours are the
Okabe-Ito colour-blind-safe set.

**Wake Lock on the big screen** only (it shouldn't dim while waiting); players get theirs in milestone 4.

**Not in this pass.** Host settings editing (the lobby shows the settings read-only; the family-mode toggle is
listed under milestone 6), selfie, drawn and gallery avatars (everyone gets a coloured initial; selfie pictures
already display if one is ever sent), and the play screens. Starting a game shows a plain "Game in progress"
stand-in on phones and the big screen, with Play again for the host at the results.

**Browser check without Cloudflare.** `pnpm client:e2e` drives real Chromium pages against the real `@dtg/core`
room with the WebSocket intercepted by Playwright, so it exercises the client and the room rules but not the
Durable Object adapter (that is `pnpm server:smoke`). The e2e file imports core on purpose; ESLint exempts
`apps/client/e2e/`.


## Milestones 4 and 5 — Play screens, reveal and testing bots

**Settings are edited by the host in the lobby.** Before this pass the lobby only showed the settings, so
nothing could change them. Now the host has a Settings sheet; every change is sent at once, and the sheet
shows the room's settings rather than a local copy, so the host's sheet, every lobby and the big screen
always agree. Rounds per story can be set from 3 to 10; the sheet says when the player count caps it.

**Testing bots live in core, not the client.** A bot is a player with `bot: true` and no socket. The room
works out what each bot owes (a prompt, a drawing, a guess, its reactions, a favourite), plans it a few
seconds out on the room's one alarm (never after the round's deadline), and then feeds the bot's message
through the same handlers a person's message goes through. So bots exercise the real rules, run on the
Durable Object like everything else, and need no device. Bots draw quick shape doodles (recorded like real
strokes so they replay), guess the text they would have seen with a word or two swapped, and vote at
random. Bots are never host: if the host's phone drops, they keep the role until they come back. The host
adds and removes bots in the lobby only (`addBot`, `removeBots`; kicking one also works).

**The drawing screen is the drawing lab's UI, moved into the client** as plain DOM (`apps/client/src/draw`),
mounted by the draw screen and torn down when the drawing is handed in. Its styles are scoped under `.dw`.
The lab keeps its own copy as the standalone test page.

**Handing in is remembered per round** in the device's state, so a reconnect (which re-sends the round)
doesn't ask again. An unfinished drawing survives a reconnect because the screen stays mounted.

**Auto-submit happens at the deadline the server sent**, measured on the synced clock; the server's 2.5 s
grace covers the trip. Whatever is on the canvas or in the box is sent; an empty prompt gets a pack prompt.

**The reveal on phones builds the story down the page**; the newest step plays its time-lapse from the
server's start time (capped at 8 s on every device, so all screens show the same frame). Reactions are
toggles kept on the phone and sent as one batch when the story ends, as the room expects. On the big
screen the newest step is large with the story so far in a column beside it; at the unmask every step is
shown with its author, reaction counts and the points.

**The favourite vote lists drawings and guesses the phone has seen** in this game (the room doesn't re-send
them), minus your own. A phone that joined mid-reveal sees fewer options; that is acceptable for now.

**Not in this pass:** the comment log, drawn and gallery avatars, GIF export (milestone 6).

## Voting, Animate, music, generations and coming back

**Thumbs and matches replace Nailed it / Funny.** During a story everyone can give any step 👍 (+1 to its
author) or 👎 (−1), one thumb per step. A guess that follows a drawing also has **✓ Match**: when more than
half of the people who voted on that story (not counting the drawer and the guesser) say it matched, both
the drawer and the guesser get +2. People judge, so typos and different wording still count. The favourite
vote at the end is off unless the host turns it on (Settings → Voting → Thumbs + favourite); each favourite
vote is +2. Scores run for the whole game and start again with the next one. Awards: most 👍, best artist
and best guesser (most matches), crowd favourite, most 👎. The old automatic word-matching bonus is gone;
bots still use the word matcher to decide how they vote on matches. The protocol version went to 2, so a
page left open from before asks to refresh.

**Animate.** On the drawing screen, **Animate** adds a frame (a copy of the current one) with the previous
frame showing faintly underneath. Up to 8 frames; the play button previews them. A drawing's extra frames
travel in `frames` (the first frame stays in `ops`, so a still picture is unchanged). Together the frames
share one point budget; strokes are simplified across all frames if they pass it. In the reveal an
animation flips every 0.5 s, three times through from the moment the step starts (the same frame on every
device), then rests on its last frame; the guesser and the gallery see it loop.

**Music and sound on the big screen only**, made with Web Audio in code: three themes (classical, jazz,
party) and effects for round starts, the last five seconds, each reveal step, the unmask, a match and the
results. The note button (top right) mutes everything; the theme menu sits beside it; both are remembered
on that device. Browsers allow sound only after a click, so the screen says "Click anywhere for sound"
until then. Music is quieter while stories play.

**Generations are draw-and-guess pairs.** Before, a story had one step per player (nobody touched a story
twice), so three players only ever got prompt → draw → guess. Now the host sets 1 to 6 generations and
every story is 1 + 2 × generations steps, whatever the player count. When that is more steps than players,
people come back to a story: never twice in a row, and the planner prefers someone new while it can. The
first n rounds still use the zero-repeat constructions.

**Coming back.** The phone remembers its seat for 12 hours, even after **Leave**. Opening the room again (QR
code or code) shows **Return to game**. On another device, joining with the same name takes back the seat
if that player is offline (never an online one, never a removed one). A returning player keeps their score;
mid-round they re-enter at the next guessing round like a late joiner, during the reveal they are straight
back in, and if no round is left for them they still vote in the reveal. The big screen keeps a small QR
code and the room code in the corner for the whole game.

**Full screen.** Android and computers allow it: a full-screen button on the lobby, every game screen, the
drawing screen and the big screen. iPhones don't allow it for web pages, so the button doesn't show there.
The game is also installable ("Add to Home screen"), and on Android it then opens full screen. The drawing
screen is pinned to the visible screen height (`100dvh`), so browser toolbars can't push its bottom bar off.

**Release gate.** `pnpm release:check` runs type checks, lint and boundaries, the unit tests (with 2,160
simulated games), the client build and both browser games. A zip is only handed over when it passes.

## The big screen hosts

**Whenever a big screen is connected, it is the host.** The first screen to join a room takes the host role
(from a phone, if one had it); phones then only play. The hosting screen has Settings (and bots), Start
game, a Remove button on each player tile, Next during the reveal (also Space, Enter or → on its keyboard)
and Play again. A story's starter can still tap Next on their phone. Without a big screen (playing solo, or
"Host and play on this device") a phone hosts as before.

**Screens have tokens too.** A refresh or a sleeping laptop keeps the host role: the screen reconnects with
the token kept in its tab, and the role waits 12 seconds for it. If it stays away, another connected screen
hosts, or else the longest-present person. A screen that rejoins during the reveal gets the story in
progress. The protocol carries `hostScreen` in the room snapshot and `roomUpdate`, and `screen` (the
screen's own id) in `welcome`.

## Phone drawing, reveal pacing and lofi

**The drawing screen fills every phone, upright or sideways.** Below 700 px wide (or under 520 px tall) the
drawing screen switches to a phone layout: a slim header (prompt, full-screen, timer) and a bottom bar (undo,
redo, the tools chip, Done) on top of the paper; sideways, the header moves left and the bar right, and the
paper takes the full height. Colours, brushes and frames live in the tools sheet, opened from the chip (it
slides up, or in from the right when sideways). The zoom buttons are gone: pinch still zooms.

**Fingers draw on iPhones.** iOS reports fingertips 45–75 px wide; the palm filter treated those as a resting
hand and dropped strokes now and then. Without a pen, only contacts over 80 px count as a palm (44 px once a
pen has been used). The drawing area also blocks Safari's own pinch and scroll gestures.

**Frames start as a copy or blank.** "Copy frame" copies the frame you're on; "Blank frame" starts empty with
the previous frame faintly underneath. The tools chip shows which frame you're on (2/3). On a phone, Play
closes the tools sheet so you see the preview; tap the picture to stop.

**Nobody can skip a step before it has been up 5 seconds** (`REVEAL_MIN_SHOW_MS`). The room refuses Next
earlier, and Next shows a countdown ("Next (3)"). The same holds for the unmask, whose time now travels in
`unmask.at` (protocol v3).

**A still drawing's time-lapse takes about 1.5 seconds** in the reveal and on the guess screen.

**Music: a lofi theme, synthesized.** Lofi Girl's tracks belong to their artists and labels and aren't
licensed for use in other apps, so we don't use them. Instead there is a new default "Lofi" theme made the
same way as the others (swung drums, soft 7th and 9th chords, a lazy melody that changes each loop, a dull
low-pass and vinyl crackle), and all themes got a soft reverb.


## Game menu, voting and Word Tiles

**One room, several games.** `GAMES` in `protocol/games.ts` is the menu. In the lobby each player has one vote
(`voteGame`; it shows on the roster as `vote`). The host's Start plays the game with the most votes among the
people who will play. A tie is settled at random among the tied games that have enough players; with no votes
at all the room plays Drawing Telephone (which also keeps every older test and habit working). Each game has its
own minimum (`GAME_MIN_PLAYERS`): Drawing Telephone 3, Word Tiles 1. Votes are kept for Play again. The protocol
went to version 4 (`game` in the room snapshot and in `phase`).

**Each game is a set of core features.** `gameStarting` carries the game, and a game's features ignore the
others' starts. `lobby` and `results` are shared phases; Word Tiles adds one phase, `tiles`. Its state is
`RoomState.tiles`, beside Drawing Telephone's `RoomState.game`.

**Word Tiles follows Bananagrams**, with three choices of ours. (1) The room checks the grid at every peel, not
only at the end: every tile down, all joined up, every run across and down a real word. A refused peel names the
runs that aren't words, so there are no "rotten bananas". (2) The bunch is sized for a party game: each player's
starting hand plus 12 tiles per player (`TILES.peelsPerPlayer`), drawn from as many 144-tile sets as needed, so a
game lasts about a dozen peels whatever the room size. (3) There is a 15-minute limit; if nobody has gone out,
players are ranked by tiles left over (tiles not in the main grid, or in a run that isn't a word).

**The word list is ENABLE** (public domain), built into `core/lib/words/enable.ts` by
`scripts/build-word-list.mjs`. Words are grouped by length and run together in order, so a lookup is a binary
search over a string and nothing is built when the Durable Object wakes. It adds about 1.5 MB to the Worker
before compression. Only the server has it: phones learn which runs were refused, not the list.

**Layouts live on the phone and are saved to the room** (`tilesGrid`, a moment after each move), so a refresh
restores the board, the big screen can show progress, and every board can be shown at the end. Other players'
letters are never sent during play, only counts.

**Late joiners watch** a Word Tiles game in progress and play the next one. A player who leaves is out of it.

**Bots** lay short words (up to six letters) off letters already on their board, most awkward letters first,
peel when everything is down and dump when nothing fits, one move every 10 to 20 seconds.

**Not yet:** keyboard-only tile placement, sounds for peels, a Word Tiles section in the host's settings (the
limits above are constants), and a browser check for the tile board.

## Word Tiles: typing, picking words, live word marks and board looks

**The word list is not the Scrabble dictionary.** The official Scrabble lists (NWL in North America, Collins
elsewhere) are copyrighted and licensed, so the game uses ENABLE, a public-domain list made for word games. It
agrees with them on most words but lacks newer additions such as QI and ZA.

**One cursor does three jobs.** Tapping a square or a board tile puts the typing cursor there, with an arrow and
a fading strip showing which way letters will go. Tapping it again, or Space, turns it. Typed letters come from
the loose tiles; a tile already in the way is stepped over, and one with the very letter typed is used as it
stands, so a word can be typed through a crossing. With the cursor resting on a tile and nothing typed yet, the
word through that tile in the cursor's direction is "picked" (on a tile, the cursor starts in the direction the
tile already has a word).

**A letter you don't hold** still goes down, as a flat red block with a red note. It is not a tile: the room
never hears of it, it doesn't count for a peel, and Backspace, Esc or a tap removes it.

**Shared letters stay.** Returning a picked word to the bank, or dragging it somewhere else, takes only the
tiles no other word runs through. A moved word therefore leaves its crossings behind (and has gaps where they
were). A word dropped where it would overlap other tiles or leave the board doesn't move.

**Words are marked as they are built.** Every save of the layout (a quarter of a second after a change) is
answered with the runs that aren't in the list (`tilesWords`), and those get the yellow border and question
mark. The list itself stays on the server. A peel is still checked in full.

**Typing on phones.** Phones only send letters while a text field has focus, so the board has a hidden one. The
**Aa** button says whether a tap on the board focuses it (and so raises the on-screen keyboard); it starts on
where there is a mouse, off on touch screens, where dragging is the main way to play.

**Board looks** are plain CSS (gradients, no image files), set by `data-wt-theme` and remembered on the device.
Lava is deliberately dim: dark basalt, faint ember seams, warm letters, nothing animated.

**Later changes to typing.** Tab (not Space) turns the cursor. Backspace only takes back letters typed in the
current word and stops at its start. Tapping a tile that is in a word starts the cursor *across* that word,
since building off a word is far more common than lengthening it; a second tap or Tab turns it, which picks the
word itself for moving or returning. Undo (the button on the board, Ctrl+Z or Cmd+Z) steps back through the last
100 changes to the board, cursor included; a dump is the room's doing and cannot be undone.

**Editing words from the keyboard.** Arrow keys walk the cursor (it resumes where it last was). With the cursor
resting on a tile, the first letter typed replaces that tile, which goes back to the bank; typing the tile's own
letter keeps it and carries on, which is how to build off a tile. With the cursor lying along a word and nothing
typed, Backspace lifts the word's far-end tile each press, skipping letters a crossing word shares, and follows
the word back when the tile under the cursor goes. Across a word (the default after a tap) Backspace does nothing,
so a stray press can't pull a letter out of the middle of it.

## Word Tiles: typing over, missing letters, and a board without edges

**Typing replaces what is under the cursor** (this supersedes "a tile in the way is stepped over" above). A tile
with the very letter typed is kept; any other tile goes back to the bank and the typed letter takes its square,
drawn from the bank, the tile just sent back included. So DUDS becomes DUDES by typing DUDES from its D.
Backspace undoes one square at a time, putting back what was replaced.

**A tap on a tile points the cursor along its word** (this too supersedes the earlier choice of pointing across
it), so that tapping a word and typing writes over it. The word is therefore picked straight away: it can be
dragged whole, sent to the bank, or taken apart from its far end with Backspace. A second tap, or Tab, turns the
cursor to build off the tile instead. A tile dragged without tapping it first still moves alone.

**Missing letters fill themselves** (`fillPhantoms`). A red letter is a square waiting for a tile: after every
change to the board, and whenever the hand changes (a peel, a dump), each one whose letter is now spare in the
bank takes that tile, oldest first. Tapping a red letter still removes it.

**The plain game's board has no edge a player can reach.** Squares run to `TILES.openBoard` (512) a side and an
empty board starts in the middle; a joined-up grid of every tile a player can hold (`maxHand`, 240) stops short
of the edge. The phone draws only a window (`boardWindow`): everything on the board plus ten squares all round,
at least 32 a side, growing in steps of eight and never shrinking; when it grows left or up the view is scrolled
by as much, so nothing moves under the finger. Scrabble mode keeps its 32 × 32 board, and the room drops any
square outside it. The protocol's version is unchanged: only the largest coordinate it accepts grew.

**Picking several tiles** (`Group`: tile ids and red-letter squares). A drag draws a box and picks everything in
it. With a mouse the drag starts on an empty square, since a drag on a tile moves that tile and a finger's drag
scrolls the board; the Select switch makes any drag on the board draw the box. Backspace, Delete or To bank
returns the group (`clearGroup`); Move turns the arrows into nudges and a tap into "put the top-left corner
here"; dragging one picked tile moves them all (`shiftGroup`, which refuses a move onto anything not picked). The
group stays picked after a move and is let go by Esc, Enter, a tap elsewhere, or any other key.

**Backspace takes red letters with it.** With nothing typed, Backspace takes the line through the cursor apart
from its far end, and that line now runs through red letters (`lineAt`) instead of stopping at them.

## Word Tiles options, and the rule book

**Boards on the big screen** (`tilesShowBoards`, off by default). When on, big screens are sent every board on
each change (`tilesBoards`). Phones never are: the message goes only to display connections.

**Scrabble mode** (`tilesScrabble`, off by default) keeps the Word Tiles game (own grids, peel, dump, going out)
and adds scoring. Letter values are the usual ones. Premium squares follow a pattern that repeats every 8
squares, so every part of the 32 × 32 board has the same chances: TW on the corners of each 8 × 8 block, DW in
its middle, DL on its edges, TL on its diagonals (one square in eight). A premium counts for whatever tile is on
it when the game ends, since there are no turns. A board's score is every real word in the main grid (letters
with letter premiums, times word premiums), less the face value of every tile not in such a word, on the board
or off it. Going out adds 25 (`TILES.outBonus`). The highest score wins, even over the player who went out. The
score shown during play is the board as it would count right now, so it starts well below zero and climbs as
tiles go down.

**Settings added later get their defaults** in rooms saved before they existed (the snapshot and
`updateSettings` both merge over `DEFAULT_SETTINGS`). The protocol went to version 5.

**The rule book is ours, not the publishers'.** `apps/client/src/rules.ts` states the rules as the room applies
them, in our own words: that is what settles an argument, and the official rule books are not ours to reprint.
Where we differ from the tabletop game the entry carries a "House rule" note saying what the original does, and
rules that depend on a host setting say so. A test ties the numbers quoted (hand sizes, bunch size, time limit,
bonus, letter values) to the constants the room uses; rule text that describes behaviour has to be kept in step
by hand, so change it with the code. "Check a word" asks the server (`GET /api/words/:word`), which has the list.

**Settings follow the vote.** The settings sheet and the summary chips show the settings of the game in the lead,
the one Start will play. On a tie the host chooses which tied game to set up; the chips show the first. Family
mode and the testing bots are the room's own and always show. Every game's settings are still kept in one
`Settings` object, so a game's choices survive the vote swinging away and back. The app itself is named Game Room.

## Imposter

**The app deals, takes the vote and keeps score; the game is played out loud.** Clues, arguing and the
imposter's guess at the word never touch the app (the guess is not recorded or scored). The big screen names a
random player to give the first clue and otherwise stays out of it. `IMPOSTER` in `protocol/imposter.ts` holds
every number below; the protocol went to version 6 (three phases: `imposterWords`, `imposterRound`,
`imposterResult`).

**Players write the words; the room never supplies one.** Before the first round everyone writes words for a
pool: `imposterWordsEach`, at least 2 each and more when the rounds need it. Each round draws an unused word at
random. The same word from two players is one word with two authors. The first round starts when everyone has
finished; the host may start once the pool has a word per round; a short pool means fewer rounds.

**Whoever wrote the word can't be its imposter, and nobody knows who wrote it.** A known word-chooser would be
cleared in the room's eyes every round, the same leak as taking turns at being the imposter. So everyone writes,
one word is drawn, and the imposter is picked at random from the players who are not its authors, afresh every
round (the same player can be the imposter twice running). The cost: a player whose words come up often is the
imposter a little less often.

**Categories** (`imposterCategories`): from the list, each word's category is picked from ten drawn at random
(a different ten per word) out of `IMPOSTER_CATEGORIES`, less any the host has switched off
(`imposterCategoriesOff`; at least ten stay on); or players write their own. Everyone sees the category.

**The card** is dealt face down on the phone and turns only as far as it is dragged; letting go turns it back,
so the word shows only while it is held (Space or Enter held does the same). `imposterCard` goes to its owner
alone, and never to a big screen.

**Voting is open the whole round and can change.** Who has voted is public; for whom is not, unless the host
turns on the live vote (`imposterShowVotes`, off by default), which sends counts to big screens only. A vote to
end needs a vote first, and taking it back takes the whole vote back (the player has then voted for nobody), so
nobody is left unsure whether their vote is in; changing the pick keeps the vote to end. When half the connected players want to end, a countdown of 60 seconds starts
(`imposterCountdownSeconds`); it shortens evenly to 5 seconds when all do and is never lengthened. If fewer than
half still want to end it stops, and starts afresh later. It uses the room's one deadline with no grace period,
since nothing is handed in.

**Found means more votes than anyone else** (`imposterFound`): a tie for the most is not found.

**Scoring:** a vote for the imposter 1, and 1 more if they are found; an imposter who is not found 3.

**A round's points are held back while its imposter is unknown.** A found imposter is named and the points show
at once. Otherwise `imposterResult` carries no name and no points, and `scores` leaves the round out, because
the totals would say who voted right. Every phone then shows Reveal yourself; `imposterReveal` is answered only
for the imposter, with no error for anyone else, so pressing it gives nothing away. Revealing changes no score.
`imposterResults`, at the end, lays every round open.

**Coming and going.** A late joiner watches the round and is dealt in from the next (without writing words). A
leaver's vote and the votes for them are dropped; their words stay. If the imposter leaves, the round ends with
no points. Fewer than 3 players when a round would start ends the game.

**Bots** can't talk, so they only do what the app asks: write words (fitting an offered category when they know
one), vote at random a while into the round, then vote to end. That is for trying the game alone, not for play.

**The countdown is heard.** A tick each second for the last 10 seconds, every half second for the last 3, and a
bell when the round ends. The big screen plays it; with no big screen every phone does (effects only, never the
music, and whatever the big screen's mute switch on that device says, since a phone has no sound control).

**Not yet:** a browser check for Imposter, and a look at the card on real touch screens.

## Letter Probe

**The game is Parker Brothers' Probe under our own name** (as Word Tiles is to Bananagrams), with the rules in
our own words. `PROBE` in `protocol/probe.ts` holds every number; the protocol went to version 7 (two phases:
`probeWords`, `probe`).

**The room answers every question.** It knows the words, so a hit or a miss is instant and can't be got wrong.
Words are checked against the word list when they are set, which does away with the tabletop penalty for a
misspelled word. A player's own cards go to that player alone (`probeRack`); everyone gets the racks with
face-down cards as nulls (`probeState`).

**It is the room's first turn-based game.** A turn is one or more questions, each on a 45-second clock (the
room's one deadline, with no grace period); a miss or the clock passes the turn. Whoever is asked for a letter
they hold more than once chooses which card to turn over, in 15 seconds; a bot, an offline player, or the clock
turns over the one worth least to the asker.

**Kept from the original:** slot values 5-10-15-15-10-5 twice over; up to five dots at the ends; one card per
question; a wrong dot costs 50; a whole word may be guessed by anyone, at any time, while 5 or more of its cards
are hidden (100 plus the hidden cards, or minus 50); 50 for a word's last card; when one word outlasts the rest
the others get two more turns each, then its owner scores what stayed hidden plus 50, and 100 more for 5 or
more cards. Nothing lists the letters already asked: remembering them is the game.

**Changed:** 2 to 8 players (`GAME_MAX_PLAYERS`, a new per-game cap; Start is refused, and the lobby says why,
above it). A whole-word guess is typed as the word, without placing its dots. A dot scores its slot's value
(sources differ on this; it keeps asking for one a gamble both ways).

**A phone never shows its owner's word.** Their own cards are face down like everyone else's, and a word once
set is not shown again (changing it starts from an empty form), so it can't be read off a screen. The owner's
cards are still sent to them (`probeRack`), only to light up the cards they may choose between.

**Letters already asked** (`probeHideAsked`, off by default). When on, `probeState` carries, per player, the
letters and dot they have said no to, and the keyboard strikes those off for whoever is asking them. A letter
that was found is not struck off, since it may be there again. Struck-off keys keep their place, so the keyboard
never shifts under a thumb.

**Left out for now:** the activity cards. The original rules give a game without them; they are the largest
piece left to build and would come back as a host setting.

**Bots** hide a word and ask for letters nobody has asked that player for yet, common letters first, with an
occasional dot; once every letter has been asked they go back over the letters showing, since what is still
hidden must repeat one of them. They never guess a whole word.

**Not yet:** activity cards, host settings for the clocks, sounds, a way for a player to look at their own word
again, and a browser check for Letter Probe.

## Fake Definitions

**The game is Balderdash under a working name** (`bluff` in the code; "Fake Definitions" on screen is a
placeholder), rules in our own words. `BLUFF` in `protocol/bluff.ts` holds the numbers; the protocol went to
version 8 (three phases: `bluffWrite`, `bluffVote`, `bluffReveal`).

**The room is the reader.** It shows the word and shuffles the definitions, so nobody sits a round out, and the
tabletop reader's points (when nobody picks the real one) are gone. 3 to 12 players: more than a dozen
definitions is too many to read through.

**The words and their definitions stay on the server** (`core/lib/bluff/words.ts`, 167 real obscure words with
definitions written for this game). A phone gets the real definition only shuffled in among the fakes, with
nothing to tell it apart until the reveal.

**"Near enough" is the text matcher's call** (`textsMatch`, the one Drawing Telephone uses for matching guesses:
most meaningful words shared, typos forgiven). It decides two things: two fakes that are the same count once,
for both authors; and a submission that matches the real definition means the player knew the word (3 points,
not shown as a choice, no pick that round). It will miss a right answer worded quite differently, which then
plays as a fake; the tabletop game leaves that to the reader's judgement.

**Scoring:** 2 for picking the real definition, 1 to a fake's author per player it fools, 3 for knowing the word.

**Not yet:** other kinds of card (people, initials, films, laws), a host setting for the clocks, sounds, and a
browser check.

## Who Wrote That?

**The game is The Game of Things under a working name** (`things` in the code; "Who Wrote That?" on screen is a
placeholder), rules in our own words. `THINGS` in `protocol/things.ts` holds the numbers; the protocol went to
version 9 (three phases: `thingsWrite`, `thingsGuess`, `thingsReveal`).

**The room is the reader**, as in Fake Definitions: it shows the prompt and the shuffled answers, so everyone
writes and guesses every round, and a game is a set number of prompts instead of "until everyone has read".
The 120 prompts (`core/lib/things/prompts.ts`) are written for this game.

**Scoring follows the classic edition:** 1 point for matching an answer to its writer, 6 to the last writer left
unmatched. A right guess goes again; a wrong one, or the 45-second clock, passes the turn to the next writer
still unmatched. The first guesser is picked at random.

**Only writers take part in the guessing.** Someone who sent nothing watches the round. With fewer than three
answers there is nothing to work out (with two, the first guesser could not be wrong), so the round is laid
open with no points.

**Every guess is public**, right or wrong, as when spoken at a table. An answer's writer shows on the board
once matched. A leaver's answer is shown as theirs and scores for nobody.

**Not yet:** a "favourite answer" point (the newer edition has one), sounds, and a browser check.

## Imposter: the word grid (Chameleon)

**The Chameleon is a mode of Imposter, not a game of its own** (`imposterSource`: `players`, as before, or
`grid`). The core is the same (one player doesn't know the word, clues aloud, a vote), so the cards, the vote, the
countdown and the reveal are shared. The protocol went to version 10.

**With a grid the room supplies the words.** Nobody writes anything: each round deals one of 40 topic cards of
sixteen words (`core/lib/imposter/topics.ts`, written for this game) to everyone, the imposter included, and
picks the secret word and the imposter at random. With no author to rule out, anyone can be the imposter.

**A found imposter may guess** (`imposterGuess`, on by default, grid only). The result is shown with the
imposter named and a 30-second guess pending; nothing is scored, and the host can't move on, until it is made
or runs out. Naming the word scores the imposter 2 (less than the 3 for not being found at all) and takes the
"found" bonus from the votes, which keep their 1. The guess is grid-only because there it is a tap on one of
sixteen words; with players' own words it would be free text, and stays a thing said out loud.

**One clue each** is the table's convention, as every clue is in Imposter: the app does not run turns.

## Patchwork

**A drawing game of its own** (`patch` in the code; "Patchwork" on screen is a placeholder). Everyone writes a
prompt, each prompt gets a sheet cut into squares, and there is a turn per square with everyone drawing at
once. The protocol went to version 11.

**Who draws where is decided turn by turn, not planned ahead** (`core/lib/patch/assign.ts`). Each turn is a
minimum-cost matching of players to sheets that still have a square free: your own sheet on the first turn,
then never the sheet you just drew on, then the sheet you have drawn on least, with the emptiest sheets first
when there are more sheets than players. So a game is a turn per square when nobody leaves, more squares than
players means coming back to a sheet (in another square), and a player leaving costs a turn or two rather
than a replan. The game goes on until every sheet is full.

**The room picks the square**: an empty one touching the most drawn squares, at random among equals (any
square on a blank sheet). Nobody chooses, so there is no extra step and no two players after one square.

**What a drawer sees:** the prompt, a small plan of the sheet with their square marked, and the nearest 14% of
each drawn square beside theirs (not the corners' diagonal neighbours). The whole neighbouring drawing is
sent, one message per side, and the phone crops it: cutting strokes on the server would lose fills and
erasures. A blank neighbour sends nothing.

**Squares are still pictures.** The Animate frames are hidden on this drawing screen, and the room drops any
frames it is sent. A square not handed in is left blank and credited to nobody.

**The reveal is timed by the room, not paced by the host.** A sheet's squares go out once, one message each,
with a start time; square *k* in drawing order plays a 2.4-second time-lapse at start + 3 s × *k* on every
device. The rating opens 1.5 seconds after the last one. The host only moves on from each sheet's score.

**Rating and scoring.** Everyone still in the game rates the sheet 0 to 5, bar the prompt's writer; ratings
are not shown by name, only the average and the count per star. Everyone who drew a square scores 10 points a
star of the average (once, however many squares), and the prompt's writer 2 a star more. With as many squares
as players or more, everyone draws on every sheet, so the totals differ only by the writers' bonuses: the
leaderboard then mostly says whose prompt drew the best picture. A way to credit single squares (a favourite
square per sheet, say) would spread the scores, and is not built.

**Several games** (`patchGames`) run back to back with new prompts and the scores added up. Finished sheets
are dropped from the room's state when the next game starts, and at the end.

**Saving.** Each drawn square is its own row in the room's storage (`patch:<sheet>:<square>`), like chains in
Drawing Telephone: a sheet of sixteen drawings would not fit SQLite's 2 MB value.

**Capped at 16 players**, since every player adds a sheet to the reveal (about a minute each).

**Not yet:** a setting for the prompt and rating clocks, sounds, per-square credit, and a browser check.

## Pinpoint

**A map game of its own** (`map` in the code; "Pinpoint" on screen is a placeholder). The room names something
to find and everyone drops one pin on a map with no names on it. The protocol went to version 12.

**The map is bundled, not fetched from a map service.** Country outlines come from Natural Earth (public
domain) by way of the world-atlas package's TopoJSON files, kept in `apps/client/public/map/` at three levels
of detail (1:110m, 1:50m, 1:10m; 0.1, 0.8 and 3.6 MB). The client draws them on a canvas, picks the level by
zoom, loads the heavier ones only when someone zooms in, and draws only what is on screen. So there is no API
key, no cost, it works on a LAN, and there are no place names to give answers away. Country borders only: the
data has no provinces. The projection is Web Mercator from 60° south to 84° north (no Antarctica).

**The room scores, so it has the outlines too.** `scripts/build-map-data.mjs` turns the 1:50m file into
`core/lib/geo/atlas.ts` (730 KB of text, parsed the first time a game needs it). The shared geometry
(reading the outlines, inside-a-country, nearest border point, distances) is in `protocol/geo.ts`. Outlines
that cross the date line (Russia, Fiji) are carried on past 180° when read, so no edge spans the world.

**Five kinds of place**, taken in turn in a shuffled order so a game is a mix: countries, cities, buildings
and landmarks, events, and people. For a person the pin goes on the country they were born in, by today's
borders. The host can switch kinds off and choose continents. Nothing is asked twice in a game.

**Which countries.** The United Nations' member states, bar Tuvalu (too small for the 1:50m outlines). Very
small states and island nations are drawn a quarter as often. A few territories (Hong Kong, Taiwan, Vatican
City) are known to the game so that places can be in them, but are never asked for as a country. Places whose
country is disputed, and people whose birthplace has changed hands or is argued over, are left out, so the
game doesn't rule on it. Borders are as Natural Earth draws them. A game on one continent leaves out what isn't
on that continent's opening map: for Oceania that is Kiribati, Samoa and Tonga, which lie past the date line
where the map ends (`onMap` in `questions.ts`); they are asked for when several continents are in play.

**Scoring** (`mapPoints`). 1000 points on the spot, and `1000 × e^(−km / scale)` beyond a free 25 km. The
scale is 2000 km with more than one continent in play, and each continent's own with just one (Europe 600,
South America 1000, Africa and North America 1200, Asia and Oceania 1500), so a miss costs more on a smaller
map. For a country, anywhere inside is on the spot, and a miss is measured to the nearest point of the border.
Speed adds up to 100 more, scaled by closeness, so accuracy outweighs speed and a fast wild guess earns
nothing. (It began at 200; in the first test a bot 140 km outside Uruguay then beat a slow pin inside it.)
The host can switch the bonus off (`mapSpeedBonus`, on by default): the clock still runs, and only distance
scores.

**The speed bonus can be switched off** (`mapSpeedBonus`, on by default). Off, a pin scores on distance alone;
the time to pin still applies, and a pin placed but not handed in at the deadline still counts. The protocol
went to version 15 for the new setting.

**A round.** The prompt shows alone for `mapPauseSeconds` (0 to 10, default 2), then the map opens and the
clock starts; the pause is the room's `openAt`, so every device opens together. The map always opens zoomed
out: on the world, or on the continent when only one is in play (asked and left standing: say if the world
is wanted regardless). A pin is final once handed in; a pin placed but not handed in at the deadline counts.
The round ends when everyone has pinned or time runs out, and the host moves on from each answer.

**The answer.** Every device's map moves to the answer and the nearer half of the pins (a pin on the far side
of the world would shrink everything to dots), with a dashed line from each pin to the spot it was measured to.

**Solo play** works: the minimum is one player.

**The lists are a first draft** (`core/lib/geo/places.ts`): about 190 cities, 100 buildings, 85 events and
150 people, written for this game from memory. A test checks every city, building and event lies in (or within
25 km of) the country it names, which catches a wrong sign or a swapped pair, but not a fact that is simply
wrong. They want a read-through.

**Not yet:** sounds, labels on the answer map (a city's name beside its star), wrapping the map round the
date line, and a check of how the most detailed outlines perform on an old phone.

## The room: names, the vote, and setup (2026-10-13)

**One name per device.** The name form shows only when a device has never given a name. A new room takes
the last name used (`dtg:lastName`), and the lobby has Change name (`rename`, open until a game starts; the
room keeps names apart as it does on joining). Within a room nothing changed: Play again returns everyone
to the lobby in their seats. A seat this device had in the room still gets the "Welcome back" prompt first.

**Setup is its own phase.** `startGame` closes the vote and moves the room to `setup` with the game chosen;
`beginGame` starts it and `backToVote` reopens the lobby with the votes as they stood. The lobby no longer
shows any game's settings. In setup everyone sees the same options; they are locked for all but the host.
Joining or leaving during setup works as in the lobby, so `beginGame` checks the player count again. Bots
are added in the lobby, since the count decides which games can be chosen. `updateSettings` is accepted in
both phases; the client only offers it in setup.

**Modes are data** (`protocol/modes.ts`). A mode is a setting that changes how a game plays: a switch, or one
of a few choices. `GAME_MODES` lists each game's once, and the setup screen draws them from that list.
Timers, round counts and lists are not modes and are still written by hand per game; the flat `Settings`
object was kept, since splitting it by game would change every game for no gain a player sees.

**Rules for modes that don't go together** (`MODE_RULES`, `resolveModes`). A rule says: while this holds
(for the settings and the number of players), that mode is locked, and held at a value if the rule gives
one. The client runs the same function to grey a mode out and say why. The room stores the host's own
choices untouched, so a mode comes back as it was once whatever locked it changes. At `beginGame` the
resolved settings become the room's settings for the game (so results screens describe what was played),
and the host's are put back on the way to the lobby. The first rules are Imposter's: the guess needs a
word grid, and categories aren't used with one.

**Voting on modes.** In setup each player has one vote per mode (`voteMode`), shown to everyone as a count
beside each value. A vote changes nothing: the host sets modes, or takes the room's picks
(`applyModeVotes`), where a mode nobody voted on or with a shared lead stays as it is. Votes go with the
roster in `roomUpdate`, and are dropped when the game starts or the room goes back to the vote.

**Next:** the Pinpoint categories, modes, teams and zoom listed in the checklist.

## Pinpoint: zooming in (2026-10-13)

`mapZoom` is a mode: the world, Europe, Africa, or one of five countries. A zoom locks the continent
picker. Europe and Africa are the continent zooms the game already had, now reachable in one tap.

**A country zoom** plays on that country's own map and scale (`ZOOM_COUNTRIES`: 500 km for the United
States, China and Australia, 700 for Canada, 1000 for Russia). Its places are its states or provinces,
asked for under the kind "country" with their own wording ("Where is this state?", sent in the prompt's
`ask`), and spots inside it: the world lists' places that are in the country, plus a deeper list of its own
(`lib/geo/zoom-places.ts`). People, dishes, animals, flags and capitals have no questions there; if the
host's kinds leave nothing a country has, all of its kinds are used. Preset decks are of the whole world,
so a rule switches them off in any zoomed game, a continent's as well as a country's. Clues, with hints over time, are what it is, then its first letter, then the name.

**The outlines** are Natural Earth's 1:50m states and provinces (public domain), which cover these five
countries among nine. `scripts/build-region-data.mjs` turns the GeoJSON (not kept in the repository) into
plain shapes at two decimal places: one file per country for the client to draw over the countries
(`public/map/regions-<id>.json`, fetched only in a game zoomed in there), and all of them for the room to
score against (`regions-atlas.ts`, about 650 KB). A region is named "us:Texas", so it can't be mistaken
for the country Georgia, and `shapeOf` looks it up like a country: scoring, the reveal and several-country
answers all work unchanged.

**What is asked for** (`lib/geo/regions.ts`): all 50 states, Canada's 13, Australia's 8, China's 31, and 30
of Russia's 83, since the rest would be a specialists' quiz; they are still drawn. Left out: the District of
Columbia and Jervis Bay (too small to pin), and Crimea and Sevastopol, which the data lists under Russia
(disputed: neither drawn nor asked for). Tibet and Inner Mongolia are shown by those names.

**Not yet:** state capitals; and Russia's region borders stop at the date line, so the tip of Chukotka past
180° shows as country only.

## Pinpoint: the answer's flight, and an atlas once it is out (2026-10-13)

**The map flies to the answer in two parts.** One move that pans and zooms together loses the viewer: a few
frames in, the screen is a stretch of coast nobody can place. So the map first centres on the answer from
far out (about a fifth of the world across the screen) and stays there half a second, then zooms in with
the answer held in the middle, at an even pace (about 0.75 s for each halving of the view, 1.4 to 3.6 s).
In both parts the target slides in a straight line across the screen, so it is never off it. An answer
that needs little zooming (a big country) gets one move. The same answer told to the map twice (a name
changes mid-reveal) doesn't start the flight again.

**Once the answer is out, the map has names on it** (`drawNames` in `world-map.ts`); before that it stays
blank, as the game needs. Country names come first, largest first, each when its country is big enough on
screen to hold it; a country that fills the screen is named in the part that shows. Then lakes, rivers and
cities come in by rank as the zoom passes each one's threshold, fading in, and a name is only drawn where
it overlaps nothing already placed (the answer's star and the pins are placed first). In a game zoomed in
on a country, its states and provinces are named as well.

**The data** is Natural Earth's 1:50m rivers, lakes and populated places (public domain).
`scripts/build-feature-data.mjs` turns the GeoJSON (not kept in the repository) into
`public/map/features.json` (about 580 KB, 210 KB over the wire): 347 rivers, 411 lakes, 1,210 cities. It
is fetched while the first pin is being placed. Country names are the outline data's own.

## Pinpoint: teams (2026-10-13)

`mapTeams` is a mode with four values: off, nearest pin, average, vote on a pin. Everyone still drops their
own pin; a round's points go to the team, and every member's score is the team's.

**Dealing.** `dealTeams(players, count, seed)` in the protocol package is a seeded shuffle of the sorted
player ids, dealt round the teams. The setup screen and the room both call it, so what setup shows is what
plays, with no team state to keep in step. The host reshuffles by bumping `mapTeamSeed`. There are 2 to 4
teams and never a team of one, so teams need 4 players; the count is capped by the room's size. A change in
who is playing deals everyone again, which setup says. A late joiner goes on the smallest team.

**Scoring.** Nearest: the team's closest pin counts (the earlier of two equal ones). Average: the sum of its
members' points over the number of members, so a member who doesn't pin drags it down. Vote: when the pins
are in and some team has more than one, a `mapTeamVote` phase of 20 seconds; each player is sent only
their own team's pins (the big screen none, and nobody the answer) and votes for one. Most votes counts,
the earlier pin on a level vote. A team with one pin has nothing to vote on.

**With the other modes.** Teams switch elimination off. Average holds scoring at "every pin", since an
average needs every pin's points. With closest wins, the team whose counting pin is closest takes the
round. The vote switches the speed bonus off. Hints work as they do alone: the counting pin carries its
own clue's multiplier.

## Pinpoint: closest wins, elimination, hints, borders off (2026-10-13)

Four modes, all voted on in setup and set by the host.

**Closest wins** (`mapScoring`). Only the closest pin scores, 1 point a round; of two as close as each
other (both inside the country, say) the earlier wins. So points are settled when the round ends, not when
a pin comes in.

**Elimination** (`mapElimination`). The furthest pin each round is out, with the later of two equal pins
going first; anyone still in who doesn't pin is out too (all of them, unless that is everyone, in which
case nobody is). Staying in scores 1 point a round, so the scoreboard is the order people went out in. The
game deals one place fewer than there are players and ends when one is left; the number of places setting
is not used. Those who are out stay in the round and can pin, but the round waits only for those still in.
Someone who joins mid-game is not in. It needs 3 players (the first rule that counts players).

**Hints over time** (`mapHints`). Three clues, each for a third of the time to pin; the pause before the
map opens belongs to the first. They are generated (`lib/geo/clues.ts`): the continent, then something
narrower (a spot's country, the first letter of a country's or a capital's name, the line that goes with a
person, dish, animal or event), then the question as it is usually asked. The room sends each clue only
when it is due, woken by a new `tickAt` time on the room, so the name can't be read early. A pin's distance
points are multiplied by 3, 2 or 1 for the clue it was dropped on.

**Borders off** (`mapBorders`). The client outlines each country in the land's own colour, which hides the
seams and leaves the coast. No new map data was needed. The answer still lights up.

**What switches what off** (`MODE_RULES`). Elimination replaces every other way to score: it holds scoring
at "every pin", and switches hints and the speed bonus off, and it locks the number of places. Closest
wins switches hints and the speed bonus off. Hints switch the speed bonus off. Each shows its reason.

## Pinpoint: capitals, nature, food and drink, animals (2026-10-13)

Four more kinds (`lib/geo/categories.ts`), nine in all, each with at least 8 places on every continent.

**Capitals** are asked one of two ways from the same row: the city is named and the country is the answer
(scored like a country), or the country is named and the city is the answer (scored like a city). The line
under the name says which. The two forms share a `group`, as does the same city in the cities list, and a
game deals only one question from a group, so nothing gives another away. A capital is as hard as its
country. Left out: Israel and Bolivia (which city is the capital is argued or split), and most very small
states.

**Nature** is spots, scored like cities. A feature on a border is listed under one of its countries and a
pin on either side is within the free distance of it.

**Food and drink, and animals** are scored on countries: a pin in any listed country is on the answer, and
the answer reads "Peru or Chile", or "China, Mongolia, India and 9 more". Dishes whose home is argued over
are left out (hummus, baklava, borscht), and two that two countries claim list both (pavlova, pisco sour).
Animals are wild species with a range small enough to list; the countries are a simplification of where
each lives today and are the part of this most in need of review.

**Flags** (`protocol/flags.ts`). The prompt is the flag alone: the question keeps the country's name for
the answer and the difficulty, but the room sends an empty title with the picture, so nothing names it
before the reveal. Scored like a country, and as hard as its country. The pictures are the 4:3 SVGs from
the `flag-icons` package (MIT), copied whole into `dist/map/flags` at build time with its licence; a test
checks every code has a file. Each is fetched only when its question comes up. Chad and Romania, and
Indonesia and Monaco, have flags that can't be told apart, so each pair is one question and a pin in
either country counts. Afghanistan and Syria are left out: which flag is theirs is disputed or has just
changed. Some real flags carry small lettering in their arms, the country's name included (Nicaragua, El
Salvador, Paraguay); at the size shown it is not readable on a phone.

## Pinpoint: difficulty, decks, and the question's shape (2026-10-13)

**Difficulty** (`lib/geo/difficulty.ts`). Every place is easy, medium or hard. Only the easy and the hard
ones are listed, by name; the rest are medium, and the very small states are always hard. The marks are a
judgement and need a review. `mapDifficulty` is a mode (mixed by default, which deals exactly as before).
A level that can't fill the game with the kinds and continents chosen widens to its neighbours
(`MAP_LEVELS`) rather than deal a short game. Difficulty does not change the scoring.

**Preset decks** (`lib/geo/decks.ts`, `mapDeck`). A deck is a list of places by name, drawn from every
kind, at least 20 so any game length fits. It plays on the whole world. While one is chosen a rule locks
kinds, continents and difficulty (rules can now lock any setting, not only modes); the host's picks are
kept and come back when the deck is switched off. The five decks are made only of places already in the
lists.

**The question's shape.** `countries` replaces `country`: a pin inside any of them is on the answer and a
miss is measured to the nearest border, which is what animals and food will need. The reveal lights up all
of them and fits them in view. A prompt has an optional `image` (a path on this site), shown with the name
on phones and the big screen; nothing sets one yet, flags will.

**Agreed for those steps (2026-10-13).** Players vote only on modes; numbers such as timers and round
counts are the host's. Conflicts: a preset deck locks categories, region and difficulty; country zoom
switches off countries, capitals, flags, people and the continent picker; hints over time, closest wins and
team vote each switch the speed bonus off; team modes need 4 players and switch elimination off;
elimination needs 3 players and switches closest wins off. Animals score against the set of countries a
species lives in. Team average is the average of points, not of pin positions. Eliminated players keep
pinning, unscored. Hints are generated (continent, then country, then the name). Teams are dealt at random
and the host can reshuffle. Zoom starts with the United States, Europe, China, Africa, Russia, Canada and
Australia.

## In Sync

**The game is The Mind under a working name** (`mind` in the code; "In Sync" on screen is a placeholder).
Cards 1 to 100, a card more each level, played onto one pile in rising order with no talk of numbers. The
protocol went to version 13.

**2 to 8 players, with shorter games as the room grows.** The card game stops at 4 players (12, 10 and 8 levels
for 2, 3 and 4). It carries on here: 6 levels with 5 players, 5 with 6, and 4 with 7 or 8, so the last level
never needs more than a third of the deck. Lives start at one a player, capped at 5 (which is also the most
the room can hold), and stars at 1 (3 at most). Levels 2, 5 and 8 earn a star and 3, 6 and 9 a life, as in the
card game.

**The big screen is the table.** It shows the last six cards thrown down (the newest largest, each with who
threw it), the lives as heart cards, the stars, and a seat for each player with a card back for every card
they hold. Phones show only their own hand. The game runs without a big screen, but it is not made to.

**A mistake is called out.** A card played while someone else holds a lower one costs a life and throws every
lower card out. The big screen flashes, takes one of six headlines ("Sitting on it!", "Busted!"…), says who
jumped the gun, and points out each player who was caught with the cards they held, one after another. A life
card falls away. Play stops for 3.5 seconds. A phone buzzes, and says what its owner was still holding.

**Timing is the game, so the room times plays by the tap, not the arrival** (`settle` in `features/mind`):
- A play carries the device's synced clock time, trusted up to 200 ms back. Clocks are synced on joining and
  again at the start of every level.
- A play with nothing lower out there is right whatever the timing, and goes down the moment it arrives. That
  is every correct play, so the usual case has no added delay.
- A play with something lower out there waits. If the lower card was tapped within the grace (150 ms by
  default; the host can set none, or 300 ms), the two go down in the right order and nothing is lost. If it
  was tapped later than that, or not at all by the time every earlier tap could have arrived (grace + 200 ms),
  it is a mistake. So a mistake shows about a third of a second after the wrong tap.
The grace exists because the game is co-operative (forgiving a near-tie cheats nobody) and because clock sync
is only good to a few tens of milliseconds, so closer calls can't be judged honestly anyway.

**The room has no countdown in this game**, so its one alarm (`closeAt`) is used to wake it when a waiting
play runs out of time.

**You can only play your lowest card**, so a tap is "play my lowest", and the phone shows the card leaving at
once. Taps during a pause do nothing.

**A throwing star** is used when every player still holding cards has asked for it; each of them throws out
their lowest card. A request can be taken back until then, and requests are cleared by a mistake.

**Leaving.** A leaver's cards are thrown out face up and the level carries on; below 2 players the game ends.
A player who only drops their connection keeps their cards, so the room waits for them (or the host removes
them): nothing times a hand out.

**Bots count**, as people do: each waits about 0.45 s for every number between the top of the pile and its
lowest card, give or take a fifth, so they are sometimes early. They agree to any throwing star.

**Not yet:** sounds, a ready-up before each level (the host deals), and a look at how it feels on mobile data.

## Cover Names

**The game is Codenames under a working name** (`codes` in the code; "Cover Names" on screen is a
placeholder). The rules are the board game's; the word list (`core/lib/codes/words.ts`, about 400 everyday
nouns of up to nine letters) was written for this game. The protocol went to version 14.

**Teams are dealt, then open to change.** Starting the game deals two even teams at random, each with a
spymaster picked at random, so a room can go straight on. Until the host starts play (a new `codesTeams`
phase), anyone can change sides or take or leave the spymaster's seat, and the host can shuffle. Play needs
a spymaster and at least one guesser a side, so 4 players is the minimum; 12 is the most.

**A pick is a held press, not a tap.** A guesser holds a word for 0.8 seconds and the card fills as they do;
letting go early does nothing. One slip can lose this game (the assassin), so a plain tap was too easy, and
a second teammate confirming would have stalled a team of one guesser. From a keyboard or a screen reader a
first press arms the word and a second picks it. The room itself takes any pick from any guesser on the
team whose turn it is.

**Who sees the key.** `codesBoard` goes to each connection separately: a spymaster's copy carries what every
word is, and everyone else's does not, the big screen included, until the game is over. On a spymaster's
phone each word has a band of its colour and a shape (a diamond for red, a disc for blue, a cross for the
assassin), so it does not rest on colour alone.

**A clue is checked for what the room can check:** that it is one word (letters, with a hyphen or an
apostrophe inside), and that it is not a word still face down on the table. Whether a clue is otherwise fair
is left to the players, as at a table. The number is 1 to 9; the board game's clues of zero and of no limit
are left out. The team may pick one more word than the number.

**Turns.** A pick of the team's own word lets it go on; a bystander or the other team's word ends the turn
(and the other team's word counts for them, which can win them the game); the assassin loses at once. Any
guesser can end the turn after at least one pick. There is no clock unless the host sets one (60 to 180
seconds, for the clue and again for the guessing); when it runs out the turn passes.

**Coming and going.** A late joiner goes straight onto the smaller team as a guesser, since there is nothing
to wait for. If a spymaster leaves, a teammate picked at random takes the seat; a team left with one player
can't go on and the other wins.

**Bots** give stock clues, and usually pick one of their team's words (they peek, so that a game against
bots ends).

**Not yet:** the co-operative two-player game, a log of past clues on the big screen, and sounds.

## Pinpoint: the streets of Winnipeg and Brandon (2026-10-14)

**Two more places to play: a city's streets.** "Where" gains Streets of Winnipeg and Streets of Brandon
(`ZOOM_CITIES` in `protocol/src/map.ts`). Each round names a street; the map is that city's street map with
no names on it. The kinds and the borders setting are locked there (`streetsOnly`): it is streets, on a
street map. Difficulty, scoring modes, elimination, teams and hints over time all work as elsewhere; the
clues are "A street in Winnipeg", then its first letter, then the name. Streets are a new kind, `street`,
which the host never picks (`MAP_KINDS` stays the host's list; `MapKindSchema` adds it).

**Scoring.** A street is every stretch with that name, kept as open lines, so a pin is measured to the
nearest point of any of them (`nearestOnCountry` already measures to the nearest segment; a street has no
inside). Within 30 m counts as on it. Points fall away with a scale of 1.5 km in Winnipeg and 0.8 km in
Brandon, and distances are kept to ten metres and shown in metres under a kilometre (the reveal's `km` is
no longer a whole number). Bots aim relative to the scale in play, so they pin within the city.

**The map** is drawn by `client/src/map/street-map.ts`, inside the world map's own canvas, so panning,
pins, the two-part flight to the answer and the names-once-it-is-out all carry over: the land (a shade
lighter inside the city limits), rivers about as wide as they are, railways, and the streets by class,
widening with the zoom. Once the answer is out it lights up the whole street and names the streets along
straight stretches long enough to hold the name: highways and main roads at once, the rest as the map gets
close, never overlapping. The flight starts from the whole city rather than a fifth of the world.

**The data** is OpenStreetMap's (ODbL; the map carries "© OpenStreetMap contributors", and the rule book
says so). `scripts/build-street-data.mjs` turns Overpass API downloads (not kept in the repository) into
`public/map/streets-<id>.json` for the client, every street simplified to about 2.5 m, and
`streets-atlas.ts` for the room: only the streets asked for, named and at least 400 m long inside the city
limits, numbered highways left out. Easy is a hand list of streets everyone in the city knows plus the main
roads; medium the other through roads and long streets; hard the rest.

**Not yet:** other cities; a neighbourhood as a middle clue.

## Host-only access

**Hosting sits behind Cloudflare Access; playing does not.** Creating a room and the big screen live under their
own path prefixes (`/host`, `/screen/…`, `/api/host/…`) so one Access application can cover them by path while
`/ABCD` and `/api/rooms/…` stay open. The big screen moved from `/ABCD/screen` to `/screen/ABCD` because an
Access path is a prefix, not a pattern in the middle of a path.

**The big screen has its own socket.** A big screen hosts the room, so it connects on `/api/host/rooms/ABCD/ws`
(behind Access) and the room's Durable Object refuses a `role: "display"` join on the players' socket (and a
player join on the screen's). Without that, anyone with a room code could open the players' socket and take
the host role as a "screen".

**The Worker checks Access's token too.** Access only guards the hostname it is set up on: the `workers.dev`
address, or a path left off the policy, would go straight through. With `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`
set, the Worker verifies the `Cf-Access-Jwt-Assertion` token (signature against the team's published keys,
audience, issuer, expiry) on every `/api/host/…` request. Neither set means no check (local dev); only one set
refuses everything, so a half-finished setup fails closed. The two values live in the dashboard and
`keep_vars` stops a deploy from wiping them.

**Host pages are entered with a full page load.** Access signs people in on a page request, so a link from an
open page to a host-only one uses `window.location`, not the in-app `navigate`.

## Then & Now (2026-10-18)

**The game is Timeline under a working name** (`timeline` in the code; "Then & Now" on screen is a
placeholder), with Wits & Wagers folded in as a mode rather than a game of its own. 1 to 25 players, 3 to 20
cards. The protocol went to version 21.

**Everyone plays every card at once.** The card game is turn by turn, which drags with a room of people.
Here each round shows one moment to everyone, without its date, and everyone answers at the same time. The
timeline starts with one dated card and every card dealt joins it, so it grows a card a round and the gaps
narrow. The card it starts with is always an easy one, to give the room its bearings.

**Two ways to guess, as a mode.** Placing: tap the spot on the timeline where the card goes. The right spot
scores 3; once the timeline has 5 cards, one spot off scores 1 (with fewer, one off is most of the timeline,
so it would pay for nothing). A card from the same year as one already down is right either side of it.
Years: type the year, AD or BC. The closest guess scores 3, the next closest 1, and the exact year 2 more.
Closeness counts either way: unlike Wits & Wagers, going over doesn't lose.

**Bets are the Wits & Wagers part**, a mode that needs the years game and 3 players (the mode rules lock it
otherwise and say why). Once the years are in, they are laid out lowest first, the same year once with
everyone who guessed it, and each player has 20 seconds to back one (their own included). Backing a closest
year scores 2. One bet each, no odds: the board game's two chips and payout columns would need explaining
and add little to a game this quick. If everyone guessed the same year there is nothing to bet on, and the
answer shows at once. Pinpoint is to get the same mode next.

**A guess can't be changed once sent**, in either way of guessing, nor can a bet. The phone asks for a spot
and then a separate Place it, so a stray tap doesn't place the card.

**The moments** are 300, in `packages/core/src/lib/timeline/moments.ts`: Pinpoint's 85 events but the
dinosaur asteroid (nothing older than 5000 BC), and 216 new ones, more of them before 1900 to even out
Pinpoint's lean to the twentieth century, and a few from Manitoba and Canada. Each has the date as the card
shows it ("about 2560 BC", "1945–46") and the year it sorts by (a span sorts by the year it began). A test
keeps Pinpoint's dates and these the same. Each moment is easy, medium or historian by how well a mixed room
knows *when* it happened (Pinpoint's own difficulty is about *where*, so it isn't reused).

**Levels deal from overlapping pools and keep cards apart.** Easy deals easy moments, medium easy and medium
ones, historian medium and historian ones, so a hard game still has a few dates to hang the rest on. Easy
keeps every card at least 10 years from every other and medium 5 (historian allows the same year); if the
pool runs short the rest are dealt without the gap. The easy moments lean recent, so 10 years is about the
most the easy pool can keep apart for a 20-card game; 20 was tried and ran short.

**The answer shows only the cards around the new one** (two either side, with how many more there are),
on phones and the big screen. The whole timeline shows while guessing, and again at the end. A 20-card
timeline in full beside everyone's guesses doesn't fit a 1080p screen without running under the join badge.

**The big-screen game menu** is three rows now. Each card is one line where it fits, and the vote count is a
number badge rather than "3 votes", so the names keep their room; the page still fits with 25 players.

**Bots** place a card on the right spot half the time and one spot off most of the rest; their years are off
by about a tenth of how long ago it was, now and then by far more. They back the middle guess.

**Not yet:** a final name; sounds; and a review of the moments and their levels.

## Pinpoint: bets (2026-10-18)

**The Wits & Wagers betting, as a Pinpoint mode** (`mapBets`), the same idea as Then & Now's bets. Once
the pins are in, every device sees all of them on the map, with no answer yet, and everyone has 20 seconds
to back the pin they think is closest (their own included; someone who didn't pin can still bet). One bet
each, not changeable. Backing the closest pin scores 250, about a quarter of a perfect pin, so a good bet
matters without outweighing a good pin; with closest wins, where a round is worth 1 point, it scores 1. Two
pins equally close (both inside the country, say) both count. With fewer than two pins there is nothing to
bet on and the answer shows at once.

**Off with teams and in elimination**, and below 3 players, by the mode rules (each says why in setup).
With teams the pin that counts is the team's, so backing one makes little sense; in elimination there are
no points to add a bet to.

**The big screen shows the pins while the room bets**, as the phones do: the pins are no secret once they
are all in, and the bet is about reading them.

**The answer lists the bets** under the pins: who backed whose pin, and what it earned.

**Bots** back the pin nearest the answer half the time, otherwise any pin.

## On the Dial (2026-10-18)

**The game is Wavelength under a working name** (`dial` in the code; "On the Dial" on screen is a
placeholder). 2 to 25 players, 3 to 20 rounds. The protocol went to version 23.

**Everyone plays for themselves.** In Wavelength the reader's team talks it over and sets one dial
together. Here each player sets their own dial on their phone, so a room of any size plays at once and
nobody needs to talk the others round; it also works across rooms. A dial within 3 of the target (on a
dial of 0 to 100) scores 4, within 8 scores 3, within 13 scores 2: about the widths of the board game's
bands. The reader scores the room's average, rounded, so a clue that lands for everyone pays the reader
as much as a bullseye.

**The reader changes every round**, in an order dealt at random when the game starts; anyone who joins
later goes on the end. The reader has 60 seconds for a clue of up to 40 letters, then everyone else has the
host's time (30 seconds unless changed) to set the dial; a dial can't be changed once locked in. No clue in
time, or a reader who leaves before giving one, ends the round with nothing scored. Only the reader's phone
is ever sent the target, until the answer.

**The target never sits within 5 of either end**, so a clue always has room on both sides.

**The dial** is drawn as a half circle: drag across it, or use the slider under it (also the way in from a
keyboard or a screen reader). The answer shows the bands around the target and every player's needle in
their own colour.

**The scales** are 144 pairs of opposites written for the game (`packages/core/src/lib/dial/scales.ts`): 84
classic, 60 silly. Which to deal is a mode: classic, silly or both.

**Bots** read: as the reader a bot says how far towards one end the target is ("Fairly hot"), and a bot
guessing reads its own kind of clue back, give or take; for a person's clue it lands near the target.

**Not yet:** a final name; sounds; a team mode like the board game's.

## Shade Hunt (2026-10-18)

**The game is Hues and Cues under a working name** (`shade` in the code; "Shade Hunt" on screen is a
placeholder). 2 to 25 players, 3 to 20 rounds. The protocol went to version 24.

**The grid is made in code, not drawn from the board.** 24 columns by 12 rows, 288 colours
(`shadeColor` in `packages/protocol/src/shade.ts`): hue runs left to right all the way round the colour
wheel, and lightness from pale at the top to dark at the bottom. Squares are named as on the board, a row
letter and a column number (C7). The board game's 480 squares would be too small to tap on a phone.

**On a phone the grid stands on its side**: 12 squares across and 24 down, so each square is big enough
to tap, and the page scrolls. The clues stay pinned at the top while you scroll. Picking is tap a square,
then a Pick button that shows the colour picked, so a stray tap while scrolling doesn't count. The big
screen shows the grid the right way round.

**Picks are made at the same time**, so two players can pick the same square; on the board each cone
needs its own square, which only works taking turns. Every pick scores: 3 on the colour, 2 on the eight
squares around it, 1 a square further out (a 5 × 5 frame, as on the board). The cue giver scores 1 for each
pick on the colour or right next to it.

**Clues.** The first is one word; with a second clue on (a mode, on by default) the cue giver adds one of
up to two words after the first picks, and everyone picks again; both picks score, as both cones do on the
board. The room turns down a clue with a colour's name in it (red to gray, fourteen words) and says which
word; whether a clue gives away where the colour is on the grid is for the table to judge. No first clue in
time, or a cue giver who leaves, ends the round; picks already made still score.

**The cue giver changes every round**, in an order dealt at random, like On the Dial's reader. Only the
cue giver's phone is sent the target.

**The big-screen game menu** now holds thirteen games, in three rows; the lobby check still fits 25
players beside it at 1080p.

**Bots** give clues from a short list of things by hue ("Banana", "Ocean") and then how light or dark
("Deep ocean"); a bot picking reads its own kind of clue back, give or take a square, and for a person's
clue lands within two squares of the target.

**Not yet:** a final name; sounds; a check of the grid's colours with colour-blind players.

## A host passcode (2026-11-06)

**Cloudflare Access can't protect part of a `workers.dev` address.** Put on the Worker itself (a Workers
destination), it puts a sign-in in front of every page, so players scanning the QR code were asked to sign
in. Protecting only the host paths needs a custom domain, which costs money. So hosting can now be locked
with a passcode instead, for free.

**The passcode is a Worker secret, `HOST_PASSCODE`**; without it set nothing changes (local dev included).
`/host` and the big screen first ask the server whether this device may host (`GET /api/host/session`) and,
if not, ask for the passcode (`POST /api/host/login`). The right passcode gets a cookie scoped to
`/api/host`, `HttpOnly`, `SameSite=Strict`, `Secure` on https, for a year. It holds an HMAC of a fixed text keyed
with the passcode, so it never carries the passcode and changing the secret signs every device out. A cookie,
rather than a header or a query string, because a browser can't add headers to a WebSocket and a passcode in a
URL ends up in logs; the big screen's socket sends the cookie by itself.

**Guessing is slowed**, per address: five tries, then one every 30 seconds, in the isolate's memory like the
other limits. That stops someone hammering from one place; a long passcode (four or five random words) does
the rest. The comparison doesn't stop at the first wrong character.

**It sits beside the Access check**, which is unchanged: with both set, a host request needs both.

**The browser checks' stand-in server** knows the two new routes and can play a passcode, so a check covers
the gate: a wrong passcode turned down, the right one remembered across a reload, a big screen opened, and a
phone joining by the room's link without being asked.

## The host picks the game, and turns are announced (2026-12-30)

**The game vote is gone.** The room holds one pick (`pick`, Drawing Telephone until the host changes it), set by the
`pickGame` message from the host's phone or the hosting big screen. Votes on a game's modes in setup stay: they
only advise the host. The protocol version went up, so open phones are asked to refresh.

**Whose turn it is lives in one place**, `apps/client/src/turn.ts`, worked out from what each device already has, so the
server sends nothing new. The big screen's spotlight and the phone's buzz both read it. A new game that takes turns needs
one case there. Rounds where everyone writes, draws or pins at once are nobody's turn, so they don't buzz.

**iPhones can't vibrate from a web page** (Safari has no Vibration API), so a phone that can't buzz dings instead, and
every phone flashes.

## Pinpoint: a placed pin counts when time runs out (2026-12-30)

The phone used to send its unsent pin itself at the deadline, so the pin was lost if the phone had gone dark, lost its
connection or reloaded. Now each tap tells the room where the pin is (`mapPlace`), and the room counts it when time runs
out. It earns nothing for speed and counts as sent at the deadline, so handing a pin in early is still worth it. Nobody
else is told that a pin is placed. The phone still sends at the deadline, which spares everyone the grace period. The
protocol version went up to 28.
