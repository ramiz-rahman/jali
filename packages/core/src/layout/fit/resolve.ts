import type {
  Axis,
  DividerBox,
  Layout,
  LayoutContext,
  Rect,
  ResolvedLayout,
  ScrollerBox,
  ViewState,
} from "../types";
import { LENGTH_MAX, shares } from "../geometry/shares";
import { extentIn } from "../geometry/extent";
import { mirrorRect } from "../geometry/direction";
import { noFocus, panes } from "../tree/tree";
import { allPanes, choose, overlayOf, type Projected } from "./overlay";
import { fold, replay } from "./replay";
import { chooseFold } from "./priority";
import { checkContext, misfit } from "./context";
/** Sized in weights all through: a stack's panes too, so their weights add up to the stack's (no px among them). */
const weighted = (n: Projected): boolean =>
  n.type === "auto" ? n.children.every(weighted) : "weight" in n.size;
function build(layout: Layout, ctx: LayoutContext): Projected {
  const { fit, paneCap } = ctx;
  const replayed = replay(layout, layout.overlay?.folds ?? [], fit);
  let { root } = replayed;
  while (misfit(root, fit, paneCap)) {
    const choice = chooseFold(root, noFocus(), replayed.order);
    if (!choice) break;
    root = fold(root, choice, fit, replayed.order, replayed.budget);
  }
  choose(root, layout.overlay?.shown);
  return root;
}
/**
 * A split the person sized in weights keeps them: the stack a tuck made carries its panes' weights added up, so a
 * divider beside it lands where the pointer is. Its panes' own slots would clamp each at its minimum (or not fit at
 * all), and the divider would jump or not move. Every other split takes its children's extents in `reference`.
 */
function allocate(reference: ResolvedLayout, n: Projected): void {
  if (n.type !== "row" && n.type !== "column") return;
  const own = n.children.some((c) => c.userSized) && n.children.every(weighted);
  for (const child of n.children) {
    const extent = own
      ? 0
      : extentIn(
          reference,
          allPanes(child).map((p) => p.id),
          n.type,
        );
    // Exact extents: the split keeps them as weights rather than re-sharing by the share rule.
    if (extent > 0) {
      child.size = { weight: extent };
      child.userSized = true;
    }
    allocate(reference, child);
  }
}

/** One resolve being drawn: what it has drawn so far. */
interface Drawing {
  fit: LayoutContext["fit"];
  result: ResolvedLayout;
  folded: Set<string>;
  /** What each row that scrolls holds, so right to left can mirror it within its own content. */
  inScroller: Map<object, ScrollerBox>;
}

function draw(
  d: Drawing,
  n: Projected,
  input: Rect,
  stackId?: string,
  hidden = false,
  isFolded = false,
  scroller?: ScrollerBox,
): void {
  // maxWidth and maxHeight are soft: a slot fills what it is given, so no void opens beside it.
  const rect = {
    ...input,
    width: Math.max(n.bounds.width, input.width),
    height: Math.max(input.height, n.bounds.height),
  };
  if (n.pane) drawPane(d, n, rect, stackId, hidden, isFolded, scroller);
  else if (n.type === "stack" || n.type === "auto")
    drawStack(d, n, rect, stackId, hidden, isFolded, scroller);
  else drawSplit(d, n, input, rect, stackId, hidden, isFolded, scroller);
}

function drawPane(
  d: Drawing,
  n: Projected,
  rect: Rect,
  stackId: string | undefined,
  hidden: boolean,
  isFolded: boolean,
  scroller: ScrollerBox | undefined,
): void {
  if (isFolded) d.folded.add(n.id);
  const box = {
    id: n.id,
    rect,
    ...(stackId ? { stackId, hidden: hidden ? ("tab" as const) : undefined } : {}),
  };
  d.result.panes.push(box);
  if (!scroller) return;
  d.inScroller.set(box, scroller);
  scroller.paneIds.push(n.id);
}

function drawStack(
  d: Drawing,
  n: Projected,
  rect: Rect,
  stackId: string | undefined,
  hidden: boolean,
  isFolded: boolean,
  scroller: ScrollerBox | undefined,
): void {
  const selected = n.children.find((c) => c.id === n.active) ?? n.children[0]!;
  if (n.type === "auto" && !stackId)
    d.result.stacks.push({
      id: n.id,
      kind: n.kind ?? "fold",
      homeId: n.home ?? allPanes(n)[0]!.id,
      paneIds: allPanes(n).map((p) => p.id),
    });
  const folds = n.kind === "fold";
  n.children.forEach((c) =>
    draw(
      d,
      c,
      rect,
      stackId ?? n.id,
      hidden || c !== selected,
      isFolded || (folds && c !== selected),
      scroller,
    ),
  );
}

