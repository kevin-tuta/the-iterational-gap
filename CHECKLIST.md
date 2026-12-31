# Build checklist

Ticked items are built and pass their tests. Milestones follow the Coding Plan; each ends with a
gate that must pass before the next one starts. Last updated: 2026-10-12 (Imposter word grid).

To try milestone 2 on your devices, open the Drawing Lab page (or `apps/drawing-lab/dist/drawing-lab.html`).

## Setup (from you)

- [ ] Create an empty private GitHub repository and give this session access to it
- [ ] Confirm a free Cloudflare account to connect the repository to
- [ ] Pick a working name for the game (used for the repository and web address)

## Milestone 1 — Foundations ✅

- [x] Monorepo with pnpm workspaces (`packages/*`, `apps/*`)
- [x] Strict TypeScript everywhere (`strict`, `noUncheckedIndexedAccess`, no `any` in shared code)
- [x] Import-boundary rules in one file (`boundaries.json`), enforced by `scripts/check-boundaries.mjs` and ESLint
- [x] Core feature isolation: features never import each other; they talk through events
- [x] `protocol` package: every message typed, validated at runtime and versioned (`{ v, type, …payload }`)
- [x] `protocol` tests: every message round-trips; malformed and old-version messages are rejected
- [x] `core` room state machine: lobby → prompts → draw ⇄ guess → reveal → unmask → favourite → results → play again
- [x] Schedule generator for 3 to 20+ players: no player touches a chain twice; predecessor repeats minimized
- [x] Schedule regeneration for late joiners and departures
- [x] Lobby: join by name, avatars (none, gallery, drawn, selfie for this game only), reconnect tokens, display role
- [x] Host settings: generations, timers, prompt source, pack, voting mode, family mode
- [x] Host hand-off (grace period on disconnect, immediate on leave or kick); kick with ban
- [x] Timers: server deadlines with grace, auto-submit (blank included), early finish when everyone is done
- [x] Late joiners enter at the next guessing round by writing a prompt
- [x] Dropped players (blank step), players gone for good (skipped, re-planned)
- [x] Curated prompt packs (classic, silly, animals) and "surprise me" in mix mode
- [x] Family-mode filter on names, prompts, guesses and comments
- [x] Reveal: one message per story with a start time, host or originator pacing, no authorship before unmask
- [x] Quick reactions with mock votes (sent like any other, discarded by the server, counted in progress)
- [x] Unmask with authors, points and reaction counts
- [x] Final favourite vote (own steps excluded) and results with awards
- [x] Scoring with placeholder values: nailed it, funniest, clean hand-off, favourite; tied players share
- [x] Live comment log and batched emoji with rate limits
- [x] Room state is plain JSON, restorable after hibernation; one alarm drives every deadline
- [x] **Gate:** 2,160 seeded simulated games of 3–20 players (with drops, rejoins, late joins, leavers and kicks) all finish, and the routing rules hold

## Milestone 2 — Drawing engine (built; waiting for your device review)

- [x] `drawing` package: pointer input with coalesced and predicted events
- [x] Real pressure and tilt from styluses; simulated pressure from speed for fingers and mice; falls back to simulated when a pen's pressure never varies
- [x] Palm rejection: pen mode (fingers pan and zoom, touches ignored while the pen draws), second finger cancels a stray mark, large contacts ignored
- [x] Gestures: two-finger tap undo, three-finger tap redo, pinch zoom and pan
- [x] Tools: pen, pencil (seeded paper grain), marker, highlighter (multiply), brush (tapered)
- [x] Fill bucket (tolerant scanline fill that covers anti-aliased edges)
- [x] Eraser: whole-stroke and pixel modes
- [x] Shape snap (line, rectangle, ellipse, triangle): the Shapes tool, or hold still at the end of any stroke
- [x] Undo, redo (instant, from raster snapshots), clear with confirmation
- [x] Colours: named defaults, pinned swatches saved on the device, recent colours, full picker (hue, saturation/brightness, hex), eyedropper
- [x] Size and opacity
- [x] Zoom: pinch, wheel and buttons, percentage readout, fit to screen
- [x] Keyboard shortcuts on PC (tool letters, Ctrl Z / Ctrl Y, [ ] size, 1–9 opacity, + − 0 zoom, Space-drag pan)
- [x] Stroke recording in canvas-relative coordinates, size cap with point simplification
- [x] Time-lapse replay (long pauses squeezed, capped length, deterministic for synced playback)
- [x] `ui` package: design tokens and icons from the mockups
- [x] Standalone test page (`apps/drawing-lab`) with phone, tablet and PC layouts from the mockups
- [x] Automated: 31 unit tests (model, undo, size cap, shapes, timeline, fill, pressure, colours, recorded gesture traces) and 16 browser checks (multi-touch, pen pressure, palm, pinch, tools, keyboard, wheel, auto-submit)
- [ ] **Gate:** you draw on your phone, tablet and PC and replay the strokes as a time-lapse

