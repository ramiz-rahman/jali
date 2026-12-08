/**
 * What an action is made of, and what it gives back: the outcome a step returns (a change, a refusal, a question's
 * answer, parts), the change's op, and the public result types (`ActionResult`). Types and small constructors only:
 * the commit engine that makes an outcome is state/commit/run.ts.
 */
import type {
  Layout,
  LayoutContext,
  NodeId,
  ObjectRef,
  UndoEntry,
  ViewState,
} from "../../layout/types";
import type { Env } from "../../env";
import type { ActionName } from "../../actions/public";
import type { JaliInput } from "../../dom/input";
import type { Model } from "../model";
import type { UiState } from "../types";

/** The share of a state a link holds, as the budget measures it (`ApplyIO.linkText`). */
export type LinkState = Pick<UiState, "layout" | "view" | "presetId" | "page">;

/** What an action reads: the state, the model derived from it, and the core's context. */
export interface Snapshot {
  s: UiState;
  m: Model;
  ctx: LayoutContext;
  /** The instance's pane kinds and page. */
  env: Env;
}

export type HistoryMode = "push" | "replace" | "debounce" | "none";

export interface Toast {
  title: string;
  description?: string;
  undo?: boolean;
  error?: boolean;
}

/** A step to run later. The latest step for a key wins; without `run` it cancels the pending one. */
export interface Deferred {
  key: string;
  ms: number;
  run?: (x: Snapshot) => Outcome;
}

export type Op =
  | "focus"
  | "zoom"
  | "scroll"
  | "peek"
  | "select"
  | "patch"
  | "open"
  | "split"
  | "openHere"
  | "focusExisting"
  | "dismiss"
  | "newTab"
  | "close"
  | "closeOthers"
  | "undo"
  | "tuck"
  | "putBack"
  | "reveal"
  | "merge"
  | "unmerge"
  | "moveTab"
  | "pinTab"
  | "tab"
  | "move"
  | "drop"
  | "swap"
  | "resize"
  | "resetSizes"
  | "preset"
  | "wide"
  | "arrive"
  | "hide"
  | "activate"
  | "page"
  | "mode"
  | "follow"
  | "keep"
  | "setLayout"
  | "remove"
  | "dock";

export type Geometry = "focus" | "swap" | "reshape" | "direct";

export interface Change {
  op: Op;
  layout?: Layout | undefined;
  view?: ViewState | undefined;
  msg?: string | undefined;
  /** The new undo stack. */
  undo?: UndoEntry[] | undefined;
  patch?: Partial<UiState> | undefined;
  toast?: Toast | undefined;
  /** Move DOM focus into this pane after the next paint. */
  focusDom?: NodeId | undefined;
  /** What the action returns to its caller (the pane it opened, for example). */
  result?: NodeId | undefined;
  /** Overrides the op's geometry class when this instance does more (another item that also closes opened panes). */
  geometry?: Geometry | undefined;
  /** A step to run later (debounced by key): see the header. */
  defer?: Deferred | undefined;
  /** The host's `beforeClose` already allowed this change: it is not asked again. */
  allowed?: true | undefined;
  /** Unsaved work in a pane it would remove or point elsewhere. "ask" (left out): "Discard unsaved changes?". "keep":
   *  the change is refused "unsaved" and the pane keeps its object (a following detail). "ignore": the work goes
   *  unasked, since its object is gone (the host removed it). */
  unsaved?: "ask" | "keep" | "ignore" | undefined;
  /** History this change writes when it commits, in place of its op's, even when nothing changes (a link arrival). */
  history?: HistoryMode | undefined;
}

/**
 * Why an action did not happen. Each public action documents the reasons it can give.
 *  - "not-found": the pane, preset, view or item it names is not there.
 *  - "invalid": what it was given won't do: an argument its type doesn't allow (a mode, an edge, an index), a ref of a
 *    kind this instance doesn't have, or a layout that can't be shown (a malformed tree).
 *  - "unavailable": this instance can't do it: no launcher (split, new tab), no curated page, no free layout.
 *  - "single-view": a curated page in Single view has no layout to change.
 *  - "not-allowed": the app's `allow` turns that control off for the pane (a kind's, the instance's, or its `when`),
 *    or for a pane beside a divider it would move.
 *  - "last-pane": the last pane, or a page's last view on screen, stays.
 *  - "blocked": the pane can't go there (move past the edge, tuck the only pane, tuck a tab), or the result would be
 *    more than a link holds (256 nodes, 128 levels, a curated page's 32 opened panes, or, where the instance writes an
 *    address, more text than a reader reads), so its address could never be reopened.
 *  - "nothing-to-do": nothing to undo, put back, close, resize or unmerge.
 *  - "unsaved": it would lose unsaved work, so Jali asks the person ("Discard unsaved changes?") and holds it;
 *    `settled` says how the question ended. (A following detail with unsaved work doesn't ask: it keeps its object,
 *    and that refusal has no `settled`.)
 *  - "kept": the host's `beforeClose` kept the panes, or the person chose Keep editing, or what a held action was
 *    computed from is gone by the time it is answered.
 *  - "pending": the host's `beforeClose` is still deciding; `settled` says what happened in the end.
 */
