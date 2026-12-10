/**
 * Docks: app-lifetime panes sitting at the workspace's edges, outside the layout tree (#100).
 * Types live here so core's shared interfaces (`FeatureServices`, `UiState`, `Jali`, `Model`) can reference them
 * without pulling any dock implementation into apps that don't import `jali-layout/docks`.
 */
import type { Edge, NodeId, ObjectRef, PaneNode, Rect, ViewState } from "../layout/types";
import type { CommandDef } from "../commands/registry";
import type { JaliInput } from "../dom/input";
import type { Env } from "../env";
import type { ActionResult, CloseRequest, RefusalStep, Snapshot } from "../state/commit/outcome";
import type { StoragePort } from "../ports";
import type { JaliStore } from "../state/store";
import type { UiState } from "../state/types";

/** The four workspace edges where a dock can be pinned. */
export type DockEdge = Edge;

/** Anywhere a dock may live: one of the four edges, floating over the panes, or popped out into its own window. */
export type DockPlace = DockEdge | "float" | "out";

/** A dock's bounds on one axis. Numbers in (0, 1] are a share of Jali's room on that axis; numbers > 1 are CSS pixels. */
export interface DockBounds {
  min?: number | undefined;
  default?: number | undefined;
  max?: number | undefined;
}

/** A dock's size bounds on each axis: at the left or right it takes `width`, at the top or bottom `height`, and
 *  floating both. */
export interface DockSize {
  width?: DockBounds | undefined;
  height?: DockBounds | undefined;
}

/** Options for `dock(id, ref, options)`. */
export interface DockOptions {
  /** Where the dock opens first. Default: first allowed place (or `"right"`). */
  at?: DockEdge | "float" | undefined;
  /** Places the person may move this dock to. Default: all edges, `"float"`, and `"out"`. */
  places?: readonly DockPlace[] | undefined;
  /** Size bounds on each axis, `width` and `height`, each `min`, `default` and `max` (default `max: 0.5`). */
  size?: DockSize | undefined;
  /** Whether the dock starts open before personal storage says otherwise. Default: `false`. */
  open?: boolean | undefined;
  /** Optional display label used in ⌘K commands before the pane sets a title. */
  label?: string | undefined;
}

/** One declared dock, made with `dock(id, ref, options)`. */
export interface DockDefinition<R extends ObjectRef = ObjectRef> {
  readonly id: NodeId;
  readonly ref: R;
  readonly at: DockEdge | "float";
  readonly places: readonly DockPlace[];
  readonly size: DockSize;
  readonly open: boolean;
  readonly label?: string | undefined;
}

/** Persisted and live state of a single dock. */
export interface DockRecord {
  open: boolean;
  /** The person's chosen place (kept even when forced to float for lack of room or shown as a phone sheet). */
  at: DockEdge | "float";
  /** The size the person gave it on each axis, in pixels: its width at the sides, its height at the top or bottom. */
  size?: { width?: number | undefined; height?: number | undefined } | undefined;
  /** Floating box position in workspace coordinates (pixels), once dragged by its header. */
  floatAt?: { x: number; y: number } | undefined;
  /** Currently popped out into a Document Picture-in-Picture window. */
  poppedOut?: boolean | undefined;
  /** Monotonic order counter so the most recently opened/moved dock wins tie-breaks (e.g. active tab / float). */
  order: number;
}

/** State slice stored on `UiState.docks` (present only when the `docks()` feature is active). */
export interface DocksState {
  byId: Readonly<Record<NodeId, DockRecord>>;
  /** Active dock id per edge when 2+ docks share that edge as tabs. */
  active: Readonly<Partial<Record<DockEdge, NodeId>>>;
  /** Next monotonic order value. */
  seq: number;
}

/** Public snapshot of a single dock (`jali.docks.get(id)`). */
export interface DockState {
  readonly id: NodeId;
  /** Display label for this dock (its declared `label`, live title, or kind title). */
  readonly label: string;
  readonly open: boolean;
  /** The person's chosen place (`left`, `right`, `top`, `bottom`, or `float`). */
  readonly at: DockEdge | "float";
  /** Effective place on screen right now, or `null` while closed. */
  readonly place: DockPlace | "sheet" | null;
  /** Its width at the left or right and its height at the top or bottom, in pixels; floating, it takes both. */
  readonly size: { readonly width: number; readonly height: number };
  /** Whether the dock is currently floating (either by choice or forced by lack of room). */
  readonly floating: boolean;
  /** Whether the dock is currently popped out in its own window. */
  readonly poppedOut: boolean;
  /** Allowed places configured for this dock. */
  readonly places: readonly DockPlace[];
}

