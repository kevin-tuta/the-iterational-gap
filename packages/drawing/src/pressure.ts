/**
 * Pressure handling.
 *
 * Styluses (Apple Pencil, Android and Windows pens) report real pressure and tilt. Fingers and
 * mice don't, so pressure is simulated from speed: slow strokes are heavier, fast strokes thinner,
 * which reads as natural ink. Some Android pens report constant or junk pressure; when a pen's
 * pressure never varies, we fall back to simulated pressure.
 */

export type PressureSource = "pen" | "simulated";

export class PressureModel {
  private last: { x: number; y: number; t: number } | null = null;
  private smoothed = 0.6;
  private penSamples: number[] = [];
  /** Whether this pen's reported pressure looks trustworthy. Null until we have seen enough. */
  private penReliable: boolean | null = null;

  /** Call at the start of each stroke. */
  begin(x: number, y: number, t: number): void {
    this.last = { x, y, t };
    this.smoothed = 0.6;
  }

  /**
   * Returns pressure in 0..1 for a sample. `x, y` are canvas-relative, `t` in ms.
   * `reported` is PointerEvent.pressure; `tilt` is 0 (upright) .. 1 (flat), when available.
   */
  sample(kind: "pen" | "touch" | "mouse", x: number, y: number, t: number, reported: number, tilt = 0): number {
    if (kind === "pen" && this.usePenPressure(reported)) {
      // Light smoothing removes jitter without lag.
      this.smoothed = this.smoothed * 0.35 + clamp01(reported) * 0.65;
      // A tilted pencil shades: slightly heavier and wider.
      return clamp01(this.smoothed * (1 + tilt * 0.35));
    }
    return this.simulated(x, y, t);
  }

  source(kind: "pen" | "touch" | "mouse"): PressureSource {
    return kind === "pen" && this.penReliable !== false ? "pen" : "simulated";
  }

  private usePenPressure(reported: number): boolean {
    if (this.penReliable !== null) return this.penReliable;
    this.penSamples.push(reported);
    if (this.penSamples.length >= 40) {
      const min = Math.min(...this.penSamples);
      const max = Math.max(...this.penSamples);
      // Constant (often exactly 0.5) or all-zero pressure is not real pressure.
      this.penReliable = max - min > 0.04 && max > 0.05;
      this.penSamples = [];
      return this.penReliable;
    }
    return reported > 0 && reported !== 0.5;
  }

  private simulated(x: number, y: number, t: number): number {
    const last = this.last;
    this.last = { x, y, t };
    if (!last) return this.smoothed;
    const dt = Math.max(1, t - last.t);
    // Canvas widths per second.
    const speed = (Math.hypot(x - last.x, y - last.y) / dt) * 1000;
    const target = clamp01(1.05 - speed * 0.55);
    this.smoothed = this.smoothed * 0.8 + Math.max(0.3, target) * 0.2;
    return this.smoothed;
  }
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Converts PointerEvent tilt data to 0 (upright) .. 1 (flat). */
export function tiltAmount(e: { tiltX?: number; tiltY?: number; altitudeAngle?: number }): number {
  if (typeof e.altitudeAngle === "number" && e.altitudeAngle > 0) return clamp01(1 - e.altitudeAngle / (Math.PI / 2));
  const tx = e.tiltX ?? 0;
  const ty = e.tiltY ?? 0;
  if (!tx && !ty) return 0;
  return clamp01(Math.max(Math.abs(tx), Math.abs(ty)) / 90);
}
