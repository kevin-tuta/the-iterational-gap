import {
  clientMsg,
  errorCodeFromClose,
  parseServerMessage,
  type ClientMessageBody,
  type ErrorCode,
  type ServerMessage,
} from "@dtg/protocol";
import { ServerClock, sampleFromRoundTrip } from "./clock.js";

export type ConnectionStatus = "connecting" | "open" | "reconnecting" | "closed";

/** The slice of WebSocket the connection uses, so tests can pass a fake. */
export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

export interface ConnectionOptions {
  /** Full ws(s):// URL of the room. */
  url: string;
  role: "player" | "display";
  name?: string;
  /** Where the secret reconnect token is kept (sessionStorage in the browser). */
  loadToken(): string | null;
  saveToken(token: string | null): void;
  onMessage(message: ServerMessage): void;
  onStatus(status: ConnectionStatus): void;
  /** The server refused or closed for a reason that retrying will not fix (kicked, room full, old version...). */
  onFatal(code: ErrorCode, message: string): void;
  createSocket?: (url: string) => SocketLike;
  clock?: ServerClock;
  now?: () => number;
  /** Delay before reconnect attempt `n` (0-based). Defaults to 0.5 s doubling to 8 s, with jitter. */
  backoffMs?: (attempt: number) => number;
  timeSyncRounds?: number;
}

/** Close codes after which retrying is pointless. */
const FATAL: ReadonlySet<ErrorCode> = new Set<ErrorCode>(["kicked", "roomFull", "version", "badToken", "dailyLimit"]);

const defaultBackoff = (attempt: number): number => Math.min(8000, 500 * 2 ** attempt) * (0.75 + Math.random() * 0.5);

/**
 * One room connection: joins, runs clock sync, stores the reconnect token and reconnects
 * with backoff when the socket drops (iOS suspends sockets when the browser is backgrounded).
 */
export class RoomConnection {
  readonly clock: ServerClock;
  private socket: SocketLike | null = null;
  private attempt = 0;
  private stopped = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private syncLeft = 0;
  private readonly now: () => number;

  constructor(private readonly opts: ConnectionOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.clock = opts.clock ?? new ServerClock(this.now);
  }

  start(): void {
    this.stopped = false;
    this.open("connecting");
  }

  /** Call when the page becomes visible again: if the socket died silently, reconnect now. */
  wake(): void {
    if (this.stopped) return;
    const open = this.socket !== null && this.socket.readyState === 1;
    if (!open) {
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = null;
      this.open("reconnecting");
    }
  }

  send(body: ClientMessageBody): boolean {
    if (!this.socket || this.socket.readyState !== 1) return false;
    this.socket.send(JSON.stringify(clientMsg(body)));
    return true;
  }

  /** Closes the socket but keeps the token, so the page can come back to the same seat (unmounting, navigating). */
  disconnect(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, "disconnect");
    this.opts.onStatus("closed");
  }

  /** Leaves for good: closes the socket and forgets the token. */
  close(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.opts.saveToken(null);
    this.socket?.close(1000, "leave");
    this.socket = null;
    this.opts.onStatus("closed");
  }

  private open(status: ConnectionStatus): void {
    this.opts.onStatus(status);
    this.clock.reset();
    const make = this.opts.createSocket ?? ((u: string): SocketLike => new WebSocket(u) as unknown as SocketLike);
    const socket = make(this.opts.url);
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.attempt = 0;
      const token = this.opts.loadToken();
      this.send({
        type: "join",
        role: this.opts.role,
        ...(this.opts.name !== undefined ? { name: this.opts.name } : {}),
        ...(token ? { token } : {}),
      });
    };
    socket.onmessage = (ev) => {
      if (this.socket !== socket) return;
      const parsed = parseServerMessage(ev.data);
      if (!parsed.ok) {
        if (parsed.code === "version") this.fatal("version", parsed.message);
        return; // ignore unknown or malformed messages
      }
      this.handle(parsed.value);
    };
    socket.onclose = (ev) => {
      if (this.socket !== socket) return;
      this.socket = null;
      const code = errorCodeFromClose(ev.code);
      // `notAllowed` as a *close* code means the room gave this seat to another tab or device (joining
      // with the same token closes the old connection). Retrying would start a tug of war between the two.
      if (code && (FATAL.has(code) || code === "notAllowed")) {
        this.fatal(code, `closed: ${code}`);
        return;
      }
      this.scheduleRetry();
    };
    socket.onerror = () => {
      // onclose follows; nothing to do here.
    };
  }

  private handle(message: ServerMessage): void {
    switch (message.type) {
      case "welcome":
        this.opts.saveToken(message.token);
        this.clock.seed(message.serverNow);
        this.opts.onStatus("open");
        this.syncLeft = this.opts.timeSyncRounds ?? 5;
        this.syncStep();
        break;
      case "timeSync":
        this.clock.add(sampleFromRoundTrip(message.clientSent, message.serverNow, this.now()));
        this.syncStep();
        break;
      case "error":
        if (FATAL.has(message.code)) this.fatal(message.code, message.message);
        break;
      default:
        break;
    }
    this.opts.onMessage(message);
  }

  /** Runs the clock sync again (a game that times taps does this at the start of each level). The best sample so far is kept. */
  resync(): void {
    if (this.syncLeft > 0) return;
    this.syncLeft = this.opts.timeSyncRounds ?? 5;
    this.syncStep();
  }

  private syncStep(): void {
    if (this.syncLeft <= 0) return;
    this.syncLeft -= 1;
    this.send({ type: "timeSync", clientSent: this.now() });
  }

  private scheduleRetry(): void {
    if (this.stopped) return;
    this.opts.onStatus("reconnecting");
    const delay = (this.opts.backoffMs ?? defaultBackoff)(this.attempt++);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.stopped) this.open("reconnecting");
    }, delay);
  }

  private fatal(code: ErrorCode, message: string): void {
    this.stopped = true;
    if (code === "badToken") this.opts.saveToken(null);
    this.socket?.close(1000, code);
    this.socket = null;
    this.opts.onStatus("closed");
    this.opts.onFatal(code, message);
  }
}
