/**
 * The instance's state and the shapes in it: what the store holds (`UiState`), what an address holds of it
 * (`UrlState`), and what the adapter measures. Types only.
 */
import type {
  Direction,
  Edge,
  Layout,
  NodeId,
  ObjectRef,
  UndoEntry,
  ViewState,
} from "../layout/types";
import type { PaneActivity, PaneAttributes, PaneCommand } from "../kinds/define";
import type { PaneReport } from "../actions/content";
import type { ChooseOptions } from "../actions/choose";
import type { ItemId, ViewMode } from "../page/definition";
import type { Hinge } from "../present/stack";
import type { TabDrop } from "../gestures/dnd";
import type { HistoryMode } from "./commit/outcome";
import type { ConfirmState } from "./commit/guard";
import type { Settings } from "./settings";
import type { PagePrefs } from "../page/prefs";
import type { HeldStates } from "./pane-state";
import type { WideSnapshot } from "./one-pane";
import type { DocksState } from "../docks/types";

/** A drag in progress. `label` names a view dragged from a page's tabs, which may not be on screen. */
export interface DndState {
  dragged: NodeId;
  x: number;
  y: number;
  target?: NodeId | undefined;
  zone?: Edge | "centre" | undefined;
  label?: string | undefined;
  /** Over its own tab strip: where the tab would go (gestures/dnd.ts). */
  tabAt?: TabDrop | undefined;
}
/** A chooser dialog: ⌘K "Add to tabs of…" (`merge`), or an item asked for by the app (`choose`, actions/choose.ts). */
export type ChooserState =
  | { kind: "merge"; source: NodeId }
  | { kind: "choose"; request: ChooseOptions<unknown> };

/** A curated page in use (page/definition.ts): the item, the mode, the view Single shows, and what this person may do. */
export interface PageState {
  /** The page's id: what a link names (`?page=loan-review`). */
  profile: string;
  item: ItemId;
  mode: ViewMode;
  /** The view Single mode shows (in Split view, the last view focused). */
  tab: string;
}

/** A list's selected item, as its pane reported it (`select`). `inResults: false`: the list's filter no longer shows it. */
export interface Selection<R extends ObjectRef = ObjectRef> {
  ref: R;
  inResults: boolean;
}

/** Measured geometry of a curated page's chrome and layout box inside `pageArea`. */
export interface PageMeasure {
  /** Chrome width on each side of `<Panes>` inside `.jali-dock-content` (handles both LTR and RTL rails). */
  left: number;
  right: number;
  /** Chrome height above and below `<Panes>` inside `.jali-dock-content` (e.g. Header + PageTabs). */
  top: number;
  bottom: number;
  /** `<Panes>`'s top-left corner relative to `pageArea`'s origin (the dock frame's inset), for directional focus. */
  offset: { x: number; y: number };
  /** The content box's width when `top` and `bottom` were measured, so core can tell the chrome height at the width
   *  docks leave it apart from a probed one. */
  width?: number | undefined;
  /** Probed chrome height keyed by content box width (px -> height), measured before paint. */
  sideHeights?: Readonly<Record<number, number>> | undefined;
  /** Set while a Header that resizes in script settles: docks may shrink or float, but not grow. */
  hold?: DockHold | undefined;
}

/**
 * The most room each edge's docks may take while the page settles (0: stay floating). It holds only for the docks
 * state and layout it was taken with: any change to either solves freely again.
 */
export interface DockHold {
  docks: DocksState;
  layout: Layout;
  cap: Readonly<Partial<Record<Edge, number>>>;
}

/** Raw `.jali-layout` element size and the dock content span active when it was measured (used to derive `area`). */
export interface LayoutBoxMeasure {
  width: number;
  height: number;
  spanX: number;
  spanY: number;
}

