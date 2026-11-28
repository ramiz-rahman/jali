/**
 * The tuner's shapes, as SVG paths (a network's bell, the window's corner marks), and which network labels fit
 * without overlapping. Pure, so what the tuner places is decided here and tested beside it.
 */

/** How far in from each end a bell's shoulder reaches: where its flat top starts. */
export const bellShoulder = (x0: number, x1: number) => Math.min(14, (x1 - x0) * 0.2);

/**
 * A network's footprint on the spectrum: a trapezoid with rounded shoulders, from `x0` to `x1` on the baseline,
 * flat at `top`. The flat top is the channel's width; the shoulders are where a real transmit mask rolls off.
 */
export function bellPath(x0: number, x1: number, top: number, base: number): string {
  const s = bellShoulder(x0, x1);
  return [
    `M${x0},${base}`,
    `C${x0 + s * 0.55},${base} ${x0 + s * 0.35},${top} ${x0 + s},${top}`,
    `L${x1 - s},${top}`,
    `C${x1 - s * 0.35},${top} ${x1 - s * 0.55},${base} ${x1},${base}`,
    "Z",
  ].join(" ");
}

/** Four corner marks round a box, as one path: the HUD's lock-on reticle. */
export function bracketPath(x0: number, y0: number, x1: number, y1: number, arm = 8): string {
  const a = Math.max(2, Math.min(arm, (x1 - x0) / 2, (y1 - y0) / 2));
  return [
    `M${x0},${y0 + a} V${y0} H${x0 + a}`,
    `M${x1 - a},${y0} H${x1} V${y0 + a}`,
    `M${x1},${y1 - a} V${y1} H${x1 - a}`,
    `M${x0 + a},${y1} H${x0} V${y1 - a}`,
  ].join(" ");
}

export interface LabelBox {
  /** Centre x, and the baseline y the text sits on. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Which labels to draw so none overlap: taken in the order given (most important first), each one is kept only if
 * it clears every label kept before it and stays inside [minX, maxX].
 */
export function placeLabels(boxes: LabelBox[], minX: number, maxX: number, gap = 3): boolean[] {
  const kept: LabelBox[] = [];
  return boxes.map((b) => {
    const l = b.x - b.w / 2;
    const r = b.x + b.w / 2;
    if (l < minX || r > maxX) return false;
    const clash = kept.some(
      (k) =>
        l < k.x + k.w / 2 + gap &&
        r > k.x - k.w / 2 - gap &&
        b.y - b.h < k.y + gap &&
        b.y > k.y - k.h - gap,
    );
    if (clash) return false;
    kept.push(b);
    return true;
  });
}
