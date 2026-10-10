/**
 * A token bucket per key. Keeps its state in memory only: it limits bursts within one running
 * instance (one Worker isolate or one room), which is enough to stop floods. It is not a global
 * quota; the daily free-tier guard is a later milestone.
 */
export class RateLimiter {
  private buckets = new Map<string, { tokens: number; at: number }>();

  constructor(
    private readonly opts: { capacity: number; refillPerSec: number },
    private readonly now: () => number,
  ) {}

  /** True if the action is allowed (and counted); false if the key is over its limit. */
  take(key: string, cost = 1): boolean {
    const t = this.now();
    const b = this.buckets.get(key) ?? { tokens: this.opts.capacity, at: t };
    b.tokens = Math.min(this.opts.capacity, b.tokens + ((t - b.at) / 1000) * this.opts.refillPerSec);
    b.at = t;
    const ok = b.tokens >= cost;
    if (ok) b.tokens -= cost;
    this.buckets.set(key, b);
    if (this.buckets.size > 5000) this.sweep();
    return ok;
  }

  forget(key: string): void {
    this.buckets.delete(key);
  }

  /** Drops buckets that have refilled completely (they behave the same as a missing one). */
  private sweep(): void {
    const t = this.now();
    for (const [k, b] of this.buckets) {
      if (b.tokens + ((t - b.at) / 1000) * this.opts.refillPerSec >= this.opts.capacity) this.buckets.delete(k);
    }
  }
}
