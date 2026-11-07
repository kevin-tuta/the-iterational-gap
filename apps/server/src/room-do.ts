import { DurableObject } from "cloudflare:workers";
import type { AccessEnv } from "./access.js";
import type { PasscodeEnv } from "./passcode.js";
import { RoomHost, type SocketKind, type Sockets } from "./room-host.js";
import { ChunkedStore, type Rows } from "./store.js";
import type { SuggestionsDO } from "./suggestions-do.js";

export interface Env extends AccessEnv, PasscodeEnv {
  ROOM: DurableObjectNamespace<RoomDO>;
  SUGGESTIONS: DurableObjectNamespace<SuggestionsDO>;
}

/** More sockets than this in one room (players and big screens together) are refused. */
const MAX_SOCKETS = 64;

interface Attachment {
  conn: string;
  /** Came in on the host-only path (behind Cloudflare Access), so it may join as a big screen. */
  screen?: boolean;
}

const attachmentOf = (ws: WebSocket): Attachment | null => ws.deserializeAttachment() as Attachment | null;
const connOf = (ws: WebSocket): string | null => attachmentOf(ws)?.conn ?? null;

/**
 * One game room. A thin adapter: the game lives in `@dtg/core`, the bookkeeping in `RoomHost`;
 * this class only connects them to Cloudflare. WebSockets use the hibernation API, so an idle room
 * costs nothing and the room is rebuilt from SQLite when the next message arrives.
 */
export class RoomDO extends DurableObject<Env> {
  private readonly host: RoomHost;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS rows (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    // Pings from clients are answered without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));

    const rows: Rows = {
      readAll: () => Object.fromEntries(sql.exec("SELECT k, v FROM rows").toArray().map((r) => [String(r["k"]), String(r["v"])])),
      write: (k, v) => void sql.exec("INSERT INTO rows (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, v),
      remove: (k) => void sql.exec("DELETE FROM rows WHERE k = ?", k),
    };
    const sockets: Sockets = {
      send: (conn, data) => {
        try {
          this.find(conn)?.send(data);
        } catch {
          // The socket is already closing; its close event will tidy up.
        }
      },
      close: (conn, code, reason) => {
        try {
          this.find(conn)?.close(code, reason.slice(0, 100));
        } catch {
          // Already closed.
        }
      },
      live: () => this.ctx.getWebSockets().flatMap((ws) => connOf(ws) ?? []),
    };

    this.host = new RoomHost({
      store: new ChunkedStore(rows),
      sockets,
      alarm: {
        set: (at) => void this.ctx.storage.setAlarm(at),
        clear: () => void this.ctx.storage.deleteAlarm(),
      },
      now: () => Date.now(),
      seed: () => crypto.getRandomValues(new Uint32Array(1))[0]!,
    });
    this.host.load();
  }

  private find(conn: string): WebSocket | undefined {
    return this.ctx.getWebSockets().find((ws) => connOf(ws) === conn);
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    // Internal calls from the Worker (never forwarded from the outside).
    if (url.pathname === "/init" && request.method === "POST") {
      return this.host.init() ? Response.json({ ok: true }) : Response.json({ error: "exists" }, { status: 409 });
    }
    if (url.pathname === "/exists") return Response.json({ exists: this.host.exists() });

    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    if (!this.host.exists()) return new Response("No such room", { status: 404 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response("Room is full", { status: 503 });

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    // The Worker forwards the request as it came, so this is the path the browser asked for.
    const screen = url.pathname.startsWith("/api/host/");
    server.serializeAttachment({ conn: crypto.randomUUID(), screen } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const att = attachmentOf(ws);
    const kind: SocketKind = att?.screen ? "screen" : "player";
    if (att) this.host.message(att.conn, message, kind);
  }

  override webSocketClose(ws: WebSocket): void {
    const conn = connOf(ws);
    if (conn) this.host.close(conn);
    try {
      ws.close(1000, "bye");
    } catch {
      // Already closed.
    }
  }

  override webSocketError(ws: WebSocket): void {
    const conn = connOf(ws);
    if (conn) this.host.close(conn);
  }

  override alarm(): void {
    this.host.alarm();
  }
}
