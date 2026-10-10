/**
 * Flood fill on an RGBA pixel buffer (scanline algorithm). Pure, so it is unit-tested without a
 * browser. Pixels close to the seed colour (within `tolerance`) are filled, and the filled
 * region then grows by one pixel so anti-aliased edges don't leave a pale halo.
 */
export function floodFill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sx: number,
  sy: number,
  rgba: readonly [number, number, number, number],
  tolerance = 48,
  /** Receives the bounding box of changed pixels. */
  changed?: { minX: number; minY: number; maxX: number; maxY: number },
): number {
  sx = Math.floor(sx);
  sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return 0;
  const i0 = (sy * width + sx) * 4;
  const r0 = data[i0]!;
  const g0 = data[i0 + 1]!;
  const b0 = data[i0 + 2]!;
  const a0 = data[i0 + 3]!;
  const mask = new Uint8Array(width * height);
  const data32 = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const seed32 = data32[sy * width + sx]!;
  const matches = (p: number): boolean => {
    if (mask[p]) return false;
    // Fast path: most of a region is exactly the seed colour.
    if (data32[p] === seed32) return true;
    const i = p * 4;
    return (
      Math.abs(data[i]! - r0) <= tolerance &&
      Math.abs(data[i + 1]! - g0) <= tolerance &&
      Math.abs(data[i + 2]! - b0) <= tolerance &&
      Math.abs(data[i + 3]! - a0) <= tolerance
    );
  };
  const stack: number[] = [sx, sy];
  let filled = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  while (stack.length) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    let p = y * width + x;
    while (x > 0 && matches(p - 1)) {
      x--;
      p--;
    }
    let spanUp = false;
    let spanDown = false;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    for (; x < width && matches(p); x++, p++) {
      mask[p] = 1;
      filled++;
      if (x > maxX) maxX = x;
      if (y > 0) {
        const up = matches(p - width);
        if (up && !spanUp) {
          stack.push(x, y - 1);
          spanUp = true;
        } else if (!up) spanUp = false;
      }
      if (y < height - 1) {
        const down = matches(p + width);
        if (down && !spanDown) {
          stack.push(x, y + 1);
          spanDown = true;
        } else if (!down) spanDown = false;
      }
    }
  }
  // Grow by one pixel to cover anti-aliased edges, then paint.
  const [r, g, b, a] = rgba;
  const alpha = a / 255;
  const paint = (p: number) => {
    const i = p * 4;
    data[i] = data[i]! + (r - data[i]!) * alpha;
    data[i + 1] = data[i + 1]! + (g - data[i + 1]!) * alpha;
    data[i + 2] = data[i + 2]! + (b - data[i + 2]!) * alpha;
    data[i + 3] = 255;
  };
  if (maxX < 0) return 0;
  // Work only inside the filled box (plus the one-pixel border).
  const x0 = Math.max(0, minX - 1);
  const y0 = Math.max(0, minY - 1);
  const x1 = Math.min(width - 1, maxX + 1);
  const y1 = Math.min(height - 1, maxY + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = y * width + x;
      if (mask[p]) {
        paint(p);
        continue;
      }
      const near =
        (x > 0 && mask[p - 1] === 1) ||
        (x < width - 1 && mask[p + 1] === 1) ||
        (y > 0 && mask[p - width] === 1) ||
        (y < height - 1 && mask[p + width] === 1);
      if (near) mask[p] = 2;
    }
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (mask[y * width + x] === 2) paint(y * width + x);
  if (changed) {
    changed.minX = x0;
    changed.minY = y0;
    changed.maxX = x1;
    changed.maxY = y1;
  }
  return filled;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