export interface UiState {
  layout: Layout;
  /** Null in the free layout, where the person builds the layout. */
  page: PageState | null;
  /** The person's mode and split layout (while Split view is on screen, the live layout is the truth). */
  prefs: PagePrefs;
  view: ViewState;
  /** The preset last chosen ("Reset layout" rebuilds it); undefined in an instance without presets. */
  presetId: string | undefined;
  /** The panes placed by the initial app layout (under the default cap) or the preset last chosen: as many of them as
   *  are still there keep room beside each other (`paneCapOf`, state/invariants.ts), until `setLayout` or an explicit
   *  `changeSettings({ paneCap })` clears it. */
  presetPanes?: readonly NodeId[] | undefined;
  /** An explicit limit takes precedence even when it equals the default. */
  explicitPaneCap?: boolean;
  settings: Settings;
  /** The system's colour preference, for the "system" theme. */
  systemDark: boolean;
  /** Undo (⌘K ⌘Z, the Undo toast): closes and tucks, most recent last (state/undo.ts). */
  undoStack: UndoEntry[];
  activity: Record<NodeId, PaneActivity>;
  peekSource?: NodeId | undefined;
  /** Each list pane's selected item; its following detail shows it (layout/ops/follow.ts). */
  selection: Record<NodeId, Selection>;
  dnd: DndState | null;
  resizeMode: NodeId | null;
  paletteOpen: boolean;
  settingsOpen: boolean;
  chooser: ChooserState | null;
  /** The pane whose title is being renamed in place (`actions.startRename`), and the object (`objectKey`) it showed
   *  when it began: the rename ends with that object (state/invariants.ts). */
  renaming: { pane: NodeId; object: string } | null;
  /** Objects opened this session, most recent first (the launcher's "Recent"). */
  recent: ObjectRef[];
  area: { width: number; height: number };
  /** Raw `.jali-layout` element box (set by `watchMeasure`) so core can derive `area` whenever `paneInset` changes. */
  layoutBox?: LayoutBoxMeasure | undefined;
  /** The whole page's usable size (minus inset), measured on the dock frame when docks wrap a page.
   *  When absent (headless tests or layout-only apps), docks fall back to `area`. */
  pageArea?: { width: number; height: number } | undefined;
  /** Measured chrome size and `<Panes>` offset for the active curated page, used by the two-pass dock solver
   *  and directional focus. */
  pageChrome?: PageMeasure | undefined;
  /** The on-screen keyboard is up (the adapter measures it): stacked view shows the focused pane alone. */
  keyboardUp?: boolean | undefined;
  /** Stacked view: the top pane's share, once the person moved the divider (the adapter sets it). */
  stackShare?: number | undefined;
  /** The pane on the whole screen (`actions.toggleFullScreen`): maximised, with the page in the browser's full
   *  screen. Not in the layout or the address. */
  fullScreen?: NodeId | undefined;
  /** A fold that splits the layout in two, measured from the browser's viewport segments; unset on a flat screen
   *  and in browsers without them. */
  hinge?: Hinge | undefined;
  /** The arrangement just before one pane at a time began, put back when it ends (state/one-pane.ts). */
  wide: WideSnapshot | null;
  /** The reading direction the panes are laid out in: right to left, a row starts at the right. Read from the page
   *  when the instance is measured, unless `createJali({ dir })` fixed it. */
  dir: Direction;
  /** Layout changes of the reshape class so far (state/commit/policy.ts): the layout animates on a new one. */
  reshapes: number;
  /** A page tab hovered with ⌥ held: the instance previews where it would open beside. */
  ghost: string | null;
  /** Panes with unsaved work, and what it is (useUnsaved). */
  unsaved: Record<NodeId, string>;
  /** A change that would lose unsaved work, held until the person discards it or keeps editing. */
  confirm: ConfirmState | null;
  /** Each pane's commands for ⌘K (useCommands). */
  paneCommands: Record<NodeId, PaneCommand[]>;
  /** Titles panes set from their data (useTitle), in place of their kind's title. Not saved; a pane that shows
   *  another object loses its title until it sets one again. */
  titles: Record<NodeId, string>;
  /** Short titles panes gave beside their title (`useTitle(title, { short })`), for a tab too narrow for the whole
   *  title ("#4" for "Application 4"). Cleared with the title. */
  shortTitles: Record<NodeId, string>;
  /** `data-*` attributes panes set from their data (usePaneAttributes), put on everything that stands for the pane.
   *  Not saved; cleared, like a title, when the pane closes or shows another object. */
  paneAttributes: Record<NodeId, PaneAttributes>;
  /** What each caller of the pane hooks reports, per pane and caller: the one source of `activity`, `unsaved`,
   *  `paneCommands`, `titles`, `shortTitles` and `paneAttributes`, which are made from it on every write that changes it
   *  (state/reports.ts, state/invariants.ts) and written nowhere else. */
  paneReports: Record<NodeId, Record<string, PaneReport>>;
  /** Each pane's own state (usePaneState): JSON values, kept through folds, tabs and reloads, dropped on close. */
  paneState: Record<NodeId, Record<string, unknown>>;
  /** The object (`objectKey`) each pane's state belongs to: a pane that shows another object under the same id
   *  (a reused id, an undo, a reload) never reads it. */
  paneStateOf: Record<NodeId, string>;
  /** Pane state an undo could still bring back, by pane id and object (`objectKey`): another object's state under the
   *  same id took its place (A, then B in its pane, then Undo brings A back with A's state). Not saved. */
  paneStateHeld: HeldStates;
  /** The list (`objectKey`) each selection was made in: a new list under a closed list's id starts without it. */
  selectionOf: Record<NodeId, string>;
  /** The live region's text; `seq` makes a repeat a new announcement. */
  announcement: { text: string; seq: number };
  /** App-lifetime edge docks (`docks()` feature). Absent without the feature. */
  docks?: DocksState | undefined;
}

export interface UrlState {
  /** The layout on screen. */
  layout: Layout;
  /** Focus, the maximised pane and where rows that scroll came to rest. Never the peek: a reload closes it. */
  view: ViewState;
  /** The preset the layout came from, if any. */
  presetId: string | undefined;
  /** The curated page open, if any: a page link carries its item and view, not the layout. */
  page: PageState | null;
}

/** Writes the instance to an address: `createJali({ url })` takes one for a router of the host's own. */
export interface UrlWriter {
  /** `state` reads the instance when the write happens (a debounced write reads it late, so it writes the latest). */
  write(state: () => UrlState, mode: HistoryMode): void;
  /** The address to share ("Copy link"). */
  href?(): string;
  /** The instance is going away (`jali.destroy()`): drop a write still waiting (a debounced one), and every later
   *  one. */
  cancel?(): void;
  /** The instance stopped (`<JaliRoot>` unmounted) and may start again: drop a write still waiting, which would land
   *  on the next route's address, but keep writing after. */
  drop?(): void;
  /** The page is leaving (a reload, a closed tab, a hidden page): write a replace still waiting, now. */
  flush?(): void;
}

/** The panes' element as the adapter measured it (`store.measure`). */
export interface Measurement {
  area: { width: number; height: number };
  /** Raw `.jali-layout` client box + dock content span when measured (optional: absent in headless tests). */
  layoutBox?: LayoutBoxMeasure | undefined;
  dir: Direction;
  hinge: Hinge | undefined;
}
