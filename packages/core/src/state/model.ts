import { serviceOf } from "../features/feature";
import { sameList } from "./equal";
/**
 * One derived Model: what is on screen, what is in each group, what is tucked. Every component and action
 * reads it instead of re-walking the tree or re-resolving. Memoised on what resolve depends on: layout, zoom, area,
 * the kind registry and the pane cap (focus is not part of it; the view only places the zoom overlay).
 */
import * as core from "../layout/engine";
import type {
  ObjectRef,
  Layout,
  LayoutContext,
  NodeId,
  PaneNode,
  Rect,
  ResolvedLayout,
  ShelfEntry,
  StackNode,
  TuckRecord,
  ViewState,
} from "../layout/types";
import { PHONE_BELOW, titleOf, type Env } from "../env";
import type { DocksLayout } from "../docks/types";
import { foldPair, stackPair, type Hinge, type StackPair } from "../present/stack";
import { pageInsets, placement, screenSize } from "../present/placement";
import { currentPane } from "../present/frames";
import { sameRef } from "../layout/ops/ref";
import { own } from "../own";
import { messagesOf } from "./messages";
import type { UiState } from "./types";

/** A tab group as the frame shows it: a deliberate stack, or a fold or tuck group made by resolve. */
export interface Group {
  id: NodeId;
  kind: "stack" | "fold" | "tuck";
  tabs: PaneNode[];
  active: NodeId;
}

/**
 * A pane as an app reads it (`jali.model().panes`): what it shows, its name, where it is and what it is linked to.
 * Read-only; the same object while none of these changed. `R` is the refs of the instance's kinds.
 */
export interface PaneOf<R extends ObjectRef = ObjectRef> {
  readonly id: NodeId;
  readonly ref: R;
  /** Its name: its view on a curated page, else the title its content set (`useTitle`), else its kind's title. */
  readonly title: string;
  /**
   * Where it is: `"shown"` (on screen, its content visible), `"tab"` (behind another tab, or another pane's turn while
   * one pane shows at a time), `"folded"` (folded for room, behind its place's "N folded" chip), `"tucked"` (the
   * person tucked it onto the shelf) or `"hidden"` (no slot: hidden by a curated page, behind a maximised pane, or
   * scrolled out of its row's window).
   */
  readonly where: "shown" | "tab" | "folded" | "tucked" | "hidden";
  /** It has focus. */
  readonly focused: boolean;
  /** Where it is drawn while shown, in CSS pixels from the top left of Jali's root (a pane on the whole screen: the
   *  root's whole box); null while it isn't shown. */
  readonly box: Readonly<Rect> | null;
  /** A list pane's selected item (`select`), when it has one. */
  readonly selected?: R;
  /** The pane it was opened from. */
  readonly linkedTo?: NodeId;
  /** It shows what its `linkedTo` list selects. */
  readonly follows: boolean;
  /** The person kept it: it never shows another object by itself. */
  readonly kept: boolean;
  /** Its tab is pinned. */
  readonly pinned: boolean;
}

/**
 * The layout as it is on screen (`jali.model()`, `useJaliModel`): every pane in tree order, with where each is.
 * Read-only; the same object while nothing in it changed. `R` is the refs of the instance's kinds.
 */
export interface JaliModel<R extends ObjectRef = ObjectRef> {
  /** Every pane in tree order: shown, tabbed, folded, tucked or hidden. */
  readonly panes: readonly PaneOf<R>[];
  /** A pane by id. */
  pane(id: NodeId | undefined): PaneOf<R> | undefined;
  /** The first pane showing the same object as `ref` (its kind's `shows` and identity), whatever its kind. A ref of
   *  a scratch kind matches none. */
  paneOf(ref: ObjectRef): PaneOf<R> | undefined;
  /** Whether pane `id` is on screen (`where === "shown"`): not behind a tab, folded, tucked, hidden or gone. */
  isShown(id: NodeId | undefined): boolean;
}

