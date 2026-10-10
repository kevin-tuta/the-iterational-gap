/**
 * Clock sync. The server owns time: every deadline and start time is in server milliseconds.
 * A client runs a few timeSync round-trips on join and reconnect, keeps the one with the
 * shortest round trip (least network noise) and uses its offset from then on.
 */

export interface ClockSample {
  /** Estimated `serverTime - clientTime`, in ms. */
  offset: number;
  /** Round-trip time, in ms. */
  rtt: number;
}

/** One round trip: the client's send and receive times and the server's reply time. */
export function sampleFromRoundTrip(clientSent: number, serverNow: number, clientReceived: number): ClockSample {
  const rtt = Math.max(0, clientReceived - clientSent);
  // Assume the reply took half the round trip to come back.
  return { offset: serverNow - (clientSent + rtt / 2), rtt };
}

export class ServerClock {
  private best: ClockSample | null = null;
  constructor(private readonly now: () => number = () => Date.now()) {}

  /** Adds a sample; keeps it only if it is the lowest-latency one so far. */
  add(sample: ClockSample): void {
    if (this.best === null || sample.rtt < this.best.rtt) this.best = sample;
  }

  /** Records the server time from a `welcome` as a rough first sample (rtt unknown, so it never beats a real one). */
  seed(serverNow: number): void {
    if (this.best === null) this.best = { offset: serverNow - this.now(), rtt: Number.POSITIVE_INFINITY };
  }

  /** Forget everything (a reconnect may land on a different path). */
  reset(): void {
    this.best = null;
  }

  get synced(): boolean {
    return this.best !== null && Number.isFinite(this.best.rtt);
  }
  get offset(): number {
    return this.best?.offset ?? 0;
  }
  get rtt(): number | null {
    return this.best && Number.isFinite(this.best.rtt) ? this.best.rtt : null;
  }

  /** Current server time. */
  serverNow(): number {
    return this.now() + this.offset;
  }
  /** Milliseconds until a server-time deadline (never negative). */
  msUntil(serverTime: number): number {
    return Math.max(0, serverTime - this.serverNow());
  }
  /** The local clock time at which a server time happens, for scheduling timers. */
  toLocal(serverTime: number): number {
    return serverTime - this.offset;
  }
}
