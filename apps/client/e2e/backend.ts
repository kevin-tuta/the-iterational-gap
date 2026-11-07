/**
 * The fake backend the browser checks run against: the REAL room logic from @dtg/core behind a tiny
 * Node HTTP server (the /api calls and the built client) and Playwright-intercepted WebSockets wired
 * straight into `Room.handle`. Only the Cloudflare adapter is stood in for (that is `pnpm server:smoke`).
 * Like the Durable Object, it fires each room's alarm when it is due, so timers and bots run.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { BrowserContext, WebSocketRoute } from "playwright";
import { Room, type RoomOutput } from "@dtg/core";
import { closeCodeFor } from "@dtg/protocol";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "dist");

export interface RoomEntry {
  room: Room;
  sockets: Map<string, WebSocketRoute>;
}

/** `passcode`: stand in for the Worker's host passcode (HOST_PASSCODE): host-only calls then need the cookie that signing in sets. */
export async function startBackend(opts: { codes: string[]; seed?: number; passcode?: string }) {
  const rooms = new Map<string, RoomEntry>();
  let nextCode = 0;
  let connSeq = 0;

  const deliver = (code: string, outputs: RoomOutput[]): void => {
    const entry = rooms.get(code);
    if (!entry) return;
    for (const o of outputs) {
      const ws = entry.sockets.get(o.conn);
      if (!ws) continue;
      if (o.type === "send") {
        if (process.env.E2E_DEBUG && o.message.type === "error") console.log(`[room ${code}] error to ${o.conn}: ${o.message.code} ${o.message.message}`);
        ws.send(JSON.stringify(o.message));
      }
      else {
        entry.sockets.delete(o.conn);
        ws.close({ code: closeCodeFor(o.code), reason: o.reason });
      }
    }
  };
  const feed = (code: string, conn: string, data: unknown): void => {
    const entry = rooms.get(code);
    if (entry) deliver(code, entry.room.handle({ type: "message", conn, data: JSON.stringify(data) }, Date.now()));
  };

  // The Durable Object's one alarm, per room.
  const alarms = setInterval(() => {
    for (const [code, entry] of rooms) {
      const at = entry.room.nextAlarm();
      if (at !== null && Date.now() >= at) deliver(code, entry.room.handle({ type: "alarm" }, Date.now()));
    }
  }, 50);

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const signedIn = opts.passcode === undefined || /(?:^|;\s*)dtg_host=ok(?:;|$)/.test(req.headers.cookie ?? "");
    if (url.pathname === "/api/host/session") return json(200, { ok: signedIn, passcode: opts.passcode !== undefined });
    if (url.pathname === "/api/host/login" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk: Buffer) => (body += chunk.toString()));
      req.on("end", () => {
        const typed = (JSON.parse(body || "{}") as { passcode?: string }).passcode?.trim();
        if (opts.passcode === undefined || typed !== opts.passcode) return json(401, { error: "wrongPasscode" });
        res.writeHead(200, { "content-type": "application/json", "set-cookie": "dtg_host=ok; Path=/api/host; HttpOnly; SameSite=Strict" });
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }
    if (url.pathname.startsWith("/api/host/") && !signedIn) return json(401, { error: "passcode" });
    if (url.pathname === "/api/host/rooms" && req.method === "POST") {
      const code = opts.codes[nextCode++]!;
      rooms.set(code, { room: Room.create({ seed: (opts.seed ?? 7) + nextCode }), sockets: new Map() });
      return json(200, { code });
    }
    const m = /^\/api\/rooms\/([A-Z]{4})$/.exec(url.pathname);
    if (m) return json(200, { exists: rooms.has(m[1]!) });
    // Static files, with the single-page fallback the Worker's asset config provides.
    let file = join(dist, url.pathname);
    if (!existsSync(file) || extname(file) === "") file = join(dist, "index.html");
    const type = { ".js": "text/javascript", ".json": "application/json", ".html": "text/html", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" }[extname(file)] ?? "application/octet-stream";
    res.writeHead(200, { "content-type": type });
    res.end(readFileSync(file));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  async function wire(ctx: BrowserContext): Promise<void> {
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    // Players' sockets and big screens' (host-only) sockets; the real server also checks which may join as what.
    await ctx.routeWebSocket(/\/api\/(host\/)?rooms\/[A-Z]{4}\/ws/, (ws) => {
      const code = /\/rooms\/([A-Z]{4})\/ws/.exec(ws.url())![1]!;
      const conn = `c${++connSeq}`;
      const entry = rooms.get(code);
      if (!entry) return void ws.close({ code: 1006 });
      entry.sockets.set(conn, ws);
      ws.onMessage((data) => {
        const text = String(data);
        if (process.env.E2E_DEBUG && !text.includes("timeSync")) console.log(`[ws ${conn}] ${text.slice(0, 90)} (${text.length} chars)`);
        try {
          feed(code, conn, JSON.parse(text));
        } catch (e) {
          console.log(`[room ${code}] threw on a message from ${conn}:`, e);
        }
      });
      ws.onClose(() => {
        if (entry.sockets.delete(conn)) deliver(code, entry.room.handle({ type: "close", conn }, Date.now()));
      });
    });
  }

  return {
    origin,
    rooms,
    feed,
    wire,
    close(): void {
      clearInterval(alarms);
      server.close();
    },
  };
}
