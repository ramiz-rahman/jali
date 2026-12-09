/** What each pane frame shows, in both presentations: one list feeds one render loop. Pure. */
import type { NodeId, PaneNode, Rect, ViewState } from "../layout/types";
import type { ModelGeometry } from "../state/model";
import type { Presentation } from "./chrome";
import { stackShare, type Hinge } from "./stack";
import { sameRef } from "../layout/ops/ref";

/**
 * Why a pane is a tab. Made by the person: a tab they merged or opened (neither flag), or one they tucked (`tucked`).
 * Made by the layout: `folded`, which returns by itself when there is room. Never both.
 */
export interface Tab {
  node: PaneNode;
  tucked: boolean;
  folded: boolean;
}

export interface Frame {
  node: PaneNode;
  rect: Rect;
  /** Behind another tab, tucked, folded, or not the current pane in single view. */
  hidden: boolean;
  focused: boolean;
  zoomed: boolean;
  /** Behind a zoomed pane: hidden from assistive tech and inert. */
  covered: boolean;
  /** The tab strip of the group this pane shows for, when it is in one and on screen. */
  group?: { id: NodeId; tabs: Tab[]; active: NodeId };
  /**
   * In a row that scrolls: the row's id. The frame is drawn inside the row's scrolling element, which the browser
   * scrolls, so its `rect` is its place along the row's content (unscrolled), in the layout's coordinates.
   */
  strip?: NodeId;
  /** In a row that scrolls, and scrolled out of its window: mounted and in the focus order, but paused. */
  outOfView?: boolean;
  /** Its content is paused (`PaneProps.paused`): hidden, covered by a zoomed pane, or scrolled out of view. */
  paused: boolean;
}

/** A frame's content is paused while it is hidden, covered by a zoomed pane, or scrolled out of view. */
const isPaused = (hidden: boolean, covered: boolean, outOfView: boolean) =>
  hidden || covered || outOfView;

/** The tab strip of group `id`, each tab saying why it is one (tucked, or folded by the layout). */
function groupOf(m: ModelGeometry, id: NodeId | undefined): Frame["group"] {
  const g = id ? m.groups.get(id) : undefined;
  if (!g) return undefined;
  const tabs = g.tabs.map((t) => {
    const tucked = !!m.tuckOf(t.id);
    return { node: t, tucked, folded: !tucked && m.folded.includes(t.id) };
  });
  return { id: g.id, active: g.active, tabs };
}

/** The pane single view shows: the focused one, else the first. */
export const currentPane = (m: ModelGeometry, view: ViewState) =>
  view.focused && m.onScreen.some((p) => p.id === view.focused) ? view.focused : m.onScreen[0]?.id;

/** The two halves either side of a fold, in the box's coordinates: start first. */
function acrossFold(
  hinge: Hinge,
  size: { width: number; height: number },
  origin: { x: number; y: number },
): readonly [Rect, Rect] {
  if (hinge.axis === "row") {
    const a = Math.max(0, Math.min(size.width, Math.round(hinge.start - origin.x)));
    const b = Math.max(a, Math.min(size.width, Math.round(hinge.start + hinge.size - origin.x)));
    return [
      { x: 0, y: 0, width: a, height: size.height },
      { x: b, y: 0, width: size.width - b, height: size.height },
    ];
  }
  const a = Math.max(0, Math.min(size.height, Math.round(hinge.start - origin.y)));
  const b = Math.max(a, Math.min(size.height, Math.round(hinge.start + hinge.size - origin.y)));
  return [
    { x: 0, y: 0, width: size.width, height: a },
    { x: 0, y: b, width: size.width, height: size.height - b },
  ];
}

/** The least room between the two panes of stacked view, in px. The divider's whole touch target is this room, so it
 *  never covers a row or a control of either pane, and is still 24px tall (WCAG 2.5.8). */
export const STACK_GAP = 24;
/** The room between stacked view's two panes in an instance with this gap: the gap, or STACK_GAP if that is more. */
const stackGap = (gap: number) => Math.max(gap, STACK_GAP);

/**
 * Stacked view's split of a height (no fold): the band between the two panes, which the divider fills. The top pane
 * ends where it starts (`y`), and the bottom one begins where it ends. `share` is the top pane's share of the rest.
 */
export function stackSplit(
  height: number,
  share: number,
  gap: number,
): { y: number; height: number } {
  const room = stackGap(gap);
  return { y: Math.round((height - room) * share), height: room };
}

/**
 * Stacked view's top share of a stack `height` tall before the person moves the divider: the kinds' heights decide it
 * (`stackShare`), with the room between the panes taken out. The one place that works it out, for `frames` and for an
 * adapter that draws the divider.
 */
export function defaultStackShare(m: ModelGeometry, height: number): number {
  const pair = m.stacked;
  return pair
    ? stackShare(m.env, m.pane(pair.top), m.pane(pair.bottom), height, stackGap(m.env.spacing.gap))
    : 0.5;
}

