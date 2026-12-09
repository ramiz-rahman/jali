/**
 * Where everything in the layout goes, from one calculation over core's `frames`: which presentation shows, the box
 * the frames sit in, each frame's final rect (a pane alone full-bleed included), and stacked view's divider. The adapter
 * measures the area, and tells the store whether the keyboard is up and where the person left the divider; it draws
 * what this returns, and the public model (`jali.model()`) reads the same, so it says what is drawn. Pure.
 */
import type { ViewState } from "../layout/types";
import type { ModelGeometry } from "../state/model";
import type { Presentation } from "./chrome";
import { SWITCHER_H } from "../tokens";
import type { EdgeInsets } from "../docks/types";
import { defaultStackShare, frames, stackSplit, type Frame } from "./frames";

/** A box in the layout's coordinates. */
export interface LayoutBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PlacementInput {
  /** The measured area: the instance's size inside its inset. */
  area: { width: number; height: number };
  /** A curated page is showing (its tabs choose the view, so there is no pane switcher and no stacking). */
  page?: boolean;
  /** The on-screen keyboard is up: stacked view shows one pane, unless across a fold. */
  keyboardUp?: boolean;
  /** Stacked view: the top pane's share once the person moved the divider. Left out, the kinds' heights decide. */
  share?: number | undefined;
}

export interface Placement {
  presentation: Presentation;
  /** Tiled, with one pane on screen and nothing zoomed: drawn full-bleed and quiet. */
  alone: boolean;
  /** Stacked view: two linked panes, one above the other or either side of a fold. */
  stacked: boolean;
  /** Where the frames are measured from (under the pane switcher in single view, inside the inset when tiled). */
  inner: LayoutBox;
  /** The element the frames are drawn in: `inner`, or the whole instance when a pane is alone. */
  bleed: LayoutBox;
  /** Every pane's frame, with its final rect in `bleed`'s coordinates. */
  frames: Frame[];
  /** Stacked view without a fold: the divider, in the room between the panes, and the top pane's share it shows. */
  divider?: { share: number; y: number; height: number };
}

const paddingOf = (inset: number, paneInset: EdgeInsets | undefined) =>
  paneInset
    ? { x: paneInset.left + paneInset.right, y: paneInset.top + paneInset.bottom }
    : { x: inset * 2, y: inset * 2 };

function innerBox(
  area: { width: number; height: number },
  inset: number,
  single: boolean,
  page: boolean,
  mid: { x: number; y: number; width: number; height: number } | undefined,
  paneInset: EdgeInsets | undefined,
): LayoutBox {
  const pad = paddingOf(inset, paneInset);
  if (single) {
    // On a phone the page tabs already choose the view, so a curated page has no pane switcher under them.
    const switcherH = page ? 0 : SWITCHER_H;
    return {
      left: 0,
      top: switcherH,
      width: area.width + pad.x,
      height: Math.max(0, area.height + pad.y - switcherH),
    };
  }
  // On a curated page, docks wrap the whole page around <Panes>; `paneInset` omits the redundant inset on docked sides.
  if (page && paneInset) {
    return { left: paneInset.left, top: paneInset.top, width: area.width, height: area.height };
  }
  const box = page ? undefined : mid;
  return box
    ? { left: inset + box.x, top: inset + box.y, width: box.width, height: box.height }
    : { left: inset, top: inset, width: area.width, height: area.height };
}

const bleedBox = (
  alone: boolean,
  area: { width: number; height: number },
  pad: { x: number; y: number },
  inner: LayoutBox,
): LayoutBox =>
  alone ? { left: 0, top: 0, width: area.width + pad.x, height: area.height + pad.y } : inner;

export function placement(m: ModelGeometry, view: ViewState, input: PlacementInput): Placement {
  const { area, page = false, keyboardUp = false } = input;
  const single = m.onePane;
  const presentation: Presentation = single ? "onePane" : "tiled";
  const { inset, gap } = m.env.spacing;
  const paneInset = page ? m.docks?.paneInset : undefined;
  const inner = innerBox(area, inset, single, page, m.docks?.middle, paneInset);
  // One pane on screen, tiled: full-bleed and quiet, as a plain tab strip would be. Not a maximised pane: the others
  // are behind it, and it needs its Restore. Not while an edge dock is open beside it.
  const alone =
    !single &&
    !page &&
    !view.zoomed &&
    !m.docks?.slots.length &&
    m.resolved.panes.filter((b) => !b.hidden).length === 1;
  const bleed = bleedBox(alone, area, paddingOf(inset, paneInset), inner);
  // Across a fold the two halves stay whatever the keyboard does: they are two screens.
  const stacked = single && !page && !!m.stacked && (!keyboardUp || !!m.stacked.hinge);
  // The top pane's share, worked out once: the frames are split by it and the divider shows it.
  const share = stacked ? (input.share ?? defaultStackShare(m, inner.height)) : undefined;
  const placed = frames(
    m,
    view,
    presentation,
    { width: inner.width, height: inner.height },
    stacked ? share : false,
    { x: inner.left, y: inner.top },
  );
  const whole = { x: 0, y: 0, width: bleed.width, height: bleed.height };
  return {
    presentation,
    alone,
    stacked,
    inner,
    bleed,
    // A row that scrolls places its own frames along its content.
    frames: alone ? placed.map((f) => (f.hidden || f.strip ? f : { ...f, rect: whole })) : placed,
    ...(share !== undefined && !m.stacked?.hinge
      ? { divider: { share, ...stackSplit(inner.height, share, gap) } }
      : {}),
  };
}
