/**
 * @jali/core/adapter: what a framework adapter (@jali/react is one) needs beyond the public API. Apps import
 * "@jali/core". Everything in "@jali/core" is here too; the rest is listed by name, so nothing inside the core
 * becomes part of this entry by accident. Names here that are not in "@jali/core" can change in any minor version.
 */
export * from "./index";

// ---------- the layout tree: its pure operations, and its geometry's types ----------
export * as layout from "./layout";
export type {
  ResolvedLayout,
  ResolvedStack,
  PaneBox,
  DividerBox,
  ScrollerBox,
  PaneKind,
  KindRegistry,
  LayoutContext,
  FitOptions,
  ShelfEntry,
  HideRefusal,
  HideResult,
  OpenResult,
  PutBackResult,
  TuckCheck,
  TuckRefusal,
  TuckResult,
  UndoEntry,
  ClosedPane,
  SlotLevel,
  SizeChange,
} from "./layout/types";

// ---------- the instance and start-up ----------
export { isDev } from "./dev";
export { warnUnknown } from "./dev-options";
export { createInstance, storeOf } from "./state/instance";
export { boot, flushPaneState, startUi, type StartOptions } from "./boot";

// ---------- the store, its state and its changes ----------
export {
  createJaliStore,
  type EnvOptions,
  type JaliDom,
  type JaliStore,
  type StoreOptions,
} from "./state/store";
export { type ChooserState, type DndState, type UiState } from "./state/types";
export {
  DONE,
  each,
  isChange,
  isRefusal,
  refuse,
  type Agreed,
  type AnswerStep,
  type Asked,
  type Change,
  type CloseReason,
  type Deferred,
  type Done,
  type EachStep,
  type Geometry,
  type Intent,
  type Op,
  type Outcome,
  type RefusalStep,
  type Snapshot,
} from "./state/commit/outcome";
export { POLICY, geometryOf } from "./state/commit/policy";
export { apply } from "./state/commit/run";
export type { ApplyIO } from "./state/commit/proposal";
export { leavingPanes, wouldLoseWork, type ConfirmState } from "./state/commit/guard";
export {
  buildModel,
  modelCache,
  publicModel,
  type Group,
  type Model,
  type ModelGeometry,
  type TuckedEntry,
  type ModelInput,
} from "./state/model";
export { UNDO_MAX, forgetTuck, pruneUndo, pushUndo, tuckOrder } from "./state/undo";
export {
  DEFAULT_SETTINGS,
  PANE_CAP_MAX,
  PANE_CAP_UI,
  applyTheme,
  loadSettings,
  resolveTheme,
  saveSettings,
  settingsWith,
  systemPrefersDark,
  watchSystemTheme,
} from "./state/settings";
export { baseEn, dirWord, dropText, messagesOf, resolveMessages, say } from "./state/messages";
export {
  loadPaneState,
  loadPaneStateOwners,
  objectKey,
  ownedPaneState,
  ownedSelection,
  paneStateFor,
  paneStateSync,
  savePaneState,
  selectionFor,
  PANE_STATE_KEY,
  PANE_STATE_MAX,
  type HeldPaneState,
  type PaneOwners,
  type PaneStates,
  type PaneStateSync,
} from "./state/pane-state";
export { loadPrefs, savePrefs, type PagePrefs } from "./page/prefs";

// ---------- actions: the engine's steps, and what the chrome asks of them ----------
export {
  STEPS,
  can,
  stepOf,
  mergeReports,
  type Actions,
  type PageSteps,
  type PaneReport,
  type PaneReportPatch,
  type StepArgs,
  type StepName,
  type Steps,
} from "./actions";
export { PANE_CONTROLS } from "./actions/allow";
export type { ControlUse, Step } from "./actions/step";
export { openPaneFor } from "./actions/open";
export { paneFor } from "./actions/public";
export { restoreLayout, arrive } from "./actions/layout";
export { mergeTargets, type MergeTarget } from "./actions/tabs";
export { tuckHome } from "./actions/tuck";
export {
  besidePreview,
  definePageEngine,
  openedPanes,
  pageEngine,
  pageTabState,
} from "./page/engine";

// ---------- pane kinds, pages and pane chrome ----------
export { linkLayout, linkRef, readLayout, readRef, keepOwnParams } from "./url/link-params";
export { checkRef } from "./kinds/check-ref";
export { createPaneKinds, type PaneKinds } from "./kinds/registry";
export {
  ACTIVITY_URGENCY,
  DEFAULT_MIN_HEIGHT,
  DEFAULT_MIN_WIDTH,
  defineKind,
  mostPressing,
  type PaneAttributes,
} from "./kinds/define";
export {
  appOnlyParams,
  describeProblems,
  unlinkedParams,
  parseParams,
  readParams,
} from "./kinds/params";
export {
  PAGE,
  asItem,
  pageEngineOf,
  viewOf,
  type BesidePreview,
  type OpenPage,
  type PageEngine,
  type PageOpening,
} from "./page/definition";
export { PHONE_BELOW, presetById, shownTitle, titleOf, type Env, type Preset } from "./env";
export { CHROME, chromeOf, type Chrome, type Presentation } from "./present/chrome";
export { tabGroups, type TabGroups } from "./present/tab-groups";
export { followStatus, type FollowState, type FollowStatus } from "./present/follow";
export { hostFor, peekHostFor, type PaneHost } from "./actions/host";
export { DEFAULT_BUTTONS, buttonsOf, type ButtonsState } from "./present/buttons";