/** The model as the engine and adapters read it. */
export interface Model {
  /** The pane kinds and page it was built with. */
  env: Env;
  layout: Layout;
  /** Boxes, dividers, groups and shelf, zoom-aware, with each row that scrolls at its scroll position. */
  resolved: ResolvedLayout;
  /** The same, unscrolled: each strip's panes along its content (what `offsetToShow` measures against). */
  content: ResolvedLayout;
  /** Panes in a row that scrolls, scrolled out of its window: on screen in the layout, but not to be seen. */
  outOfView: ReadonlySet<NodeId>;
  /** The same layout as if nothing were zoomed: focus keys move on from a zoomed pane with it. */
  flat: ResolvedLayout;
  /** Every pane in tree order. */
  panes: PaneNode[];
  pane(id: NodeId | undefined): PaneNode | undefined;
  /** The pane's name: its view, the title its content set (useTitle), else its kind's title; "pane" for none. */
  title(id: NodeId | undefined): string;
  /** Panes on screen, reading order (zoom-aware). */
  visible: NodeId[];
  /** Panes on screen, reading order, as if nothing were zoomed. */
  flatVisible: NodeId[];
  groups: Map<NodeId, Group>;
  /** The deliberate (tree) stack holding a pane. Fold and tuck groups exist only in `groups`. */
  stackOf(id: NodeId | undefined): StackNode | undefined;
  tuckOf(id: NodeId | undefined): TuckRecord | undefined;
  /** The pane on screen in the same group as `id` (itself when shown), ignoring zoom. */
  shownWith(id: NodeId): NodeId;
  /** Tucked panes in tree order, each with the pane it sits behind: what the shelf lists. Folded panes are never
   *  here: they wait behind their strip's "N folded" chip. */
  shelf: TuckedEntry[];
  folded: NodeId[];
  /** Panes hidden by the overlay: no slot and no tab (a curated page's hidden views). */
  off: NodeId[];
  /** Every pane except hidden ones, in tree order: what the pane switcher lists while one pane shows at a time. */
  onScreen: PaneNode[];
  /** Phone rule: under the phone width, or even one pane's minimum overflows it, so one pane shows at a time. */
  onePane: boolean;
  /** One pane at a time on a portrait phone with `phone.stack`: the two linked panes shown one above the other. */
  stacked?: StackPair;
  /** Resolved edge/floating/sheet docks (`docks()` feature); undefined without it. */
  docks?: DocksLayout;
}

/** A tucked pane on the shelf. */
export type TuckedEntry = ShelfEntry & { reason: "tucked" };

/** The model without its titles: where everything is. A pane's live title makes a new model that shares it, so what
 *  reads only this needn't hear a title change (`useGeometry`). */
export type ModelGeometry = Omit<Model, "title">;

export interface ModelInput {
  layout: Layout;
  view: ViewState;
  area: { width: number; height: number };
  /** Whole-page usable area (when docks wrap a page); sets the phone breakpoint for the whole window. */
  pageArea?: { width: number; height: number };
  ctx: LayoutContext;
  env: Env;
  /** Titles panes set from their data (useTitle). */
  titles?: Record<NodeId, string>;
  /** A fold that splits the layout in two (the browser's viewport segments). */
  hinge?: Hinge;
  /** Resolved docks (`docks()` feature), if active. */
  docks?: DocksLayout;
}

const indexById = <T extends { id: NodeId }>(items?: readonly T[]) =>
  new Map(items?.map((item) => [item.id, item]));

function resolveViews(
  layout: Layout,
  view: ViewState,
  ctx: LayoutContext,
  env: Env,
  docks?: DocksLayout,
) {
  const lv = docks?.zoomed ? core.tree.unzoom(view) : view;
  const position = serviceOf(env, "positionFloats");
  const project = (v: ViewState) => {
    const boxes = core.resolve(layout, v, ctx);
    position?.(layout, v, ctx, boxes);
    return boxes;
  };
  const content = project(lv);
  const offsets = lv.scroll ?? {};
  const resolved = core.scrolled(content, offsets, ctx.dir);
  const flat = lv.zoomed
    ? core.scrolled(project(core.tree.unzoom(lv)), offsets, ctx.dir)
    : resolved;
  return { content, resolved, flat };
}

