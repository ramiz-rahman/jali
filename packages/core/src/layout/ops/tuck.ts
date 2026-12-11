import type {
  Edge,
  Layout,
  LayoutContext,
  LayoutNode,
  PaneBox,
  PaneNode,
  PutBackResult,
  TuckCheck,
  TuckResult,
  ViewState,
} from "../types";
import { find, isSplit, noFocus, nodes, panes, parent, unzoom } from "../tree/tree";
import { overlayOf, withOverlay, withTuck } from "../fit/overlay";
import { resolve } from "../fit/resolve";
import { reveal } from "./active-tab";
import { fitLayout } from "../fit/refit";
import { focus } from "./focus";
const holds = (n: LayoutNode, id: string) => n.id === id || panes(n).some((p) => p.id === id);
/** The panes in rows that scroll sideways. The fit never groups inside one (a strip is one slot to it), so a pane
 *  there is neither tucked nor a tuck's home. */
const inStrips = (root: LayoutNode) =>
  new Set(
    nodes(root)
      .filter((n) => n.type === "row" && n.scroll === "x")
      .flatMap((n) => panes(n).map((p) => p.id)),
  );

interface Geometry {
  boxes: Map<string, PaneBox>;
  shown: Set<string>;
}
function geometry(layout: Layout, ctx: LayoutContext): Geometry {
  const resolved = resolve(layout, noFocus(), ctx);
  const boxes = resolved.panes;
  return {
    boxes: new Map(boxes.map((b) => [b.id, b])),
    shown: new Set(boxes.filter((b) => !b.hidden).map((b) => b.id)),
  };
}
/** The pane on screen where `id` lives: itself, or the shown tab of its displayed group. */
function shownFor(id: string, g: Geometry): string | undefined {
  const box = g.boxes.get(id);
  if (!box) return undefined;
  if (!box.hidden) return id;
  if (!box.stackId) return undefined;
  return [...g.boxes.values()].find((b) => b.stackId === box.stackId && !b.hidden)?.id;
}
const centre = (b: PaneBox) => [b.rect.x + b.rect.width / 2, b.rect.y + b.rect.height / 2] as const;

interface Home {
  shown: string;
}
/** A home search for `pane`: where it is, and what of its own doesn't count as a home. */
interface Search {
  pane: PaneNode;
  g: Geometry;
  /** What shows in the pane's place. */
  own: string | undefined;
  ownGroup: string | undefined;
  me: Geometry["boxes"] extends Map<string, infer B> ? B | undefined : never;
  /** Panes in rows that scroll sideways: never a home. */
  strips: ReadonlySet<string>;
}

/** The panes `slot` shows that could be the home. A slot that only shows the tucked pane's own group does not count. */
function shownOf(h: Search, slot: LayoutNode): string[] {
  const { pane, g } = h;
  const ids = panes(slot)
    .map((p) => p.id)
    .filter((id) => id !== pane.id && !h.strips.has(id));
  return [
    ...new Set(ids.map((id) => shownFor(id, g)).filter((s): s is string => !!s && s !== h.own)),
  ].filter((s) => !h.ownGroup || g.boxes.get(s)?.stackId !== h.ownGroup);
}

/** The home in `slot`: the source, else the pane on screen nearest the tucked pane. */
function homeIn(h: Search, slot: LayoutNode): string | undefined {
  const shown = shownOf(h, slot);
  if (!shown.length) return undefined;
  const { pane, g, me } = h;
  if (pane.linkedTo && shown.includes(pane.linkedTo)) return pane.linkedTo;
  if (!me) return shown[0];
  const [mx, my] = centre(me);
  const away = (id: string) => {
    const [x, y] = centre(g.boxes.get(id)!);
    return Math.hypot(x - mx, y - my);
  };
  return shown.sort((a, b) => away(a) - away(b))[0];
}

/** The pane's source, on screen in an adjacent sibling slot. */
function sourceBeside(h: Search, adjacent: (LayoutNode | undefined)[]): string | undefined {
  const source = h.pane.linkedTo;
  if (!source || h.strips.has(source)) return undefined;
  const beside = adjacent.some((slot) => slot && holds(slot, source));
  return beside && shownFor(source, h.g) === source ? source : undefined;
}

const firstHome = (h: Search, slots: LayoutNode[]) => {
  for (const slot of slots) {
    const s = homeIn(h, slot);
    if (s) return s;
  }
  return undefined;
};

