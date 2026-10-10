import type { Drawing } from "@dtg/protocol";

/**
 * Maps time-lapse playback time to drawing time. Pauses longer than `maxGapMs` (thinking,
 * picking colours) are squeezed to `maxGapMs`, then the whole thing is sped up if it would
 * run longer than `maxDurationMs`. Pure and deterministic, so every device that starts at the
 * same server timestamp shows the same frame at the same moment.
 */
export interface TimelineOptions {
  maxGapMs?: number;
  maxDurationMs?: number;
}

export class Timeline {
  /** Breakpoints: drawing time → playback time (both ascending). */
  private readonly dt: number[];
  private readonly pt: number[];
  readonly duration: number;

  constructor(drawing: Drawing, opts: TimelineOptions = {}) {
    const maxGap = opts.maxGapMs ?? 350;
    const maxDur = opts.maxDurationMs ?? 12_000;
    const times = new Set<number>([0]);
    for (const op of drawing.ops) {
      if (op.k === "stroke") for (const p of op.pts) times.add(p[3]);
      else times.add(op.t);
    }
    const sorted = [...times].sort((a, b) => a - b);
    const dt: number[] = [];
    const pt: number[] = [];
    let play = 0;
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0) play += Math.min(sorted[i]! - sorted[i - 1]!, maxGap);
      dt.push(sorted[i]!);
      pt.push(play);
    }
    const scale = play > maxDur ? maxDur / play : 1;
    this.dt = dt;
    this.pt = pt.map((p) => p * scale);
    this.duration = play * scale;
  }

  /** Drawing time shown at playback time `ms` (clamped to the ends). */
  drawingTimeAt(ms: number): number {
    const { dt, pt } = this;
    if (dt.length === 0) return 0;
    if (ms <= 0) return -1;
    if (ms >= this.duration) return dt[dt.length - 1]!;
    let lo = 0;
    let hi = pt.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (pt[mid]! <= ms) lo = mid;
      else hi = mid;
    }
    const span = pt[hi]! - pt[lo]!;
    const f = span > 0 ? (ms - pt[lo]!) / span : 1;
    return dt[lo]! + (dt[hi]! - dt[lo]!) * f;
  }
}