// ---------- layouts as data ----------
export type { Draft, PaneDraft, SplitDraft, TabsDraft } from "./layout/build";

// ---------- commands and keys ----------
export { commandById, commandDefsOf, revealFromShelf, type CommandDef } from "./commands/registry";

// ---------- features: what one can bring, and the framework-free halves of Jali's ----------
export {
  featureOf,
  partsReader,
  serviceOf,
  type AdapterParts,
  type Feature,
  type FeatureId,
  type FeatureServices,
} from "./features/feature";
export { chooserFeature, paletteFeature, settingsFeature } from "./features/dialogs";
export { renameFeature } from "./features/rename";
export {
  createPopOutWindow,
  popOutFeature,
  type FloatingWindow,
  type PopOutMarkup,
  type PopOutWindow,
} from "./features/pop-out";
export { urlSync } from "./url/feature";
export { routerLocation, type RouterHooks } from "./url/router-location";
export { persistLayout, type PersistLayoutOptions } from "./features/persist-layout";
export {
  chooserEn,
  paletteEn,
  popOutEn,
  renameEn,
  settingsEn,
  urlSyncEn,
} from "./state/feature-messages";
export { DEFAULT_KEYMAP, DEFAULT_PREFIX, PALETTE_ID, createKeymap } from "./commands/keymap";
export { formatKeys } from "./commands/format";
export { toLayout } from "./layout/build";
export { browserLocation, browserStorage } from "./ports";
export { GAP } from "./tokens";
export {
  createKeyHandler,
  installKeyboard,
  type KeyHandler,
  type KeyboardScope,
} from "./commands/keyboard";
export {
  SERVER_PLATFORM,
  detectPlatform,
  formatChord,
  isCharacterKey,
  isEditable,
  isModifierKey,
  matchChord,
  parseChord,
  parseKeys,
} from "./commands/format";
export { cycleRegions } from "./commands/regions";
export { topDialog, type DialogName } from "./state/dialogs";
export {
  appMenuOf,
  paneMenuOf,
  tabMenuOf,
  chooseMenuItem,
  type PaneMenuId,
  type PaneMenuItem,
} from "./commands/tab-menu";

// ---------- the DOM: the adapter's port, focus, ids, input, direction and size ----------
export { noDom, type DividerLine, type DomPort, type DragKind } from "./dom/port";
export {
  activeTabId,
  flashPane,
  flashTab,
  focusInShelf,
  focusPane,
  focusShelf,
  focusShelfChip,
  focusTab,
  keepPaneFocus,
  shownShelf,
} from "./dom/focus";
export { cssString, paneDomId, paneTitleId } from "./dom/ids";
export { currentInput, lastPressedControl, trackInput } from "./dom/input";
export {
  directionOf,
  forwardArrow,
  inlineStep,
  pageDirection,
  readDirection,
  scrolledFromStart,
  watchDirection,
} from "./dom/direction";
export { observeResize } from "./dom/resize";
export { watchKeyboard, watchMeasure, type MeasureOptions } from "./dom/measure";
export { pressedFeature, type PressedMarkup } from "./features/pressed";
export { foldWords, stackWords } from "./state/room-words";

// ---------- drags, dividers and the instance's geometry ----------
export { isDividerDragging, startDividerDrag } from "./gestures/divider-drag";
export {
  SNAP_IN,
  SNAP_OUT,
  STEP,
  STEP_BIG,
  clampSize,
  dividerKey,
  geometryFor,
  nearestDivider,
  snap,
  type PairGeometry,
} from "./present/divider-sizes";
export {
  DRAG_THRESHOLD,
  EDGE_ZONE,
  startPaneDrag,
  startTabDrag,
  tabDropAt,
  zoneFor,
  zoneRect,
  type PointerStart,
  type TabDrop,
} from "./gestures/dnd";
export {
  placement,
  type LayoutBox,
  type Placement,
  type PlacementInput,
} from "./present/placement";
export {
  STACK_GAP,
  stackGap,
  stackSplit,
  defaultStackShare,
  currentPane,
  frames,
  sameFrame,
  sameNode,
  type Frame,
  type Tab,
} from "./present/frames";
export {
  STACK_FLOOR,
  STACK_MIN_HEIGHT,
  foldPair,
  hingeOf,
  sameHinge,
  stackPair,
  stackShare,
  type Hinge,
  type StackPair,
} from "./present/stack";
export {
  SWITCHER_H,
  applyTokens,
  initialArea,
  spacingOf,
  spacingVars,
  type Spacing,
} from "./tokens";

// ---------- the address and what a person keeps ----------
export { OPEN_MAX } from "./url/search";
export { createUrlSync, type UrlSync } from "./url/sync";
export {
  joinPersonalSizes,
  splitPersonalSizes,
  structureKey,
  type PersonalSizes,
} from "./url/sizes";
export {
  PERSIST_MS,
  buildSearch,
  decodeRef,
  encodeRef,
  readSearch,
  urlKeys,
  type PageRead,
  type UrlKeys,
  type UrlRead,
} from "./url/search";

// ---------- small helpers ----------
export { own } from "./own";