/** The home among `child`'s siblings in `level`: the source beside it, else the nearest previous, else the next. */
function homeAt(h: Search, level: LayoutNode & { children: LayoutNode[] }, child: LayoutNode) {
  const at = level.children.findIndex((c) => c.id === child.id);
  const prev = level.children.slice(0, at).reverse(),
    next = level.children.slice(at + 1);
  return sourceBeside(h, [prev[0], next[0]]) ?? firstHome(h, prev) ?? firstHome(h, next);
}

/**
 * The home: the pane's source if it is on screen in an adjacent sibling slot; otherwise the nearest previous sibling
 * slot with something on screen; otherwise the nearest next one. Within a slot, the source, else the pane on screen
 * nearest the tucked pane. A slot that only shows the tucked pane's own group does not count. If no sibling qualifies,
 * the search moves out one split level.
 */
function chooseHome(layout: Layout, pane: PaneNode, g: Geometry): Home | undefined {
  const h: Search = {
    pane,
    g,
    own: shownFor(pane.id, g),
    ownGroup: g.boxes.get(pane.id)?.stackId,
    me: g.boxes.get(pane.id),
    strips: inStrips(layout.root),
  };
  let child: LayoutNode = pane;
  let level = parent(layout.root, pane.id);
  while (level && isSplit(level)) {
    const shown = homeAt(h, level, child);
    if (shown) return { shown };
    child = level;
    level = parent(layout.root, level.id);
  }
  return undefined;
}
/** One resolve and home search serves both the guard and the operation. */
function check(layout: Layout, paneId: string, ctx: LayoutContext): TuckCheck {
  const node = find(layout.root, paneId);
  if (node?.type !== "pane") return { ok: false, reason: "missing" };
  const container = parent(layout.root, paneId);
  if (!container) return { ok: false, reason: "last" };
  if (container.type === "stack") return { ok: false, reason: "tab" };
  if (inStrips(layout.root).has(paneId)) return { ok: false, reason: "strip" };
  const g = geometry(layout, ctx);
  if (layout.overlay?.tucks.some((t) => t.pane === paneId || t.home === paneId))
    return { ok: false, reason: "tab" };
  if (!g.shown.has(paneId)) return { ok: false, reason: "hidden" };
  if (g.shown.size <= 1) return { ok: false, reason: "last" };
  const home = chooseHome(layout, node, g);
  return home ? { ok: true, home: home.shown } : { ok: false, reason: "last" };
}
export function canTuck(layout: Layout, pane: string, ctx: LayoutContext): TuckCheck {
  return check(layout, pane, ctx);
}
export function tuck(
  layout: Layout,
  view: ViewState,
  pane: string,
  ctx: LayoutContext,
): TuckResult {
  const result = check(layout, pane, ctx);
  if (!result.ok) return result;
  const o = overlayOf(layout);
  const next = withOverlay(layout, { ...o, tucks: withTuck(o.tucks, pane, result.home) });
  return {
    ok: true,
    layout: next,
    view: focus(unzoom(view), result.home, ctx),
    home: result.home,
    undo: { kind: "tuck", tucked: pane },
  };
}
export function putBack(
  layout: Layout,
  view: ViewState,
  pane: string,
  ctx: LayoutContext,
): PutBackResult {
  if (find(layout.root, pane)?.type !== "pane") return { ok: false, reason: "missing" };
  const o = overlayOf(layout),
    record = o.tucks.find((t) => t.pane === pane);
  if (!record) return { ok: false, reason: "not-tucked" };
  const tucks = o.tucks.filter((t) => t !== record);
  const shown = Object.fromEntries(
    Object.entries(o.shown).filter(
      ([home, active]) =>
        active !== pane &&
        (home !== record.home || tucks.some((t) => t.home === home) || o.folds.length),
    ),
  );
  const nextView = focus(unzoom(view), pane, ctx);
  const next = withOverlay(layout, { ...o, tucks, shown });
  return {
    ok: true,
    // A merge while tucked can leave the restored pane behind a different tab.
    layout: reveal(fitLayout(next, nextView, ctx, { mode: "fold" }), pane, ctx),
    view: nextView,
    home: record.home,
  };
}
/** The original side is read from the canonical tree, so drag-to-put-back needs no origin snapshot. */
export function putBackEdge(layout: Layout, pane: string): Edge | undefined {
  const t = layout.overlay?.tucks.find((t) => t.pane === pane);
  const owner = t && parent(layout.root, pane);
  if (!t || !owner || !isSplit(owner)) return undefined;
  const at = owner.children.findIndex((c) => c.id === pane);
  const home = owner.children.findIndex((c) => holds(c, t.home));
  return owner.type === "row" ? (home < at ? "right" : "left") : home < at ? "bottom" : "top";
}
