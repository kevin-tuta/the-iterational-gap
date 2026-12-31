# Game Room

A room of browser party games. Players join a room; the host picks a game in the lobby, sets its options,
and starts it. Fifteen games so far: **Drawing Telephone**, **Word Tiles** (Bananagrams rules), **Imposter** (a bluffing game
played out loud; the app deals the cards, takes the vote and keeps score), **Letter Probe** (hide a word,
take turns asking each other for letters) **Fake Definitions** (make up a meaning for an obscure word, then
spot the real one), **Who Wrote That?** (answer a prompt unsigned, then work out who wrote what), **Patchwork**
(one picture drawn a square at a time by different people, then rated), **Pinpoint** (drop a pin on a blank
world map for a country, a city, a capital, a building, a natural feature, an event, or the country of a famous person, a dish, an animal or a flag), **In Sync** (The Mind:
play numbered cards in rising order together, without a word), **Cover Names** (Codenames: two teams, one-word
clues from each spymaster, and an assassin to avoid), **Then & Now** (Timeline: put moments in history in
order on a growing timeline, or guess their years and bet on whose guess is closest), **On the Dial**
(Wavelength: one player clues where a hidden target sits between two opposites, everyone else turns a dial),
**Shade Hunt** (Hues and Cues: clue one colour of hundreds in a word or two, and everyone tries to pick it out),
**Hex Harvest** (a trading and building game on a board of hexes: collect resources, trade, build roads, settlements and cities; see `docs/HEX-HARVEST.md`) and
**Tile Towns** (lay square tiles to build roads, cities, monasteries and fields, and score with your followers; see `docs/TILE-TOWNS.md`). See `docs/DECISIONS.md`.

Drawing Telephone is a party game where prompts mutate as they pass between players as drawings and guesses,
then every chain is replayed as a time-lapse story. See `docs/` for the Design Plan, Coding Plan
and mockups, `CHECKLIST.md` for build progress, and `docs/DECISIONS.md` for choices made while
building.

## Layout

```
packages/
  protocol/   Message and state types, runtime validation, version — the contract
  core/       Pure game logic: room state machine, schedule generator, late joins, voting,
              scoring, comments. No I/O, no Cloudflare.
    src/features/   lobby, rounds, late-join, reveal, voting, scoring, comments (never import each other)
    src/lib/        schedule generator, prompt packs, text filter and matching
    src/shared/     state types, events, rng, view helpers
    src/room/       the Room class that composes the features
    src/testing/    harness and whole-game simulator
  drawing/    Canvas engine: input, pressure, palm rejection, gestures, tools, colours, undo,
              zoom, stroke model, rendering, time-lapse replay (plain TypeScript, no framework)
  ui/         Design tokens and icons from the mockups
apps/
  drawing-lab/  Standalone drawing test page (milestone 2); dist/drawing-lab.html opens offline
  server/       Cloudflare Worker + room Durable Object: RoomHost holds the logic, RoomDO is the Cloudflare adapter (milestone 3)
  client/       React web app: lobby and game picker, the chosen game's setup, the prompt/draw/guess rounds, the synced reveal,
                voting and results, on phones and the big screen; testing bots for solo play
boundaries.json   Which package may import which (single source of truth)
```

## Commands

Requires Node 22+ and pnpm.

```sh
pnpm install
pnpm check        # typecheck + lint + boundaries + tests
pnpm release:check  # everything: check, build the client, then play whole games in Chromium (run before every release)
                    # GitHub runs the same on every push (.github/workflows/check.yml): ✓ or ✗ next to each commit
pnpm test         # Vitest: protocol, core unit tests, schedule tests, 2,160 simulated games
pnpm boundaries   # import-boundary check only (needs no install beyond TypeScript)
pnpm drawing:dev  # drawing lab on http://localhost:5173 (phones on the same Wi-Fi use your computer's IP)
pnpm drawing:build && pnpm --filter @dtg/drawing-lab e2e   # browser checks (Playwright)
pnpm server:dev   # Worker + room Durable Object on http://localhost:8787 (wrangler, no account needed)
pnpm server:smoke # with server:dev running: creates a room, joins two players, checks reconnect
pnpm client:build # builds apps/client/dist (the Worker serves it, so build before server:dev)
pnpm client:dev   # same, rebuilding on every change (refresh the page to pick it up)
pnpm run deploy   # builds the client, then deploys the Worker (Cloudflare runs this; plain `pnpm deploy` is a different pnpm command)
pnpm client:e2e   # Playwright: the lobby check, then a whole solo game against bots (phone + big screen)
                  # then In Sync with two phones and a big screen (a mistake called out, a throwing star),
                  # Cover Names with four phones and a big screen (teams, the key, a clue, hold to pick),
                  # Then & Now with three phones and a big screen (years and bets), then placing on one phone,
                  # On the Dial with three phones and a big screen (a clue, a dragged dial, the answer),
                  # Shade Hunt with three phones and a big screen (both clues, picks, the answer),
                  # Hex Harvest with three iPhone SE phones and a big screen (setup, a roll, an offer accepted, a road),
                  # Tile Towns with two phones and a big screen (a game in each tile art, a city scored, the end, then 3x tiles with hands),
                  # Letter Probe with two phones and a big screen (the host changed, whose turn it is, the letter keys),
                  # and Patchwork and Pinpoint on four phones: iPhones in WebKit (Safari's engine), an Android in Chromium.
                  # First time: pnpm --filter @dtg/client exec playwright install chromium webkit
```