## Milestone 3 — Room server and lobby

Server pass (done, gate passed):

- [x] Worker routing and per-IP rate limits (create room, look up room, WebSocket upgrade, origin check)
- [x] Room Durable Object as a thin adapter over `core` (`RoomDO` over `RoomHost`)
- [x] Room codes: four consonants, retried on collision
- [x] SQLite persistence (state split into rows so drawings never hit the 2 MB value cap; unchanged rows are not rewritten)
- [x] One alarm drives every deadline; empty rooms are deleted after 30 minutes
- [x] WebSocket hibernation with auto-response pings; per-connection message rate limit
- [x] Close codes carry the reason (`closeCodeFor` / `errorCodeFromClose` in `protocol`)
- [x] Unit tests for codes, rate limiter, store and `RoomHost` (`pnpm check` passes on a real machine)
- [x] **Server gate:** `pnpm install`, `pnpm check`, `pnpm server:dev`, then `pnpm server:smoke` all pass on your Mac (passed 2026-10-10)

Client pass:

- [x] QR code for the room link (SVG, drawn from the `qrcode` package's matrix; decodes in the browser check)
- [x] Client network layer (`apps/client/src/net`): clock sync (lowest-latency of ~5 `timeSync` round-trips; 4 tests, logic checked with Node) and `RoomConnection` (join, reconnect token, backoff reconnect, `wake()` for iOS resume, fatal close codes). Type-checks against `protocol`
- [x] Client: lobby screens and joining with names (React app, `apps/client`): home, name form, live player list, host Start and Remove, leave, invite sheet, reconnect banner, and a full-page message for each way a connection can end
- [x] Big-screen view (`/screen/CODE`, was `/CODE/screen`): code, QR, live roster up to 30 players, status line, screen kept awake
- [x] Host settings editor (rounds, timers, prompt source and pack, voting, family mode): changes go to the room at once and every lobby and the big screen update live
- [x] Testing bots: the host adds or removes computer players in the lobby (Settings → Testing), or starts with **Play solo with bots** on the home page
- [ ] **Gate:** several devices join one room and see each other appear live (automated version passes against the real room logic; waiting for your phones and a real big screen)

## Milestone 4 — First playable loop

- [x] Prompt, draw and guess screens with the server's countdown and auto-submit at zero (the drawing screen is the drawing lab's, mounted in the game)
- [x] Waiting screen with live progress; sitting-out and late-joiner notes
- [x] Big screen during rounds: phase, timer and progress (never anyone's work)
- [x] Wake Lock during the game on phones; a reconnect keeps the round's screen (and the drawing in progress)
- [x] Automated: a whole game in Chromium, one phone against three bots with a big screen watching, including the auto-submit (`pnpm client:e2e`)
- [ ] **Gate:** a full game runs from lobby to the last generation without stalling (passes against bots; waiting for a game with your devices)

## Milestone 5 — Reveal and voting

- [x] Stories replay step by step in lockstep on phones and the big screen (server start times, same time-lapse cap everywhere)
- [x] Nailed it / Funny reactions during playback, sent as one batch when the story ends; floating emoji
- [x] Unmask with authors, reaction counts and points; host or the story's starter paces it
- [x] Favourite vote (your own steps aren't offered) and results with ranks, awards and the favourite of the game
- [x] Play again
- [ ] **Gate:** everyone watches the same story at the same moment and the votes count correctly (automated with bots; waiting for real devices)

## Beyond the plan (requested 2026-10-10)

- [x] Thumbs 👍 +1 / 👎 −1 on every step, and ✓ Match on guesses (voted by the room, +2 to drawer and guesser); favourite vote only when the host picks it
- [x] Animate: several frames per drawing, onion skin, preview; flips at 0.5 s per frame, three times in the reveal
- [x] Music (classical, jazz, party) and sound effects on the big screen, with a mute button top right
- [x] Generations setting: 1–6 draw-and-guess pairs per story, for any number of players
- [x] Return to game after leaving by mistake (same device, or same name on another device); score kept
- [x] QR code and room code stay on the big screen throughout the game
- [x] Full-screen button (Android, computers), installable web app that opens full screen on Android
- [x] The big screen is the host whenever one is connected (settings, bots, start, remove players, Next, Play again); a phone hosts only without one
- [x] `pnpm release:check`: everything, including two browser games, before each release
- [x] GitHub check (`.github/workflows/check.yml`): the same on every push
- [x] Drawing screen fills the phone in portrait and landscape; tools only in the sheet; no zoom buttons
- [ ] iPhone finger drawing reliable (palm threshold fixed; confirm on your iPhone 17)
- [x] New frames start as a copy or blank
- [x] Next only after a step has been up 5 seconds (countdown on the button)
- [x] Time-lapse of a still drawing about 1.5 s
- [x] Lofi music theme (synthesized; Lofi Girl's own tracks aren't licensed for this) and reverb on all themes

## Game menu and Word Tiles (requested 2026-10-12)

- [x] Home page lists the games; a room's lobby is where players vote, and Start plays the game with the most votes (tie: random among the tied; no votes: Drawing Telephone)
- [x] Votes show live on every phone and on the big screen, with who voted for what and what Start will play
- [x] "Try … with bots" on the home page for each game: a room with bots, already voted for that game
- [x] Word Tiles (Bananagrams rules): hands of 21/15/11, Peel, Dump (one back, three drawn), first to go out when the bunch has fewer tiles than players
- [x] Words checked by the room at every peel against ENABLE (168,551 words of 2–15 letters); refused runs are named and marked on the board
- [x] Phone board: drag tiles or tap a tile then a square, three square sizes, layout saved to the room (a refresh restores it)
- [x] Typing: tap a square (or a tile) for a cursor with its direction shown; type to lay tiles; Tab or a second tap turns it; Backspace takes one back (never past the start of the word being typed); Esc takes the whole word back; Enter finishes
- [x] Arrow keys move the cursor; typing a letter on a tile replaces it (its own letter builds off it); with the cursor along a word, Backspace takes the word apart from its far end (shared letters stay)
- [x] Undo (button on the board, Ctrl+Z or Cmd+Z): steps back through the last 100 changes to the board
- [x] A typed letter you hold no tile for still appears, as a flat red block that is not a tile, with a red note
- [x] Tapping a tile of a word starts the cursor across that word (building off it); tap again or Tab to pick the word itself: drag it to move it whole, or **To bank** (or Delete) to return it; letters another word shares stay put
- [x] Words the list doesn't know are marked as you build: a yellow border and a "?" on the right-most tile (across) or top-most (down)
- [x] Board looks, chosen per device: Classic, Wood, Quartz, Marble, Lava
- [x] Big screen: bunch, clock and everyone's progress during play (never letters); every board at the end
- [x] Testing bots play Word Tiles by the real rules (they build grids, peel and dump)
- [x] Automated: voting, dealing, peel refusals, dump, going out, time-out, reconnect, late joiners and whole bot games (unit tests)
- [x] Host setting: the big screen shows every board live (off by default; phones never get other players' letters)
- [x] Host setting: Scrabble mode. Letter values on the tiles, premium squares (DL, TL, DW, TW) repeating every 8 squares, a live score, +25 for going out, highest score wins
- [x] Rule book on the home page and every results screen: both games' rules as the app plays them, keyword search, house rules and option-only rules labelled, and "Check a word" against the server's word list
- [x] The app is called Game Room (home page, tab title, installed app name)
- [x] The settings sheet and the lobby's summary show only the next-up game's settings (on a tied vote the host picks which tied game to set up), then the room's own: family mode and testing bots
- [x] Browser checks (`pnpm client:e2e`) pass after the home page change
- [ ] A Word Tiles browser check, and a look at the five board looks on real screens
- [ ] **Gate:** you play Word Tiles on your phone (dragging on a real touch screen) and with a few people

## Imposter (requested 2026-10-12)

- [x] In the game menu, with its own minimum (3 players) and "Try Imposter with bots" on the home page
- [x] Players write the pool of words before the first round (2 each, more when the rounds need it); the host can start early once there is a word per round
- [x] Categories: pick each word's from ten off a list of 168, or players write their own; the host can switch categories off (at least ten stay on)
- [x] Each round: a word drawn at random, the imposter drawn at random from everyone who didn't write it, and a random player named to give the first clue
- [x] The card: face down, turns as far as it is dragged, turns back on release; never sent to anyone else or to a big screen
- [x] Voting at any time, changeable; a vote to end; the countdown (60 seconds at half the room down to 5 at all of it, never lengthened, stopped below half)
- [x] Found means more votes than anyone else; scoring 1 per right vote, 1 more if found, 3 to an imposter who gets away
- [x] A round's points stay hidden while its imposter is unknown; every phone has Reveal yourself and only the imposter's does anything; every round is laid open at the end
- [x] Host setting: the live vote on the big screen (off by default)
- [x] Late joiners are dealt in from the next round; leavers' votes are dropped and their words kept; the imposter leaving ends the round
- [x] Testing bots write words, vote and vote to end
- [x] Rule book entries, with a test tying the numbers quoted to the constants
- [x] Played through by hand in the browser against bots: phone and big screen, both rounds, reveal, final results
- [x] Word grid (Chameleon) mode: 40 topic cards of sixteen words dealt by the room, no writing, anyone can be the imposter
- [x] Word grid: a found imposter's scored guess at the word (30 seconds, host can turn it off); 2 for naming it, and the votes lose their bonus
- [ ] An Imposter browser check in `pnpm client:e2e`
- [ ] **Gate:** you play Imposter with a few people in one room (the card on real touch screens, the countdown, the reveal)

## Letter Probe (requested 2026-10-12)

- [x] In the game menu, for 2 to 8 players (a per-game cap: Start is refused above it and the lobby says why)
- [x] Choosing a word: 4 to 12 letters from the word list, up to 5 dots at the ends, 12 cards at most, 120 seconds, changeable until everyone is ready
- [x] Turns: ask one opponent for a letter; a hit turns a card over, scores its slot (5/10/15) and goes again; a miss or 45 seconds passes the turn
- [x] A letter held more than once: its holder chooses the card (15 seconds, else the cheapest)
- [x] Dots can be asked for; a wrong one costs 50
- [x] Whole-word guesses by anyone at any time while 5 or more cards are hidden: +100 and the hidden cards, or −50
- [x] +50 for a word's last card; two last turns each at the last word; its owner scores what stayed hidden, +50, +100 for 5 or more
- [x] Phone and big screen show every rack as it stands; a phone also shows its owner's word
- [x] Testing bots hide words and ask for letters
- [x] Rule book entries, with a test tying the numbers quoted to the constants
- [ ] Activity cards (a host setting), and host settings for the clocks
- [ ] A Letter Probe browser check in `pnpm client:e2e`
- [ ] **Gate:** you play Letter Probe with a few people

## Fake Definitions (requested 2026-10-12)

- [x] In the game menu, for 3 to 12 players, with a host setting for the number of words (1 to 15, default 5)
- [x] 167 obscure words with definitions written for the game, kept on the server
- [x] Writing (90 seconds, changeable), picking (60 seconds, changeable, never your own), then the reveal: the real one, who wrote each fake, who picked what
- [x] The same fake from two players counts once, for both; writing the real definition scores 3 and sits out the pick
- [x] Scoring: 2 for the real one, 1 per player fooled
- [x] Phone and big-screen views, testing bots, rule book entries with a numbers test, room tests
- [ ] A final name (Fake Definitions is a placeholder)
- [ ] A browser check in `pnpm client:e2e`
- [ ] **Gate:** you play it with a few people

## Who Wrote That? (requested 2026-10-12)

- [x] In the game menu, for 3 to 12 players, with a host setting for the number of prompts (1 to 15, default 5)
- [x] 120 prompts written for the game
- [x] Writing (90 seconds, changeable), then turns matching an answer to its writer (45 seconds a guess)
- [x] A right guess scores 1, puts that writer out and goes again; a wrong one passes the turn; the last writer unmatched scores 6
- [x] Fewer than three answers: the round is shown with no points
- [x] Phone and big-screen views, testing bots, rule book entries with a numbers test, room tests
- [ ] A final name (Who Wrote That? is a placeholder)
- [ ] A browser check in `pnpm client:e2e`
- [ ] **Gate:** you play it with a few people

## Patchwork (requested 2026-10-12)

- [x] In the game menu, for 2 to 16 players, with host settings for the sheet (2 × 2 to 4 × 4, default 2 × 3), the time to draw a square (30 to 120 seconds, default 60) and the number of games (1 to 5, default 1)
- [x] Everyone writes a prompt (60 seconds, changeable, or the room deals one); each prompt gets a sheet
- [x] A turn per square, everyone drawing at once: your own sheet first, then other people's, never the same sheet twice running
- [x] The room picks the square (next to drawn ones), and the drawing screen shows where it sits and the edge of each drawn neighbour
- [x] The reveal: each sheet plays square by square as a time-lapse, in step on every device
- [x] Rating from 0 to 5 by everyone but the prompt's writer; everyone who drew scores 10 a star, the writer 2 a star more
- [x] Scores carry across the games; late joiners play from the next game; a leaver's sheet is finished by the rest
- [x] Phone and big-screen views, testing bots, rule book entries with a numbers test, room tests
- [x] A browser check in `pnpm client:e2e`, on four phones: iPhone 15 upright and sideways, iPhone SE, Pixel 7 (`e2e/phones.e2e.ts`)
- [ ] A final name (Patchwork is a placeholder)
- [ ] **Gate:** you play it with a few people

## Pinpoint (requested 2026-10-12)

- [x] In the game menu, for 1 to 25 players, with host settings for the number of places (3 to 20, default 8), the time to pin (10 to 60 seconds, default 30), the pause before the map opens (0 to 10 seconds, default 2), the kinds of place, and the continents
- [x] Five kinds: countries, cities, buildings and landmarks, historic events, and the country a famous person was born in
- [x] A bundled map: country borders only, no names, three levels of detail so it stays sharp zoomed in (Natural Earth, public domain)
- [x] Phones: the prompt alone, then the map (always zoomed out), drag and pinch to move, tap to pin, a button to hand it in
- [x] Scoring by distance (anywhere inside a country counts) with a smaller bonus for speed; a miss costs more with one continent in play
- [x] The answer: the map moves to it and shows every pin with a line, the distance and the points; the big screen shows the same
- [x] About 190 countries, 190 cities, 100 buildings, 85 events and 150 people, with a test that every spot is in the country it names
- [x] Testing bots, rule book entries with a numbers test, room tests, a round on four phones in `pnpm client:e2e`
- [x] A host switch for the speed bonus (on by default): off, the time to pin still applies and only distance scores
- [ ] You review the lists of places (`packages/core/src/lib/geo/places.ts`)
- [ ] A final name (Pinpoint is a placeholder)
- [ ] **Gate:** you play it with a few people

## In Sync (requested 2026-10-12)

- [x] In the game menu, for 2 to 8 players: cards 1 to 100, a card more each level, fewer levels with more players (12 with 2 down to 4 with 7 or 8)
- [x] Phones hold the hand and play the lowest card with a tap; the big screen is the table, with the last cards thrown down and who threw them
- [x] A mistake (a card played while someone holds a lower one) costs a life, throws the lower cards out, and is called out on the big screen with who was holding what
- [x] Plays are timed from the tap, not the arrival, and near-ties are forgiven (host setting: strict, 0.15 s, 0.3 s)
- [x] Throwing stars (by agreement), lives and stars earned by finishing levels, a win at the last level
- [x] Clocks re-synced at every level; a pause after each deal and each mistake
- [x] Testing bots that count, rule book entries with a numbers test, room tests, a browser check with fixed hands
- [ ] A final name (In Sync is a placeholder for The Mind)
- [ ] Sounds for a card landing and for a mistake
- [ ] **Gate:** you play it with a few people, some of them on mobile data

## Cover Names (requested 2026-10-12)

- [x] In the game menu, for 4 to 12 players in two teams, with an optional turn clock (none, or 60 to 180 seconds)
- [x] Teams dealt at random, each with a spymaster; anyone can change sides or take the spymaster's seat; the host can shuffle and starts play
- [x] 25 words from a list of about 400 written for the game: 9 and 8 for the teams, 7 bystanders, 1 assassin
- [x] Spymasters' phones show the key and take a one-word clue with a number (checked: one word, not on the table)
- [x] Guessers pick a word by holding it for 0.8 seconds, so a stray tap can't lose the game; any guesser can end the turn after a pick
- [x] The big screen shows the table, the clue and whose turn it is, and the key only once the game is over
- [x] Late joiners go onto the smaller team; a leaving spymaster is replaced; a team down to one player loses
- [x] Testing bots, rule book entries with a numbers test, room tests, a browser check with four phones and a big screen
- [ ] A final name (Cover Names is a placeholder for Codenames)
- [ ] **Gate:** you play it with a few people

## Then & Now (requested 2026-10-17)

- [x] In the game menu, for 1 to 25 players, 3 to 20 cards (8 unless the host changes it), 15 to 90 seconds a card
- [x] A timeline that starts with one dated card and takes every card dealt; everyone answers each card at once
- [x] Placing (tap the spot, then Place it) or guessing the year (AD or BC), as a mode
- [x] Bets on whose year is closest (the Wits & Wagers part), as a mode for the years game with 3 or more players
- [x] Easy, medium and historian levels, with cards kept 10 and 5 years apart in the first two
- [x] 300 moments, Pinpoint's events among them (a test keeps their dates the same), none older than 5000 BC
- [x] Testing bots, rule book entries with a numbers test, room tests, a browser check with three phones and a big screen
- [x] Bets in Pinpoint too, as a mode: back the pin you think is closest (250, or a round's point with closest wins); off with teams and in elimination
- [ ] You review the moments and their levels (`packages/core/src/lib/timeline/moments.ts`)
- [ ] A final name (Then & Now is a placeholder for Timeline)
- [ ] **Gate:** you play it with a few people

## On the Dial (requested 2026-10-17)

- [x] In the game menu, for 2 to 25 players, 3 to 20 rounds (8 unless the host changes it), 15 to 60 seconds to turn the dial
- [x] A reader each round, in turn, who alone sees the target and gives a clue; everyone else sets their own dial
- [x] Scoring by how close (4, 3 or 2), and the reader scores the room's average
- [x] A half-circle dial to drag, with a slider under it; the answer shows the target's bands and every needle
- [x] 144 scales, classic and silly, as a mode
- [x] Testing bots, rule book entries with a numbers test, room tests, a browser check with three phones and a big screen
- [ ] A final name (On the Dial is a placeholder for Wavelength)
- [ ] **Gate:** you play it with a few people

## Shade Hunt (requested 2026-10-17)

- [x] In the game menu, for 2 to 25 players, 3 to 20 rounds (8 unless the host changes it), 15 to 60 seconds to pick
- [x] A grid of 288 colours made in code; on a phone it stands on its side so squares are big enough to tap
- [x] A cue giver each round, in turn, who alone sees the colour; a one-word clue, no colour names
- [x] A second clue of up to two words and a second pick, as a mode (on by default); both picks score
- [x] Scoring 3, 2, 1 by how close; the cue giver scores for each pick on it or next to it
- [x] Testing bots, rule book entries with a numbers test, room tests, a browser check with three phones and a big screen
- [ ] A final name (Shade Hunt is a placeholder for Hues and Cues)
- [ ] A check of the colours with colour-blind players
- [ ] **Gate:** you play it with a few people

## The room: names, the vote, and setup (requested 2026-10-13)

- [x] A device is asked for a name once: a new room takes the name it used last, and a name can be changed in the lobby
- [x] The lobby is the roster and the game vote; the host closes the vote (bots are added here)
- [x] Setup, after the vote: everyone sees the chosen game's options, only the host changes them, starts the game, or goes back to the vote
- [x] Modes declared as data (`packages/protocol/src/modes.ts`), with rules for the ones that don't go together: a locked mode shows why, and plays switched off
- [x] Players vote on a game's modes in setup; the host decides, and can take the room's picks in one tap
- [x] 2026-12-30: no more game vote; the host picks the game, on their phone or the big screen (modes are still voted on in setup)
- [x] 2026-12-30: the big screen changes the host at any time, from everyone connected
- [x] 2026-12-30: whose turn it is, in the spotlight on the big screen; their phone buzzes (iPhones, which can't, ding and flash)
- [ ] Timers, round counts and lists declared as data too (they are still written by hand per game)
- [x] Pinpoint: every place marked easy, medium or hard, and a difficulty mode (widens when there are too few places)
- [x] Pinpoint: preset decks (Ancient world, Battles and wars, Sport, Science and discovery, Arts and music), which lock kinds, continents and difficulty
- [x] Pinpoint groundwork: an answer can be any of several countries; a prompt can carry a picture
- [ ] You review the difficulty marks (`packages/core/src/lib/geo/difficulty.ts`) and the decks (`decks.ts`)
- [x] Pinpoint categories: capitals (asked either way round), natural features, food and drink, animals; about 160 capitals, 100 features, 115 dishes and 85 animals, each tested against the outlines
- [x] Pinpoint category: flags, shown with no name, for about 190 countries (pictures from the flag-icons package, MIT); look-alike flags are one question
- [ ] You review the new lists (`packages/core/src/lib/geo/categories.ts`), the animals' countries above all
- [x] Pinpoint modes: closest wins, elimination (3 or more players, lasts until one is left), hints over time (three clues, worth ×3, ×2, ×1), borders off; the ones that clash switch each other off and say why
- [x] Pinpoint teams (4 or more players, 2 to 4 teams): nearest pin, average, or a vote on which pin counts; dealt at random, shown in setup, and the host can shuffle them
- [x] Pinpoint zoom: Europe and Africa (the continent), and the United States, Canada, China, Russia and Australia with their states and provinces drawn and asked for, and a deeper list of each country's own places
- [x] Pinpoint reveal: the map centres on the answer from far out, then zooms in; country names, then lakes, rivers and cities appear on the way
- [ ] You review the regions and the countries' own places (`packages/core/src/lib/geo/regions.ts`, `zoom-places.ts`)
- [ ] Not yet: state and province capitals; the part of Russia past the date line has no region borders drawn

## Milestone 6 — Extras

- [ ] Late-joiner and host hand-off screens
- [ ] Comment log UI
- [ ] Avatars: selfie capture, drawn avatars, gallery in R2
- [x] Family mode toggle UI (in the host's Settings sheet)
- [ ] GIF export (in a background worker)

## Milestone 7 — Polish

- [ ] Budget-phone performance pass
- [ ] Free-tier usage checks and the "daily limit reached" screen
- [ ] Accessibility pass
- [ ] Score tuning from playtests