/**
 * A row that scrolls (not one inside another: that is a plain row) lays each child at its own width: a person's px
 * size, else its comfortable width, within its min and max. Only when they don't fill the row do they share it out
 * as any row does, so no void opens at its end. `undefined`: they fill it.
 */
function ownWidths(n: Projected, mins: number[], available: number): number[] | undefined {
  const own = n.children.map((c, i) =>
    "px" in c.size
      ? Math.max(Math.min(c.size.px, LENGTH_MAX), mins[i]!)
      : Math.min(Math.max(c.bounds.comfortable, mins[i]!), c.bounds.maxWidth),
  );
  return own.reduce((a, b) => a + b, 0) > available ? own : undefined;
}

/** Each child's length along the split: the share rule for splits nobody has sized; exact proportions once the person
 *  sized one of its children. */
function sharedLengths(n: Projected, mins: number[], available: number, horizontal: boolean) {
  const mode = n.children.some((c) => c.userSized) ? "weights" : "flex";
  return shares(
    n.children.map((c, i) =>
      horizontal
        ? { size: c.size, min: mins[i]!, comfortable: c.bounds.comfortable, max: c.bounds.maxWidth }
        : {
            size: c.size,
            min: mins[i]!,
            comfortable: c.bounds.comfortableHeight,
            max: c.bounds.maxHeight,
          },
    ),
    available,
    mode,
  );
}

/** A split's geometry: along which axis, its children's minimums and lengths, and whether it scrolls. */
function splitGeometry(d: Drawing, n: Projected, rect: Rect, scroller: ScrollerBox | undefined) {
  const axis: Axis = n.type === "row" ? "row" : "column";
  const horizontal = axis === "row";
  const length = horizontal ? rect.width : rect.height;
  const mins = n.children.map((c) => (horizontal ? c.bounds.width : c.bounds.height));
  const available = length - d.fit.gap * (n.children.length - 1);
  const scrolls = horizontal && !!n.scroll && !scroller;
  const lengths =
    (scrolls && ownWidths(n, mins, available)) || sharedLengths(n, mins, available, horizontal);
  return { axis, horizontal, mins, lengths, scrolls };
}

function drawSplit(
  d: Drawing,
  n: Projected,
  input: Rect,
  rect: Rect,
  stackId: string | undefined,
  hidden: boolean,
  isFolded: boolean,
  scroller: ScrollerBox | undefined,
): void {
  const g = splitGeometry(d, n, rect, scroller);
  const { horizontal, lengths } = g;
  const strip = g.scrolls ? scrollerOf(d, n, input, lengths) : scroller;
  const { gap } = d.fit;
  let offset = horizontal ? rect.x : rect.y;
  n.children.forEach((child, index) => {
    const extent = lengths[index]!;
    const childRect = horizontal
      ? { x: offset, y: rect.y, width: extent, height: rect.height }
      : { x: rect.x, y: offset, width: rect.width, height: extent };
    draw(d, child, childRect, stackId, hidden, isFolded, strip);
    offset += extent;
    if (index === n.children.length - 1) return;
    const divider = dividerOf(
      n,
      g,
      index,
      horizontal
        ? { x: offset, y: rect.y, width: gap, height: rect.height }
        : { x: rect.x, y: offset, width: rect.width, height: gap },
    );
    d.result.dividers.push(divider);
    if (strip) d.inScroller.set(divider, strip);
    offset += gap;
  });
}

/** A row that scrolls: its window, and its content's width. */
function scrollerOf(d: Drawing, n: Projected, input: Rect, lengths: number[]): ScrollerBox {
  const strip: ScrollerBox = {
    id: n.id,
    rect: { ...input },
    contentWidth: lengths.reduce((a, b) => a + b, 0) + d.fit.gap * (n.children.length - 1),
    paneIds: [],
  };
  d.result.scrollers.push(strip);
  return strip;
}

/**
 * The divider after child `index`. A drag may take a pane past its max: the person's size wins over the kind's
 * preference. In a row that scrolls, a divider widens only the child before it: the content grows, so no max.
 */
function dividerOf(
  n: Projected,
  g: ReturnType<typeof splitGeometry>,
  index: number,
  rect: Rect,
): DividerBox {
  const { lengths, mins } = g;
  const extent = lengths[index]!;
  return {
    parentId: n.id,
    index,
    axis: g.axis,
    min: mins[index]!,
    max: g.scrolls ? Infinity : extent + lengths[index + 1]! - mins[index + 1]!,
    value: extent,
    neighbours: [
      allPanes(n.children[index]!).map((p) => p.id),
      allPanes(n.children[index + 1]!).map((p) => p.id),
    ],
    rect,
  };
}

