import type { ViewState } from "../types";
import { allPanes, slots, type Projected } from "./overlay";
const cmp = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
/**
 * Which displayed slot to fold next. Runs only when a fold is needed (structural or size change), never on focus.
 * Protected: the focused pane, its source and its direct details.
 * Order: supporting slots, unprotected released, unprotected kept, protected released, protected kept, primary
 * slots and rows that scroll (a strip holds a whole sequence: folding it hides the most), the focused slot. Priority comes from the pane (a designed arrangement says which panes give way first).
 * Within a tier: unlinked panes, then the far end of link chains (deepest from focus), then least recently
 * focused, then narrowest, then reading order. With no focused pane, the first pane in reading order stands in.
 */
export function chooseFold(
  root: Projected,
  view: ViewState,
  order: Map<string, number>,
): Projected | undefined {
  return rankFolds(root, view, order)[0];
}

type LinkOf = (p: Projected) => string | undefined;

/** With no focus yet (boot, a shared link), the first pane in reading order counts as focused: apps focus it first. */
function focusedOf(view: ViewState, ids: Set<string>, order: Map<string, number>) {
  if (view.focused && ids.has(view.focused)) return view.focused;
  return [...ids].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))[0];
}

/** The focused pane, its source and the panes it opened: they fold last but for kept panes. */
function protectedOf(panes: Projected[], linkOf: LinkOf, focused: string): Set<string> {
  const ids = new Set<string>([focused]);
  const source = linkOf(panes.find((p) => p.id === focused)!);
  if (source) ids.add(source);
  for (const p of panes) if (linkOf(p) === focused) ids.add(p.id);
  return ids;
}

/** Undirected link distance from the focused pane; unreachable chains are infinitely far (absent). */
function distancesFrom(panes: Projected[], linkOf: LinkOf, focused: string): Map<string, number> {
  const near = new Map<string, string[]>();
  const join = (a: string, b: string) => {
    const list = near.get(a);
    if (list) list.push(b);
    else near.set(a, [b]);
  };
  for (const p of panes) {
    const source = linkOf(p);
    if (!source) continue;
    join(source, p.id);
    join(p.id, source);
  }
  const distance = new Map<string, number>([[focused, 0]]);
  const queue = [focused];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head]!;
    for (const next of near.get(id) ?? []) {
      if (distance.has(next)) continue;
      distance.set(next, distance.get(id)! + 1);
      queue.push(next);
    }
  }
  return distance;
}

/** How a slot ranks for folding, on what it holds. */
interface Ranking {
  focused: string | undefined;
  protectedIds: Set<string>;
  linkedIds: Set<string>;
  distance: Map<string, number>;
  /** Each pane's place in the focus history, most recent first. */
  recency: Map<string, number>;
  order: Map<string, number>;
}

/** The focused pane's slot folds last; a supporting one first; then a primary pane or a row that scrolls; then the
 *  protected ones, and kept ones above the rest. */
function tierOf(r: Ranking, slot: Projected, members: Projected[]): number {
  const kept = Number(members.some((p) => p.pane!.kept));
  if (members.some((p) => p.id === r.focused)) return 4;
  if (members.every((p) => p.pane!.priority === "supporting")) return -1;
  if (members.some((p) => p.pane!.priority === "primary") || slot.scroll) return 3.5;
  return members.some((p) => r.protectedIds.has(p.id)) ? 2 + kept : kept;
}

function score(r: Ranking, slot: Projected) {
  const members = allPanes(slot);
  return {
    slot,
    tier: tierOf(r, slot, members),
    linked: Number(members.some((p) => r.linkedIds.has(p.id))),
    depth: Math.max(...members.map((p) => r.distance.get(p.id) ?? Infinity)),
    recent: Math.min(...members.map((p) => r.recency.get(p.id) ?? Infinity)),
    width: slot.bounds.width,
    order: Math.min(...members.map((p) => r.order.get(p.id) ?? Infinity)),
  };
}

/** Every displayed slot, the one to fold first at the front (`chooseFold`'s order). Empty below two slots. */
export function rankFolds(
  root: Projected,
  view: ViewState,
  order: Map<string, number>,
): Projected[] {
  const displayed = slots(root);
  if (displayed.length < 2) return [];
  const panes = allPanes(root);
  const ids = new Set(panes.map((p) => p.id));
  const linkOf: LinkOf = ({ pane }) => {
    const id = pane!.linkedTo;
    return id && ids.has(id) ? id : undefined;
  };
  const focused = focusedOf(view, ids, order);
  const recency = new Map<string, number>();
  view.focusHistory.forEach((id, i) => {
    if (!recency.has(id)) recency.set(id, i);
  });
  const r: Ranking = {
    focused,
    protectedIds: focused ? protectedOf(panes, linkOf, focused) : new Set(),
    linkedIds: new Set(panes.flatMap((p) => (linkOf(p) ? [p.id, linkOf(p)!] : []))),
    distance: focused ? distancesFrom(panes, linkOf, focused) : new Map(),
    recency,
    order,
  };
  return displayed
    .map((slot) => score(r, slot))
    .sort(
      (a, b) =>
        cmp(a.tier, b.tier) ||
        cmp(a.linked, b.linked) ||
        cmp(b.depth, a.depth) ||
        cmp(b.recent, a.recent) ||
        cmp(a.width, b.width) ||
        cmp(a.order, b.order),
    )
    .map((s) => s.slot);
}