/** Event emitted on `jali.on("dock", ...)` whenever a dock opens, closes, or changes place. */
export interface DockEvent {
  readonly id: NodeId;
  readonly open: boolean;
  readonly at: DockPlace;
}

/** A docked slot occupying one edge of the workspace. When 2+ docks share the edge, they render as tabs. */
export interface DockSlot {
  readonly edge: DockEdge;
  readonly rect: Rect;
  readonly panes: readonly NodeId[];
  readonly active: NodeId;
  readonly size: number;
  readonly min: number;
  readonly max: number;
}

/** An APG window splitter separating a docked slot from the layout. */
export interface DockDivider {
  readonly edge: DockEdge;
  readonly dockId: NodeId;
  readonly orientation: "vertical" | "horizontal";
  readonly rect: Rect;
  readonly value: number;
  readonly min: number;
  readonly max: number;
}

/** A dock floating over the workspace (at most one at a time; multiple unplaced docks share its tabs). */
export interface FloatingDock {
  readonly id: NodeId;
  /** Every open dock sharing the floating box (in declaration order), so none is ever unreachable when room runs out. */
  readonly panes: readonly NodeId[];
  readonly rect: Rect;
  /** `true` when floating only because the workspace became too narrow/short to dock it. */
  readonly forced: boolean;
}

/** An open dock shown as a sheet over the shown pane on a phone (`onePane`). */
export interface DockSheet {
  readonly id: NodeId;
  readonly panes: readonly NodeId[];
}