export function buildModel({
  layout,
  view,
  area,
  pageArea,
  ctx,
  env,
  titles,
  hinge,
  docks,
}: ModelInput): Model {
  const { content, resolved, flat } = resolveViews(layout, view, ctx, env, docks);
  const outOfView = new Set(
    resolved.panes
      .filter((b) => b.clip && !b.hidden && !core.inWindow(b.rect, b.clip))
      .map((b) => b.id),
  );
  const panes: PaneNode[] = [];
  const byId = new Map<NodeId, PaneNode>();
  const stackByPane = new Map<NodeId, StackNode>();
  const stackById = new Map<NodeId, StackNode>();
  const indexTree = (n: Layout["root"]) => {
    if (n.type === "pane") {
      panes.push(n);
      byId.set(n.id, n);
      return;
    }
    if (n.type === "stack") {
      stackById.set(n.id, n);
      for (const c of n.children) {
        stackByPane.set(c.id, n);
        panes.push(c);
        byId.set(c.id, c);
      }
      return;
    }
    for (const c of n.children) indexTree(c);
  };
  indexTree(layout.root);
  const shown = (r: ResolvedLayout) => r.panes.filter((b) => !b.hidden).map((b) => b.id);
  const tucks = layout.overlay?.tucks ?? [];
  const tuckOf = (id: NodeId | undefined) =>
    tucks.length ? tucks.find((t) => t.pane === id) : undefined;
  const stackOf = (id: NodeId | undefined) => (id ? stackByPane.get(id) : undefined);
  const paneLookup = (id: NodeId | undefined) => (id ? byId.get(id) : undefined);
  const title = titleFn(env, paneLookup, titles);

  const groups = new Map<NodeId, Group>();
  for (const box of resolved.panes) {
    const id = box.stackId;
    if (!id || groups.has(id)) continue;
    const projected = resolved.stacks.find((g) => g.id === id);
    const tree = projected ? undefined : stackById.get(id);
    if (tree) {
      groups.set(id, { id, kind: "stack", tabs: tree.children, active: tree.active });
      continue;
    }
    const members = resolved.panes.filter((b) => b.stackId === id);
    const active = members.find((b) => !b.hidden)?.id ?? members[0]!.id;
    groups.set(id, {
      id,
      kind: projected?.kind ?? "fold",
      tabs: members.flatMap((b) => byId.get(b.id) ?? []),
      active,
    });
  }

  const offscreen = new Map(resolved.shelf.map((e) => [e.paneId, e]));
  const shelf = panes.flatMap((p): TuckedEntry[] => {
    const t = tuckOf(p.id);
    if (!t) return [];
    const e = offscreen.get(p.id);
    const homeId = byId.has(t.home) ? t.home : (e?.homeId ?? t.home);
    return [
      { paneId: p.id, homeId, stackId: e?.stackId ?? stackOf(p.id)?.id ?? "", reason: "tucked" },
    ];
  });

  const off = new Set(flat.panes.filter((b) => b.hidden === "off").map((b) => b.id));
  const model: Model = {
    layout,
    env,
    resolved,
    content,
    outOfView,
    flat,
    panes,
    title,
    tuckOf,
    stackOf,
    shelf,
    groups,
    pane: paneLookup,
    ...(docks ? { docks } : {}),
    visible: shown(resolved),
    flatVisible: shown(flat),
    shownWith(id) {
      const box = core.boxFor(flat, id);
      return (
        (box?.hidden &&
          box.stackId &&
          flat.panes.find((b) => b.stackId === box.stackId && !b.hidden)?.id) ||
        id
      );
    },
    folded: resolved.shelf.filter((e) => e.reason === "folded").map((e) => e.paneId),
    off: [...off],
    onScreen: panes.filter((p) => !off.has(p.id)),
    // Phone width (env.phone.below, default 600, using the whole page when wrapped), or a pane that can't fit even folded.
    onePane:
      (pageArea ?? area).width > 0 &&
      ((pageArea ?? area).width < (env.phone?.below ?? PHONE_BELOW) ||
        // A pane in a row that scrolls runs past the edge by design: it is cut to its strip, not too wide.
        (area.width > 0 &&
          resolved.panes.some(
            (b) => !b.hidden && !b.clip && b.rect.x + b.rect.width > area.width + 0.5,
          ))),
  };
  const current = () => currentPane(model, view);
  // A fold splits the layout: a pane each side of it, presented as the one-pane chrome with two panes.
  const across =
    hinge && env.phone?.fold !== false
      ? foldPair({ env, hinge, onScreen: model.onScreen, current: current() })
      : undefined;
  if (across) {
    model.onePane = true;
    model.stacked = across;
  } else if (model.onePane) {
    const pair = stackPair({ env, view, area, onScreen: model.onScreen, current: current() });
    if (pair) model.stacked = pair;
  }
  return model;
}

