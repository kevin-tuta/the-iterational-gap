# Restricting hosting

Only people you allow can start a room or run a big screen. Anyone with a room code can still join and play
without signing in. There are two ways to do it:

- **A host passcode** (free, works on the `workers.dev` address). Hosts type a passcode once on each device.
  See [the host passcode](#the-host-passcode) below.
- **Cloudflare Access** (a real sign-in, but it needs a custom domain). See [Cloudflare Access](#cloudflare-access).

Don't put Cloudflare Access on the Worker's own `workers.dev` address (a **Workers** destination, "A Worker's
production and preview URLs"): that protects every page, so players are asked to sign in too.

## The host passcode

The Worker reads a secret, `HOST_PASSCODE`. With it set, `/host` and the big screen ask for the passcode once
on each device; the Worker then remembers the device with a cookie that only works for the host-only paths
and holds a keyed hash of the passcode, not the passcode itself. Players are never asked. Five wrong tries
from one address, then one every 30 seconds.

### Setup

1. **Pick a passcode** that is long and hard to guess: four or five random words works well
   (`lantern otter maple seven`). Spaces are fine; spaces at either end are ignored; letters must match in case.
2. **Set it on the Worker.** In the Cloudflare dashboard open **Workers & Pages → your Worker → Settings →
   Variables and Secrets → Add**. Type **Secret**, name `HOST_PASSCODE`, value your passcode. Save (and deploy,
   if the dashboard asks).
   - Or from a terminal: `pnpm --filter @dtg/server exec wrangler secret put HOST_PASSCODE`.
   - Deploys keep it: secrets aren't in `wrangler.jsonc`.
3. **Deploy the version with the passcode** (`pnpm run deploy`) if you haven't since it was added.
4. **Remove Cloudflare Access from the Worker**, if you had it on the `workers.dev` address: delete that Access
   application (or its Workers destination) under **Zero Trust → Access → Applications**. Do this *after* steps
   2 and 3, so hosting is never left open.

### Check it

1. In a private window, open `https://<your-worker>.workers.dev/host`. It should ask for the passcode; a wrong
   one is turned down, the right one opens the host page.
2. Start a big screen. On a phone that has never hosted, scan its QR code. You should get the "Join room" box,
   with no passcode and no sign-in.
3. `curl -X POST https://<your-worker>.workers.dev/api/host/rooms` should answer `401 {"error":"passcode"}`.

### Changing it, or signing devices out

Set a new value for `HOST_PASSCODE`. Every device has to enter the new one; the old cookies stop working at once.

## Cloudflare Access

### What is host only

| Path | What it is |
| --- | --- |
| `/host` | The page that starts a room: host on this device, use as the big screen, or try a game with bots |
| `/screen/ABCD` | The big screen for room ABCD (the old `/ABCD/screen` link forwards here) |
| `/api/host/rooms` | Creating a room |
| `/api/host/session`, `/api/host/login` | Whether this device may host, and the host passcode |
| `/api/host/rooms/ABCD/ws` | A big screen's connection to its room |

Everything else stays open: `/`, `/ABCD` (a player), `/api/rooms/…` (a player's connection, room lookups),
`/api/words/…`, `/api/health`. The room also turns away a big screen that tries to come in on a player's
connection, so a room code alone can't be used to take over as host.

### Setup

You need the game on a **custom domain** in your Cloudflare account (e.g. `game.example.com`). Access can't
protect only part of a `workers.dev` address.

#### 1. Create the Access application

In the Cloudflare dashboard, open **Zero Trust → Access → Applications → Add an application → Self-hosted**.

- **Name**: e.g. Game Room hosts.
- **Session duration**: 24 hours or more. A big screen runs for hours, and once the session runs out it can't
  reconnect until someone refreshes and signs in again.
- **Public hostnames / destinations**: add three, all with your game's domain:
  - path `host`
  - path `screen/*`
  - path `api/host/*`

  Keep all three in **one** application. Then one sign-in covers both the host page and the big screen.
- **Policy**: Action **Allow**. Include **Emails** (list your hosts) or **Emails ending in** (a whole domain), or
  an Access group.
- **Login method**: One-time PIN (a code sent by email) works without any other setup.

Save it, then open the application again and copy its **Application Audience (AUD) Tag**.

Your **team domain** is under **Zero Trust → Settings** (it looks like `yourteam.cloudflareaccess.com`).

#### 2. Let the Worker check Access too

Access only guards the domain it is set up on. If the Worker is also reachable some other way (its
`workers.dev` address, say), someone could go around it. So the Worker checks the token Access adds to
each host-only request.

In **Workers & Pages → drawing-telephone-game → Settings → Variables and Secrets**, add two text variables:

| Name | Value |
| --- | --- |
| `ACCESS_TEAM_DOMAIN` | `yourteam.cloudflareaccess.com` |
| `ACCESS_AUD` | the AUD tag from step 1 |

Deploys keep these (`keep_vars` in `wrangler.jsonc`). If neither variable is set, the Worker does no check, which
is how `pnpm server:dev` runs locally. If only one is set, every host-only request is refused.

You can also turn the `workers.dev` address off under **Settings → Domains & Routes**. That isn't needed once
the variables are set.

#### 3. Check it

1. In a private window, open `https://game.example.com/` and choose **Host a game**. You should get the Access sign-in.
   A permitted email gets in. Any other email is refused.
2. In a private window, open a room's player link (`/ABCD`). It should open with no sign-in.
3. `curl -X POST https://<your-worker>.workers.dev/api/host/rooms` should answer `403 {"error":"forbidden"}`.

### Adding or removing hosts

Edit the policy on the Access application. You don't need to redeploy. Someone you remove keeps access until
their current session runs out, unless you revoke it under **Zero Trust → My Team → Users**.