export function frames(
  m: ModelGeometry,
  view: ViewState,
  mode: Presentation,
  size: { width: number; height: number },
  /** Stacked view: the top pane's share of the height (0 to 1), or `false` to show one pane (the keyboard is up).
   *  Left out, the kinds' heights decide it (`defaultStackShare`): a half unless one gives a comfortable or max height. */
  stack?: number | false,
  /** Where this box sits in the layout, which a fold's hinge is measured in. */
  origin: { x: number; y: number } = { x: 0, y: 0 },
): Frame[] {
  if (mode === "onePane" && m.stacked && (stack !== false || m.stacked.hinge)) {
    const { top, bottom, hinge } = m.stacked;
    const { gap } = m.env.spacing;
    const ratio = stack === false ? 0.5 : (stack ?? defaultStackShare(m, size.height));
    const rects = hinge
      ? acrossFold(hinge, size, origin)
      : (() => {
          const band = stackSplit(size.height, ratio, gap);
          return [
            { x: 0, y: 0, width: size.width, height: band.y },
            {
              x: 0,
              y: band.y + band.height,
              width: size.width,
              height: size.height - band.y - band.height,
            },
          ] as const;
        })();
    // The two panes by id; a pane id is anything ("toString" too), so not a property lookup.
    const rectOf = (id: NodeId) => (id === top ? rects[0] : id === bottom ? rects[1] : undefined);
    return m.panes.map((node) => ({
      node,
      rect: rectOf(node.id) ?? { x: 0, y: 0, ...size },
      hidden: !rectOf(node.id),
      focused: node.id === view.focused,
      zoomed: false,
      covered: false,
      paused: !rectOf(node.id),
    }));
  }
  if (mode === "onePane") {
    const current = currentPane(m, view);
    const rect = { x: 0, y: 0, ...size };
    return m.panes.map((node) => {
      const hidden = node.id !== current || m.off.includes(node.id);
      return {
        node,
        rect,
        hidden,
        focused: node.id === current && !m.env.docks?.pane(view.focused),
        zoomed: false,
        covered: false,
        paused: hidden,
      };
    });
  }
  const stripOf = new Map(
    m.content.scrollers.flatMap((s) => s.paneIds.map((id) => [id, s.id] as const)),
  );
  const along = new Map(
    m.content.panes.filter((b) => stripOf.has(b.id)).map((b) => [b.id, b.rect] as const),
  );
  return m.resolved.panes.flatMap((box): Frame[] => {
    const node = m.pane(box.id);
    if (!node) return [];
    const zoomed = view.zoomed === box.id;
    const group = box.hidden ? undefined : groupOf(m, box.stackId);
    const covered = !!view.zoomed && !zoomed;
    const strip = stripOf.get(box.id);
    const outOfView = strip !== undefined && m.outOfView.has(box.id);
    const hidden = !!box.hidden;
    // Zoomed, the whole box; in a row that scrolls, its place along the row's content.
    const rect = zoomed ? { x: 0, y: 0, ...size } : (along.get(box.id) ?? box.rect);
    return [
      {
        node,
        rect,
        ...(strip !== undefined ? { strip, outOfView } : {}),
        hidden,
        focused: view.focused === box.id,
        zoomed,
        covered,
        paused: isPaused(hidden, covered, outOfView),
        ...(group ? { group } : {}),
      },
    ];
  });
}

const sameRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
/** Fields of a pane node that are its size in its split: the frame's rect says that, so they don't count. */
const SIZE_FIELDS = new Set(["size", "base", "userSized"]);
/**
 * Same pane as far as a frame and its body render it: every field of the node (its ref by `sameRef`), but its size,
 * which the rect carries. Ops make new objects every time, so compare values. Every field counts, not a list of them:
 * a pane's `role` or `follows` changed by `setLayout`, with the same geometry, reaches its component.
 */
export const sameNode = (a: PaneNode, b: PaneNode) => {
  if (a === b) return true;
  if (!sameRef(a.ref, b.ref)) return false;
  const keys = (n: PaneNode) =>
    Object.keys(n).filter(
      (k) => k !== "ref" && !SIZE_FIELDS.has(k) && n[k as keyof PaneNode] !== undefined,
    );
  const ka = keys(a);
  return (
    ka.length === keys(b).length &&
    ka.every((k) => a[k as keyof PaneNode] === b[k as keyof PaneNode])
  );
};
const sameGroup = (a: Frame["group"], b: Frame["group"]) =>
  a === b ||
  (!!a &&
    !!b &&
    a.id === b.id &&
    a.active === b.active &&
    a.tabs.length === b.tabs.length &&
    a.tabs.every(
      (t, i) =>
        t.tucked === b.tabs[i]!.tucked &&
        t.folded === b.tabs[i]!.folded &&
        sameNode(t.node, b.tabs[i]!.node),
    ));

/** A resize (pointer or keyboard) re-renders only the frames whose rect changed. */
export const sameFrame = (a: Frame, b: Frame) =>
  sameRect(a.rect, b.rect) &&
  a.hidden === b.hidden &&
  a.focused === b.focused &&
  a.zoomed === b.zoomed &&
  a.covered === b.covered &&
  a.outOfView === b.outOfView &&
  a.strip === b.strip &&
  sameNode(a.node, b.node) &&
  sameGroup(a.group, b.group);
