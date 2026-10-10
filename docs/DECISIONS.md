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

**Three pages, no router library.** `/` (host, join, big screen), `/ABCD` (a player), `/ABCD/screen` (the big
screen for room ABCD). The client only checks that a code is four letters; the server decides whether a room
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


## 2026-10-10 — Name, reconnection, focus mode, settings and avatars

**Name.** The game is called *The Iterational Gap* (Worker `the-iterational-gap`, so the address is
`the-iterational-gap.<subdomain>.workers.dev`). Internal package names (`@dtg/…`) and storage keys (`dtg:…`)
keep the old prefix: players never see them, and changing the keys would forget saved seats and avatars.

**A seat survives the tab.** The reconnect token and name are written to both sessionStorage (this tab) and
localStorage (this device). A new tab with no seat of its own adopts the device's seat, unless another open tab
answers on a BroadcastChannel that it holds it (`seat-presence.ts`). On a phone the old tab is closed or
suspended and never answers, so re-scanning the QR code drops the player straight back in; on a computer with
several test tabs the live tabs answer, and the new tab asks for a name (with "Continue as … here").

**Dropped players come back as themselves.** A player removed for missing two rounds (or who left) and returns
with their token gets their id, name, avatar and score back, and re-enters like a late joiner at the next
guessing round that leaves room for a drawing. Their name is made unique again if someone took it meanwhile.

**Progress on (re)join.** Every join and rejoin also receives the round's `progress`, so a reloaded big screen
shows "1 / 3" straight away instead of waiting for the next submission.

**Focus mode.** During a game: back asks "Leave the game?" (a spare history entry absorbs it), closing or
reloading warns, and pinch/double-tap zoom, pull-to-refresh, edge-swipe, long-press menus and text selection are
off (`html.guarded`). The screen stays awake for players too. Where the Fullscreen API exists (Android, iPad,
computers) there is a Play full screen button and, in a game, a one-tap bar to go back in. iPhones have no page
full screen, so the client is also an installable Home Screen app (manifest and icons written by `build.mjs`);
iPhone players see a tip on the join screen. The Home Screen app has its own storage, so the tip says to join
from inside it.

**Host settings screen.** A Settings sheet in the host's lobby edits every setting live (each tap is an
`updateSettings`; what is shown always comes from the room). It explains the round cap (one round per player,
minimum 3) and hides the writing timer when prompts come from a pack.

**Avatars: draw or pick, no photos.** Selfies were removed from the protocol: nothing personal leaves the
device. Players pick one of 16 ready-made avatars (original SVG characters in `preset-avatars.ts`; only the id
travels) or draw one with the drawing engine. Drawn avatars are compacted by `avatarDrawing` (visible ops only,
no timing, rounded, simplified) to at most `LIMITS.maxAvatarChars` (10,000 characters), because every roster
update carries every avatar; worst case is about 300 KB for a full room. `setAvatar` changes it at any time,
at most once a second. The device remembers its avatar in localStorage and offers it in every new room. The
shared gallery of drawn avatars (R2) is still to come.