/** Right to left, a row starts at the right: the same layout, mirrored. Rects are screen coordinates either way. A row
 *  that scrolls is mirrored as a window, and its content within itself, so it starts at its right edge. */
function mirror(d: Drawing, width: number): void {
  const { result, inScroller } = d;
  const before = new Map(result.scrollers.map((s) => [s, s.rect]));
  for (const s of result.scrollers) s.rect = mirrorRect(s.rect, width);
  const place = (item: { rect: Rect }) => {
    const s = inScroller.get(item);
    if (!s) return mirrorRect(item.rect, width);
    const along = item.rect.x - before.get(s)!.x;
    return { ...item.rect, x: s.rect.x + s.contentWidth - along - item.rect.width };
  };
  for (const b of result.panes) b.rect = place(b);
  for (const v of result.dividers) v.rect = place(v);
}

/** Hidden panes keep a box (so their content can stay mounted and paused) with no size and no group. */
function addHidden(result: ResolvedLayout, layout: Layout): void {
  const drawn = new Set(result.panes.map((b) => b.id)),
    inTree = new Set(panes(layout.root).map((p) => p.id));
  for (const id of layout.overlay?.hidden ?? [])
    if (!drawn.has(id) && inTree.has(id))
      result.panes.push({ id, rect: { x: 0, y: 0, width: 0, height: 0 }, hidden: "off" });
}

/** The panes behind another in their group, each with why: tucked, folded or a tab. */
function addShelf(result: ResolvedLayout, layout: Layout, folded: ReadonlySet<string>): void {
  const tucked = new Set(layout.overlay?.tucks.map((t) => t.pane));
  const reason = (id: string) => (tucked.has(id) ? "tucked" : folded.has(id) ? "folded" : "tab");
  for (const box of result.panes) {
    if (!box.hidden || !box.stackId) continue;
    const shown = result.panes.find((b) => b.stackId === box.stackId && !b.hidden);
    result.shelf.push({
      paneId: box.id,
      homeId: shown?.id ?? box.stackId,
      stackId: box.stackId,
      reason: reason(box.id),
    });
  }
}

/** Zoom overlays geometry; the canonical tree and all split sizes remain intact. Only a pane the projection drew can
 *  cover the rest: a zoom on one that is off screen (hidden) is ignored. */
function zoomIn(d: Drawing, root: Projected, zoomed: string | undefined): void {
  const { result, fit } = d;
  const zoom = boxFor(result, zoomed);
  const selected = zoom && allPanes(root).find((p) => p.id === zoom.id);
  if (!zoom || !selected) return;
  for (const p of result.panes)
    p.hidden = p === zoom ? undefined : p.hidden === "off" ? "off" : "zoom";
  zoom.rect = {
    x: 0,
    y: 0,
    width: Math.max(fit.width, selected.bounds.width),
    height: Math.max(fit.height, selected.bounds.height),
  };
  result.dividers = [];
}

export function resolve(layout: Layout, view: ViewState, ctx: LayoutContext): ResolvedLayout {
  ctx = checkContext(ctx);
  const { fit } = ctx;
  const root = build(layout, ctx);
  // Allocate against the same folds with every pane in its canonical slot. A tuck consumes its old gap too.
  // Clear `shown` so switching active tabs in projected groups can never shift the reference extents (#201).
  if (layout.overlay?.tucks.length)
    allocate(
      resolve(
        { ...layout, overlay: { ...overlayOf(layout), tucks: [], shown: {} } },
        noFocus(),
        ctx,
      ),
      root,
    );
  const d: Drawing = {
    fit,
    result: { panes: [], dividers: [], stacks: [], shelf: [], scrollers: [] },
    folded: new Set(),
    inScroller: new Map(),
  };
  const width = Math.max(fit.width, root.bounds.width);
  draw(d, root, { x: 0, y: 0, width, height: Math.max(fit.height, root.bounds.height) });
  if (ctx.dir === "rtl") mirror(d, width);
  if (layout.overlay?.hidden?.length) addHidden(d.result, layout);
  addShelf(d.result, layout, d.folded);
  if (view.zoomed) zoomIn(d, root, view.zoomed);
  return d.result;
}

/** Locate a rendered box, including one behind a tab. */
export const boxFor = (resolved: ResolvedLayout, id: string | undefined) =>
  resolved.panes.find((b) => b.id === id);

/** First visible pane after applying the tree's active tabs and overlay. */
export const firstShown = (layout: Layout, view: ViewState, ctx: LayoutContext) =>
  resolve(layout, view, ctx).panes.find((b) => !b.hidden)?.id;
