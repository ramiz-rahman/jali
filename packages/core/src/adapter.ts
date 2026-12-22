/**
 * @jali/core/adapter: what a framework adapter (@jali/react is one) needs beyond the public API. Apps import
 * "@jali/core". Everything in "@jali/core" is here too; the rest is listed by name, so nothing inside the core
 * becomes part of this entry by accident. Names here that are not in "@jali/core" can change in any minor version.
 *
 * Each name is one something outside the core uses: the React adapter, an entry of the package, the docs site, an
 * example or the tooling (packages/react/tests/public-api.test.ts checks it). Tests reach the core's internals from
 * their own modules.
 */
export * from "./index";

// ---------- the layout tree: its pure operations, and its geometry's types ----------
export * as layout from "./layout";
export type { ScrollerBox, KindRegistry } from "./layout/types";

// ---------- the instance and start-up ----------
export { warnUnknown } from "./dev-options";
export { devMessage } from "./dev-message";
export { storeOf } from "./state/instance";

// ---------- the store, its state and its changes ----------
export { createJaliStore, type JaliStore } from "./state/store";
export { type ChooserState, type DndState, type DockHold, type UiState } from "./state/types";
export { type Model, type ModelGeometry, type TuckedEntry } from "./state/model";
export { PANE_CAP_UI, resolveTheme } from "./state/settings";
export { dropText } from "./state/messages";
export { shelfEn, floatsEn } from "./state/feature-messages";
export { objectKey } from "./state/pane-state";

// ---------- actions: the engine's steps, and what the chrome asks of them ----------
export {
  can,
  mergeReports,
  type PaneReport,
  type PaneReportPatch,
  type StepArgs,
  type StepName,
} from "./actions";
export { allows } from "./actions/allow";
export { openPaneFor } from "./actions/open";
export { mergeTargets, type MergeTarget } from "./actions/merge-targets";
export { tuckHome } from "./actions/tuck";
export {
  besidePreview,
  definePageEngine,
  openedPanes,
  pageEngine,
  pageTabState,
} from "./page/engine";

// ---------- pane kinds, pages and pane chrome ----------
export { createPaneKinds, type PaneKinds } from "./kinds/registry";
export { defineKind, mostPressing, type PaneAttributes } from "./kinds/define";
export { viewOf } from "./page/definition";
export { PHONE_BELOW, titleOf, type Env } from "./env";
export { chromeOf, type Chrome, type Presentation } from "./present/chrome";
export { tabGroups } from "./present/tab-groups";
export { followStatus, type FollowState } from "./present/follow";
export { hostFor, peekHostFor, type PaneHost } from "./actions/host";
export { buttonsOf } from "./present/buttons";

// ---------- commands and keys ----------
export { commandById, commandDefsOf } from "./commands/registry";

// ---------- features: what one can bring, and the framework-free halves of Jali's ----------
export { partsReader, type Feature } from "./features/feature";
export { chooserFeature, paletteFeature, settingsFeature } from "./features/dialogs";
export { renameFeature } from "./features/rename";
export { createPopOutWindow, popOutFeature, type FloatingWindow } from "./features/pop-out";
export { urlSync } from "./url/feature";
export { routerLocation, type RouterHooks } from "./url/router-location";
export { persistLayout, type PersistLayoutOptions } from "./features/persist-layout";
export { DEFAULT_KEYMAP, PALETTE_ID, createKeymap } from "./commands/keymap";
export { formatKeys } from "./commands/format";
export { toLayout } from "./layout/build";
export { GAP } from "./tokens";
export { SERVER_PLATFORM, matchChord, parseKeys } from "./commands/format";
export { topDialog, type DialogName } from "./state/dialogs";
export { appMenuOf, paneMenuOf, chooseMenuItem, type PaneMenuId } from "./commands/tab-menu";

// ---------- the DOM: the adapter's port, focus, ids, input, direction and size ----------
export { type DividerLine, type DomPort } from "./dom/port";
export { flashTab, focusTab, keepPaneFocus } from "./dom/focus";
export { cssString, paneDomId } from "./dom/ids";
export {
  activeElementOf,
  closestAcrossRoots,
  containsNode,
  elementById,
  elementFromPointOf,
  eventTarget,
  fullscreenElementOf,
  portalTargetOf,
} from "./dom/shadow";
export { lastPressedControl } from "./dom/input";
export { inlineStep, scrolledFromStart } from "./dom/direction";
export { observeResize } from "./dom/resize";
export { ownStyles } from "./dom/own-styles";
export { watchKeyboard, watchMeasure } from "./dom/measure";
export { pressedFeature } from "./features/pressed";
export { foldWords, stackWords } from "./state/room-words";

// ---------- drags, dividers and the instance's geometry ----------
export {
  holdHeavyPanes,
  isDividerDragging,
  paintRect,
  startDividerDrag,
} from "./gestures/divider-drag";
export { STEP, STEP_BIG, dividerKey, geometryFor } from "./present/divider-sizes";
export {
  startPaneDrag,
  startTabDrag,
  tabDropAt,
  zoneFor,
  zoneRect,
  type TabDrop,
} from "./gestures/dnd";
export { placement, type Placement } from "./present/placement";
export {
  stackSplit,
  currentPane,
  sameFrame,
  sameNode,
  type Frame,
  type Tab,
} from "./present/frames";
export { type Hinge } from "./present/stack";
export { spacingOf, spacingVars } from "./tokens";

// ---------- the address and what a person keeps ----------
export { buildSearch } from "./url/search";

// ---------- small helpers ----------
export { own } from "./own";

// ---------- docks (tree-shaken unless imported by jali-layout/docks) ----------
export { coreDocks, dock } from "./docks/feature";
export type {
  DockDefinition,
  DockBounds,
  DockDivider,
  DockEdge,
  DockEvent,
  DockOptions,
  DockPlace,
  DockSize,
  DockState,
  DocksLayout,
  JaliDocks,
} from "./docks/types";