### Playing on your own (testing bots)

```sh
pnpm client:build
pnpm server:dev
```

Open `http://localhost:8787/host` and choose **Try Drawing Telephone with bots**, **Try Word Tiles with bots**, **Try Imposter with bots** or **Try Letter Probe with bots**: you
get a room with bots, with that game already picked, and are its host. Press **Next: game options**, then **Start game**. Bots write prompts, draw quick doodles (sometimes little animations), make (often wrong) guesses, vote
👍/👎 and judge matches, a few seconds after each round starts, so a round ends as soon as you hand in. As host you can add or remove bots any time in the
lobby under **Testing**. Open `http://localhost:8787/screen/CODE` in a second window to watch the
big screen too.

### Trying the lobby

```sh
pnpm client:build
pnpm server:dev:lan        # wrangler on http://0.0.0.0:8787 so phones on your Wi-Fi can reach it
```

Open `http://localhost:8787` on the computer and choose **Use this screen as the big screen**. A page open at
`localhost` can't give phones a usable QR code, so the big screen asks for the computer's network address (for
example `192.168.1.20:8787`); type it once and it is remembered. Phones scan the QR code, type a name, and
appear on the big screen. The big screen hosts: it picks the game, sets the game's options, starts the game, and paces the
reveal (Next, or Space / → on its keyboard). The first player to join holds the host crown too, so their phone has the same
buttons (Next, Start, "Lobby" to end a game early) and nobody has to walk over to the big screen; the big screen can hand the
crown to anyone connected, in the lobby or mid-game (the crown menu, top right, or the crown button on their tile). Without a big screen, the crown holder hosts alone.

### Suggestion box

In the lobby, under the games, players can send a game idea, a feature request or a bug. They are kept for good, across
rooms, in their own Durable Object (`apps/server/src/suggestions-do.ts`). The owner reads and deletes them at `/suggestions`
(host only, like `/host`).

### Music folder

Songs dropped into `music/<Genre>/<Playlist>/` show up in the big screen's music menu next to the built-in tunes, in
file-name order or shuffled, with a "Next song" button. The build copies them into the app (`pnpm client:build`; with
`pnpm client:dev` new songs appear on the next refresh). They are not stored in git; `pnpm deploy` from the machine that
has them uploads them. See `music/README.md`.

Note: this snapshot was built and verified in an environment without npm registry access, so
there is no `pnpm-lock.yaml` yet; `pnpm install` creates it. Tests were run with Bun's
Vitest-compatible runner and type-checked with TypeScript 6; ESLint itself was not run (the
boundary script enforces the same import rules).

## Who can host

Starting a room, the "try with bots" rooms and the big screen are host only; joining as a player is open to
anyone with the code. When deployed, Cloudflare Access decides who counts as a host: see `docs/ACCESS.md`.
Locally (`pnpm server:dev`) there is no sign-in.

## Using the core from an adapter

```ts
import { Room } from "@dtg/core";

const room = Room.create({ seed: crypto.getRandomValues(new Uint32Array(1))[0]! });
const outputs = room.handle({ type: "message", conn: "ws-1", data: rawJson }, Date.now());
// outputs: { type: "send", conn, message } | { type: "close", conn, code, reason }
// persist room.state (plain JSON); set one alarm at room.nextAlarm()
```
