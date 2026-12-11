import type { FitOptions, LayoutContext } from "../types";
import { slots, type Projected } from "./overlay";
/** The tallest slot under `n`: no fold makes `n` shorter than that, as a fold's tab group is as tall as its tallest pane. */
const tallest = (n: Projected) =>
  slots(n).reduce((most, slot) => Math.max(most, slot.bounds.height), 0);
/**
 * Too tall in a way folding mends: a column taller than the room and than its tallest slot, or one inside a row. A row
 * is as tall as its tallest child, so a pane taller than the room makes it so whatever folds; judging the row alone
 * folded every pane into one group (or, beside a column too tall, none). So the row is judged by its columns: a
 * column beside the tall pane still folds what the room can't show, and panes side by side stay side by side.
 */
const tooTall = (n: Projected, height: number): boolean =>
  n.type === "column"
    ? (n.bounds.height > height + 1e-7 && n.bounds.height > tallest(n) + 1e-7) ||
      n.children.some((c) => tooTall(c, height))
    : n.type === "row" && !n.scroll && n.children.some((c) => tooTall(c, height));
export const tooSmall = (root: Projected, fit: FitOptions) =>
  root.bounds.width > fit.width + 1e-7 || tooTall(root, fit.height);
export const misfit = (root: Projected, fit: FitOptions, paneCap: number) =>
  tooSmall(root, fit) || slots(root).length > paneCap;

/** The context to fit in. A negative width or height (a container measured while it collapses) counts as zero; a
 *  non-finite size, a negative gap or a bad pane cap throws. */
export function checkContext(ctx: LayoutContext): LayoutContext {
  const { fit, paneCap } = ctx;
  if (![fit.width, fit.height, fit.gap].every(Number.isFinite) || fit.gap < 0)
    throw new RangeError("Fit dimensions and gap must be finite, and the gap non-negative");
  if (!Number.isInteger(paneCap) || paneCap < 1)
    throw new RangeError("paneCap must be a positive integer");
  return fit.width >= 0 && fit.height >= 0
    ? ctx
    : { ...ctx, fit: { ...fit, width: Math.max(0, fit.width), height: Math.max(0, fit.height) } };
}