/** A pane's name, from the titles panes set (useTitle) over its kind's. */
const titleFn =
  (env: Env, pane: (id: NodeId) => PaneNode | undefined, titles: ModelInput["titles"]) =>
  (id: NodeId | undefined) => {
    const p = id ? (pane(id) ?? env.docks?.pane(id)) : undefined;
    return p ? titleOf(env, p, titles) : messagesOf(env).pane.untitled;
  };

/**
 * A one-entry cache: the same inputs give the same model object, so components can compare by identity. Titles are an
 * overlay on the geometry: a title a pane sets (a live one too) makes a new model that shares everything resolve
 * made, so it never resolves the layout again.
 */
export function modelCache() {
  let last: {
    key: unknown[];
    geometry: Model;
    titles: ModelInput["titles"];
    model: Model;
  } | null = null;
  return (input: ModelInput): Model => {
    const key = [
      input.layout,
      input.view.zoomed,
      input.view.scroll,
      input.area.width,
      input.area.height,
      input.pageArea?.width,
      input.pageArea?.height,
      input.env.kinds.version(),
      input.env.page,
      input.env.phone?.below,
      // Stacked view pairs the focused pane: only then does focus change the model.
      input.env.phone?.stack || input.hinge ? input.view.focused : undefined,
      input.hinge?.axis,
      input.hinge?.start,
      input.hinge?.size,
      input.ctx.paneCap,
      input.ctx.dir,
      input.docks,
    ];
    if (last && sameList(key, last.key)) {
      if (last.titles !== input.titles) {
        const { geometry } = last;
        last.titles = input.titles;
        last.model = { ...geometry, title: titleFn(input.env, geometry.pane, input.titles) };
      }
      return last.model;
    }
    const model = buildModel(input);
    last = { key, geometry: model, titles: input.titles, model };
    return last.model;
  };
}

