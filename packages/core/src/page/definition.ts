/**
 * A curated page's definition: a page about one item (a loan application), with a list beside it (the queue), a
 * header, and a tab strip of views. A free layout has none: the person builds the layout.
 *
 * Two modes, the person's choice. Single (default): one view at a time, chosen from the tabs, like any web app; links
 * open as a peek. Split view: the tabs become a palette of views that can be dragged into split layouts with full
 * freedom; it starts from the page's designed layout (Overview's sections as panes). Each view exists once: a view
 * that is closed goes back to the tabs. Following a link opens an "opened" pane after the layout.
 *
 * A link carries content only (item, focused view, opened panes); the mode and the split layout are personal.
 */
import type {
  Edge,
  KindRegistry,
  Layout,
  LayoutContext,
  NodeId,
  ObjectRef,
  Rect,
  CloseUndo,
  ViewState,
} from "../layout/types";
import type { LayoutInput } from "../layout/build";
import type { CommandDef } from "../commands/registry";
import type { MessageOverrides } from "../state/messages";
import type { Outcome, RefusalStep, Snapshot } from "../state/commit/outcome";
import type { Step } from "../actions/step";
import type { ClosingOptions, Placed } from "../actions/layout-policy";
import type { Placement } from "../layout/ops/open";
import type { UiState } from "../state/types";
import type { PagePrefs } from "./prefs";
import type { StoragePort } from "../ports";
import type { Env } from "../env";

/** One of a curated page's views. Adapters add its icon (@jali/react: PageView). */
export interface RoleBase {
  id: string;
  label: string;
  priority: "primary" | "supporting";
}

export type ViewMode = "single" | "split";

/** A curated page's item id: a number (`4`) or a string (a UUID, a slug). A link carries it as text; a page whose
 *  `firstItem` is a number gets numbers back. */
export type ItemId = string | number;

/**
 * `id` as the page's item type, or undefined when it can't be one: a page whose items are numbers (its `firstItem` is
 * one) never gets text, so a `bind` written for numbers never sees `"abc"`.
 */
export function readItem(id: unknown, first: ItemId): ItemId | undefined {
  if (typeof id === "number") return Number.isFinite(id) ? id : undefined;
  if (typeof id !== "string") return undefined;
  if (typeof first !== "number") return id;
  const n = Number(id);
  return id.trim() !== "" && Number.isFinite(n) ? n : undefined;
}

/**
 * Where a page from `definePage` keeps its engine: the code that runs a curated page. It is on the page, not in the
 * instance, so an app without a page never ships it.
 */
export const PAGE: unique symbol = /* @__PURE__ */ Symbol.for("jali.page");

/** Optional floor `{ width, height }` in pixels for a curated page's chrome (Rail, Header, PageTabs) beside docks.
 *  Jali measures the page's real chrome automatically; set this only to enforce a minimum floor (or in headless tests). */
export interface PageChrome {
  width?: number | undefined;
  height?: number | undefined;
}

/** A curated page, framework-free. Adapters add its rail and header (@jali/react: Page). Make one with
 *  `definePage`, which gives it its engine. */
export interface PageBase<V extends RoleBase = RoleBase, I extends ItemId = ItemId> {
  id: string;
  name: string;
  /** Singular noun for the active item ("application"). */
  itemNoun: string;
  /** The views, in tab order. A view's pane id is its id. */
  roles: V[];
  /** The view Single mode opens on. */
  home: string;
  /** Split view's designed starting layout: every view is in the tree; those not shown are hidden. */
  build(item: I): LayoutInput;
  /** What each view shows for an item; another item swaps these in place. */
  bind(item: I): Record<string, ObjectRef>;
  /** The item the page opens on. Its type (number or string) is the type of every item id the page is given. */
  firstItem: I;
  /** Optional floor `{ width, height }` in pixels for this page's chrome beside docks (Jali measures the real chrome). */
  chrome?: PageChrome | undefined;
  /** Set by `definePage`: the code that runs the page. Never set it yourself. */
  readonly [PAGE]?: PageEngine;
}

/** @deprecated Use PageBase. */
export type ProfileBase<V extends RoleBase = RoleBase, I extends ItemId = ItemId> = PageBase<V, I>;