export type RefusalReason =
  | "not-found"
  | "invalid"
  | "unavailable"
  | "single-view"
  | "not-allowed"
  | "last-pane"
  | "blocked"
  | "nothing-to-do"
  | "unsaved"
  | "kept"
  | "pending";

/** An action that did not happen, and why (silent without `msg`). */
export interface RefusalStep {
  op: "refused";
  reason: RefusalReason;
  msg?: string | undefined;
}
export const refuse = (reason: RefusalReason, msg?: string): RefusalStep => ({
  op: "refused",
  reason,
  msg,
});
export const isRefusal = (o: Outcome): o is RefusalStep =>
  !!o && typeof o === "object" && "op" in o && o.op === "refused";
/** Whether `o` is one change (not a sequence, a step, a refusal, an answer or `each`). */
export const isChange = (o: Outcome): o is Change =>
  !!o &&
  typeof o === "object" &&
  !Array.isArray(o) &&
  o.op !== "refused" &&
  o.op !== "answer" &&
  o.op !== "each";

/** An action as it was asked for: run again against the state of the moment when a held question is answered. */
export type Intent = (x: Snapshot) => Outcome;

/** What a question about leaving named: each pane and the object it showed when it was asked. */
export type Asked = CloseRequest["panes"];

/** What has been agreed to already: panes the host's `beforeClose` let go, and panes whose unsaved work the person
 *  discarded. Each counts only while the pane still shows the object it showed when asked. */
export interface Agreed {
  host?: Asked | undefined;
  discard?: Asked | undefined;
}

/**
 * The answer to a held question: the intent runs again against the state now, with what was agreed. If it would
 * still remove or replace only what the question named, it is made; if more is at stake now, the question is asked
 * again. `settle` hears how it ended.
 */
export interface AnswerStep {
  op: "answer";
  intent: Intent;
  agreed: Agreed;
  settle?: (r: ActionResult | Promise<ActionResult>) => void | undefined;
  /** The action that was held, which the `layout` event names when the answer makes it. */
  action?: ActionName | undefined;
  /** Whoever asked for it, when not whoever answers: the commit's events carry it. */
  input?: JaliInput | undefined;
  msg?: undefined;
}

/**
 * Parts that each happen or not on their own (`each(...)`): a part that is refused puts back only its own changes,
 * and the parts after it still run. For an action whose parts are separate on purpose: following several details at
 * once, where one with unsaved work keeps its object and the others move on. The result is the first refusal, else
 * the last part's.
 */
export interface EachStep {
  op: "each";
  parts: Outcome[];
  msg?: undefined;
}
/** Parts that happen or not one by one: see `EachStep`. */
export const each = (...parts: Outcome[]): EachStep => ({ op: "each", parts });

/** A change, a refusal, nothing, a step computed from the state the previous step left, the answer to a held
 *  question, several in order (all or nothing), or parts that each happen or not on their own (`each`). */
export type Outcome =
  | Change
  | RefusalStep
  | AnswerStep
  | EachStep
  | null
  | undefined
  | ((x: Snapshot) => Outcome)
  | Outcome[];

/** An action happened (or there was nothing to do: what it asks for is already so). `pane`: the pane it opened or
 *  acted on, when there is one. */
export interface Done {
  ok: true;
  pane?: NodeId;
  /** Always undefined, so `result.reason` reads without checking `ok` first. */
  reason?: undefined;
  message?: undefined;
  settled?: undefined;
}

/** An action did not happen. `message` is what Jali announced to screen readers, if anything. */
export interface Refusal {
  ok: false;
  reason: RefusalReason;
  message?: string | undefined;
  /** Always undefined, so `result.pane` reads without checking `ok` first. */
  pane?: undefined;
  /**
   * On a refusal that asks ("unsaved": Jali asks the person; "pending": the host's `beforeClose` is deciding): how the
   * question ended. It resolves with `{ ok: true, pane }` when the action went ahead, or with a refusal when it didn't
   * (`"kept"` after Keep editing, or when a newer question took its place). It resolves when this question is
   * answered, so a yes that leads to the other question (the host says yes, then a pane still has unsaved work)
   * resolves with that `"unsaved"` refusal, whose own `settled` says how the person answered. It never rejects.
   */
  settled?: Promise<ActionResult> | undefined;
}

/** What every public action returns. */
export type ActionResult = Done | Refusal;

export const DONE: Done = /* @__PURE__ */ Object.freeze({ ok: true }) as Done;
export const refused = (reason: RefusalReason, message?: string): Refusal =>
  message === undefined ? { ok: false, reason } : { ok: false, reason, message };
export const UNAVAILABLE: Refusal = /* @__PURE__ */ Object.freeze({
  ok: false,
  reason: "unavailable",
}) as Refusal;

/** Why the host's `beforeClose` is asked. */
export type CloseReason = "close" | "show" | "layout" | "address";

/** What `beforeClose` is asked about: the panes a change would remove or point at another object. */
export interface CloseRequest {
  panes: { pane: NodeId; ref: ObjectRef }[];
  /** "close": closed (close, close others, Back to the page). "show": the pane would show another object.
   *  "layout": a new layout (a preset, `setLayout`, undo, a page's mode or item). "address": Back, Forward or a link. */
  reason: CloseReason;
}

/** The host's close guard (`createJali({ beforeClose })`): true lets the change happen, false keeps the panes. */
export type BeforeClose = (request: CloseRequest) => boolean | Promise<boolean>;
