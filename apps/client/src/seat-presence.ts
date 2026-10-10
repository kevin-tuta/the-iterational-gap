/**
 * Lets a new tab ask "is another open tab in this browser already sitting in this seat?" before it takes
 * the seat over.
 *
 * Why: when a phone player scans the QR code again or reopens the link, the old tab is usually closed or
 * suspended, and the new tab should drop straight back into their seat. On a computer with several tabs
 * open (testing, or two people sharing a laptop), the other tabs are alive and answer, so the new tab
 * asks for a name instead of quietly taking someone else's seat.
 *
 * A suspended mobile tab does not answer, which is exactly the case where taking over is right. Where
 * BroadcastChannel is missing, nothing answers and the seat is taken over.
 */

export interface ChannelLike {
  postMessage(message: unknown): void;
  onmessage: ((ev: { data: unknown }) => void) | null;
  close(): void;
}

const CHANNEL = "dtg:seats";
/** How long a new tab waits for another tab to answer. */
export const PROBE_MS = 350;

type Probe = { type: "who"; token: string; nonce: string } | { type: "here"; token: string; nonce: string };

const isProbe = (v: unknown): v is Probe => {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (o["type"] === "who" || o["type"] === "here") && typeof o["token"] === "string" && typeof o["nonce"] === "string";
};

const defaultChannel = (): ChannelLike | null => {
  try {
    return typeof BroadcastChannel === "function" ? (new BroadcastChannel(CHANNEL) as unknown as ChannelLike) : null;
  } catch {
    return null;
  }
};

/** Answers other tabs' questions about the seat this tab holds. Returns a function that stops answering. */
export function answerForSeat(getToken: () => string | null, open: () => ChannelLike | null = defaultChannel): () => void {
  const channel = open();
  if (!channel) return () => undefined;
  channel.onmessage = (ev) => {
    const msg = ev.data;
    if (!isProbe(msg) || msg.type !== "who") return;
    const mine = getToken();
    if (mine !== null && mine === msg.token) channel.postMessage({ type: "here", token: msg.token, nonce: msg.nonce } satisfies Probe);
  };
  return () => {
    channel.onmessage = null;
    channel.close();
  };
}

/** True if another open tab in this browser answers that it holds `token`. */
export function seatHeldElsewhere(
  token: string,
  open: () => ChannelLike | null = defaultChannel,
  waitMs: number = PROBE_MS,
): Promise<boolean> {
  const channel = open();
  if (!channel) return Promise.resolve(false);
  const nonce = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    let done = false;
    const finish = (held: boolean): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      channel.onmessage = null;
      channel.close();
      resolve(held);
    };
    const timer = setTimeout(() => finish(false), waitMs);
    channel.onmessage = (ev) => {
      const msg = ev.data;
      if (isProbe(msg) && msg.type === "here" && msg.token === token && msg.nonce === nonce) finish(true);
    };
    channel.postMessage({ type: "who", token, nonce } satisfies Probe);
  });
}