/** Where the page opens (`jali.page.open`), and what a link brings with it (adapters). */
export interface OpenPage {
  item?: ItemId | undefined;
  tab?: string | undefined;
  /** The panes opened by following links, after the views. */
  opened?: ObjectRef[];
  /** The opened pane a link maximised, by its place among `opened` (from 1). */
  zoomOpened?: number | undefined;
  fromUrl?: boolean;
  view?: Partial<ViewState>;
}

/** Where ⌥-click would put a view (adapters: the preview over the panes). */
export interface BesidePreview {
  /** Where the view opens. */
  incoming: Rect;
  /** Other views whose rect changes, at their new rect. */
  moved: { id: NodeId; rect: Rect }[];
  /** Views that leave the screen (back to the tabs, or behind a tab). */
  leaving: NodeId[];
}

/**
 * The curated page's code (page/engine.ts), reached only through a page made with `definePage`: its steps, what the
 * free layout's own steps ask of it, its commands and its English words. Adapters reach it as
 * `store.env.pageEngine`; apps never do.
 */
export interface PageEngine {
  // Its steps, each with its own check and controls (actions/step.ts).
  open: Step<[OpenPage?]>;
  leave: Step<[]>;
  setMode: Step<[ViewMode]>;
  showView: Step<[string]>;
  /** ⌥-click on a view's tab: the view opens beside the one in front. */
  showViewBeside: Step<[string]>;
  placeTab: Step<[string, NodeId, Edge | "centre"]>;
  showItem: Step<[ItemId]>;
  back: Step<[]>;
  reset: Step<[]>;
  /** Closing `ids` on the page, for every close (`close`, Close other tabs, Back): views go back to the page tabs and
   *  never close; the other panes close, as one change with one undo entry; `focus` is where focus ends. A view is
   *  always left in front. */
  closing(
    x: Snapshot,
    ids: readonly NodeId[],
    kind: "close" | "closeOthers",
    o?: ClosingOptions,
  ): PageClosing;
  /** How a link from `source` opens while the page is open: `openBeside` asks, and does what it says. */
  opening(x: Snapshot, source: NodeId, ref: ObjectRef, edge?: Edge): PageOpening;
  /** Panes an undo put back (`keep`): views they would fold go back to the page tabs instead (`settleViews`). */
  restored(x: Snapshot, placed: Placed, keep: NodeId[]): Placed;
  /** What leaving the page for a layout keeps (a preset, `setLayout`, a link to a free layout). */
  leaving(x: Snapshot): Partial<UiState>;
  /** What the page saves for the person when the state went from `prev` to `s`; undefined when nothing it saves
   *  changed. */
  prefsToSave(s: UiState, prev: UiState, ctx: LayoutContext): PagePrefs | undefined;
  /** Read and write this device's saved mode and split layout for the page, kept on the engine so an app without a
   *  page ships neither page/prefs.ts nor the layout codec. */
  loadPrefs(storage: StoragePort, page: string, kinds: KindRegistry): PagePrefs;
  savePrefs(storage: StoragePort, page: string, prefs: PagePrefs): void;
  besidePreview(x: Snapshot, view: string): BesidePreview | undefined;
  /** The page's commands, listed after the layout commands. */
  commands(env: Env): CommandDef[];
  /** The page's English: the `page` area, and the announcements, command titles and toasts only a page uses. */
  words: MessageOverrides;
}

/** A close planned on a curated page (`PageEngine.closing`): the layout after it, the undo entry for what closed and
 *  what to say about views sent back to the page tabs; or why it can't happen. */
export type PageClosing =
  | RefusalStep
  | { layout: Layout; view: ViewState; undo?: CloseUndo | undefined; sent?: string | undefined };

/**
 * How a link opens while a curated page is open (`PageEngine.opening`): `instead`, the page's own outcome (a peek,
 * the pane already showing the object); or how `openBeside` opens it: where the new pane goes, what opening it
 * starts, and, short of room, the tab it becomes instead.
 */
export type PageOpening =
  | { instead: Outcome }
  | {
      place?: Placement;
      patch?: Partial<UiState>;
      asTab(fromSelection: boolean): {
        layout: Layout;
        view: ViewState;
        opened: NodeId;
        sent: NodeId[];
      };
    };

/** The engine of the instance's page, if it has one. */
export const pageEngineOf = (page: PageBase | null | undefined): PageEngine | undefined =>
  page?.[PAGE];

/** The page's view `id`, if it has one. */
export const viewOf = <V extends RoleBase>(
  page: PageBase<V, any>,
  id: string | undefined,
): V | undefined => page.roles.find((v) => v.id === id);