/** Edge offsets in CSS pixels on all four sides (shared by the dock solver and React adapter). */
export interface EdgeInsets {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Resolved geometry of all docks and the remaining middle box for the layout tree. */
export interface DocksLayout {
  /** Remaining room inside the workspace (relative to the workspace's inset origin) for the layout tree. */
  readonly middle: Rect;
  /** Occupied edge slots (side docks own corners; top/bottom sit between them). */
  readonly slots: readonly DockSlot[];
  /** Splitters for each occupied edge slot. */
  readonly dividers: readonly DockDivider[];
  /** The single floating dock, if any. */
  readonly floating: FloatingDock | null;
  /** Phone-width sheet, if any dock is open in one-pane mode. */
  readonly sheet: DockSheet | null;
  /** Popped-out dock ids. */
  readonly poppedOut: readonly NodeId[];
  /** Maximised dock id (covers the workspace; layout panes wait behind it, paused). */
  readonly zoomed: NodeId | null;
  /** Remaining pixels along each axis before a dock would force layout panes to fold (excluding the dock's gap). */
  readonly room?: { readonly width: number; readonly height: number } | undefined;
  /** Curated-page content box offsets inside `.jali-dock-frame` (computed once in core for both CSS and solver). */
  readonly contentInset?: EdgeInsets | undefined;
  /** Curated-page `<Panes>` padding on each side: omits redundant inset where a pane already borders a dock. */
  readonly paneInset?: EdgeInsets | undefined;
}

/** Public docks namespace on a Jali instance (`jali.docks`). */
export interface JaliDocks {
  open(id: NodeId): ActionResult;
  close(id: NodeId): ActionResult;
  toggle(id: NodeId): ActionResult;
  move(id: NodeId, place: DockPlace): ActionResult;
  resize(id: NodeId, size: { width?: number; height?: number }): ActionResult;
  get(id: NodeId): DockState | undefined;
  list(): readonly DockState[];
}

/** Engine service attached by `docks()` via `FeatureServices.docks`. Core calls this; apps never do. */
export interface DocksEngine {
  readonly definitions: readonly DockDefinition[];
  /** Bound public `jali.docks` API for a store. */
  api(store: JaliStore): JaliDocks;
  /** Initial dock state (hydrated from storage on boot). */
  initialState(storage: StoragePort): DocksState;
  /** Save persisted dock state to storage. */
  persist(storage: StoragePort, docks: DocksState): void;
  /** Synthetic PaneNodes for every declared dock (so pane reports, state, allow, and title work uniformly). */
  panes(): readonly PaneNode[];
  /** Find a declared dock's synthetic PaneNode by id. */
  pane(id: NodeId | undefined): PaneNode | undefined;
  /** Dock panes transitioning from open to closed in `nextDocks` (for `beforeClose` / unsaved-work guard). */
  close(prev: UiState, nextDocks: DocksState | undefined): CloseRequest["panes"];
  /** Whether `id` is a declared dock that is currently open. */
  open(s: UiState, id: NodeId): boolean;
  /** Remaining `{ width, height }` available to the layout tree after edge docks. */
  area(s: UiState, env: Env): { width: number; height: number };
  /** Full resolved dock layout (slots, dividers, floating, sheet, zoomed, middle rect). */
  resolve(s: UiState, env: Env): DocksLayout;
  /** Probe only the content widths needed to solve side docks (with bisection) and side-edge menu checks. */
  probeSideHeights(
    s: UiState,
    env: Env,
    pageArea: { width: number; height: number },
    rail: { left: number; right: number },
    probe: (contentWidth: number) => number,
    cached?: ReadonlyMap<number, number>,
    cap?: Readonly<Partial<Record<DockEdge, number>>>,
  ): Readonly<Record<number, number>> | undefined;
  /** Derive `area` from the raw `.jali-layout` box and current `paneInset` on curated pages (runs in `reduceState`). */
  paneArea(prev: UiState, next: UiState, env: Env): UiState;
  /** Read `{ area, layoutBox }` from `.jali-layout` accounting for `paneInset` and `contentInset`. */
  measured(
    el: HTMLElement,
    docks: DocksLayout | undefined,
    inset: number,
  ): {
    area: { width: number; height: number };
    layoutBox?: { width: number; height: number; spanX: number; spanY: number } | undefined;
  };
  /** Whether `pageArea` and `pageChrome` match what `s` already stores. */
  samePage(
    s: UiState,
    pageArea: { width: number; height: number },
    pageChrome: UiState["pageChrome"],
  ): boolean;
  /** Whether dock `id` has enough room to sit docked along `edge` without forcing layout panes to fold. */
  fits(s: UiState, env: Env, id: NodeId, edge: DockEdge): boolean;
  /** Adapter actions invoked from React dock chrome (splitters, tabs, floating header drag, PiP close). */
  resetSize(store: JaliStore, id: NodeId): ActionResult;
  activate(store: JaliStore, id: NodeId): ActionResult;
  moveFloat(store: JaliStore, id: NodeId, xPos: number, yPos: number): ActionResult;
  returnFromPopOut(store: JaliStore, id: NodeId): ActionResult;
  /** Emit `dock` events on transitions between `prev` and `next`. */
  emit(
    prev: UiState,
    next: UiState,
    input: JaliInput,
    send: (ev: "dock", e: DockEvent & { input: JaliInput }) => void,
  ): void;
  /** Commands for ⌘K (one set per declared dock). */
  commands(env: Env): CommandDef[];
  /** Screen-order focus list combining open docks and layout visible panes (for F6 / Shift+F6). */
  order(s: UiState, env: Env, layoutVisible: readonly NodeId[]): NodeId[];
  /** Cycle focus across layout panes and open docks. */
  cycle(x: Snapshot, delta: 1 | -1): ViewState | null;
  /** Directional focus step across layout panes and open docks. */
  dir(x: Snapshot, dir: Edge): ViewState | null;
  /** Zoom / full-screen check when `id` is a dock (`undefined` means not a dock; `null` means allowed). */
  zoom(x: Snapshot, id: NodeId | undefined): RefusalStep | null | undefined;
  /** Pop-out check when `id` is a dock (`undefined` means allowed; refusal otherwise). */
  canPopOut(s: UiState, id: NodeId): RefusalStep | undefined;
  /** Layout anchor pane when `openBeside` is called from a dock id. */
  anchor(x: Snapshot, source: NodeId): NodeId;
}