const sameRect = (a: Readonly<Rect> | null, b: Readonly<Rect> | null) =>
  a === b ||
  (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/** Every field the same: the box by its numbers, a ref by `sameRef`, the rest by value. */
const samePane = (a: PaneOf, b: PaneOf) =>
  Object.keys({ ...a, ...b }).every((k) => {
    const x = a[k as keyof PaneOf],
      y = b[k as keyof PaneOf];
    return (
      x === y ||
      (k === "box"
        ? sameRect(a.box, b.box)
        : typeof x === "object" && sameRef(x as ObjectRef, y as ObjectRef))
    );
  });

/** What the public model is made from besides the engine's model: the store's state it reads. */
export type PublicInput = Pick<
  UiState,
  "view" | "selection" | "area" | "page" | "fullScreen" | "keyboardUp" | "stackShare"
>;

type Placed = ReturnType<typeof placement>;
type Offset = { left: number; top: number };

/** Where the model's panes are drawn, as `placement` worked it out. */
interface Drawn {
  m: Model;
  frames: Map<NodeId, Placed["frames"][number]>;
  flat: Map<NodeId, Model["flat"]["panes"][number]>;
  boxes: Map<NodeId, Model["resolved"]["panes"][number]>;
  /** A pane on the whole screen covers Jali's root, and every other pane. */
  full: NodeId | undefined;
  /** One pane at a time (Single view). */
  single: boolean;
  /** The whole screen, for a pane on it. */
  screen: Rect;
  bleed: Offset;
  inner: Offset;
}

const at = (r: Rect, o: Offset) => ({ ...r, x: r.x + o.left, y: r.y + o.top });

/** A pane the layout hides, or a frame that is hidden or covered. */
const offScreen = (d: Drawn, id: NodeId, f: Placed["frames"][number]) =>
  d.flat.get(id)?.hidden === "off" || f.hidden || f.covered;

/**
 * Where a pane is drawn, in the root's coordinates: a maximised pane before its row's scroll, a pane in a row that
 * scrolls where the row has scrolled it, while it is in the row's window. `null` when it isn't drawn.
 */
function drawnBox(d: Drawn, id: NodeId): Rect | null {
  const f = d.frames.get(id);
  if (!f || offScreen(d, id, f)) return null;
  if (d.full) return d.full === id ? d.screen : null;
  if (f.zoomed || !f.strip) return at(f.rect, d.bleed);
  return f.outOfView ? null : at(d.boxes.get(id)!.rect, d.inner);
}

/** Where a pane is, as the model says: shown, tucked, folded, a tab, or hidden. */
function whereOf(d: Drawn, id: NodeId, box: Rect | null): PaneOf["where"] {
  const flat = d.flat.get(id)?.hidden;
  if (flat === "off") return "hidden";
  if (box) return "shown";
  if (d.m.tuckOf(id)) return "tucked";
  if (d.m.folded.includes(id)) return "folded";
  return (!d.full && d.single) || flat === "tab" ? "tab" : "hidden";
}

/**
 * The public model (`jali.model()`), worked out again on every read and kept while nothing in it changed: each pane
 * keeps its object while its fields are the same, and the model its object while every pane does. Titles are read
 * each time, since a kind's title can read the app's own data. Where each pane is comes from `placement`, the
 * calculation the adapter draws with, so the model says what is on screen.
 */
export function publicModel(env: Env) {
  let last: JaliModel | undefined;
  let from: unknown[] = [];
  return (m: Model, s: PublicInput): JaliModel => {
    const { view, selection, area, fullScreen } = s;
    // Nothing it is made from changed: only a title can have (a kind's title reading the app's data).
    const key = [
      m,
      view.focused,
      view.zoomed,
      selection,
      area,
      !!s.page,
      fullScreen,
      s.keyboardUp,
      s.stackShare,
    ];
    if (last && sameList(key, from) && last.panes.every((p) => p.title === m.title(p.id)))
      return last;
    from = key;
    const was = indexById(last?.panes);
    const boxes = indexById(m.resolved.panes);
    const flat = indexById(m.flat.panes);
    const placed = placement(m, view, {
      area,
      page: !!s.page,
      keyboardUp: !!s.keyboardUp,
      share: s.stackShare,
    });
    const frames = new Map(placed.frames.map((f) => [f.node.id, f]));
    // A pane on the whole screen covers Jali's root, and every other pane.
    const full = fullScreen && frames.get(fullScreen)?.hidden === false ? fullScreen : undefined;
    const d: Drawn = {
      m,
      frames,
      flat,
      boxes,
      full,
      single: placed.presentation === "onePane",
      screen: {
        x: 0,
        y: 0,
        ...screenSize(area, env.spacing.inset, pageInsets(m, !!s.page)),
      },
      bleed: placed.bleed,
      inner: placed.inner,
    };
    const panes = m.panes.map((node): PaneOf => {
      const { id } = node;
      const box = drawnBox(d, id);
      const selected = own(selection, id)?.ref;
      const p: PaneOf = Object.freeze({
        id,
        ref: node.ref,
        title: m.title(id),
        where: whereOf(d, id, box),
        focused: view.focused === id,
        box: box && Object.freeze({ ...box }),
        ...(selected ? { selected } : {}),
        ...(node.linkedTo ? { linkedTo: node.linkedTo } : {}),
        follows: !!node.follows,
        kept: !!node.kept,
        pinned: !!node.pinned,
      });
      const before = was.get(id);
      return before && samePane(before, p) ? before : p;
    });
    if (last && sameList(panes, last.panes)) return last;
    const byId = indexById(panes);
    return (last = Object.freeze({
      panes: Object.freeze(panes),
      pane: (id: NodeId | undefined) => (id ? byId.get(id) : undefined),
      paneOf: (ref: ObjectRef) => panes.find((p) => env.kinds.sameObject(p.ref, ref)),
      isShown: (id: NodeId | undefined) => (id ? byId.get(id)?.where === "shown" : false),
    }));
  };
}
