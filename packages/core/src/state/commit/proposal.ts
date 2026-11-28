/**
 * One working out of an action (`Run`): its proposal, a private state and the effects that wait for the commit, and
 * the few operations every part of the engine uses on it. Where it reads and writes is `ApplyIO`, the store's.
 */
import type { Layout, NodeId, ViewState } from "../../layout/types";
import type { ActionName } from "../../actions/public";
import { currentInput, type JaliInput } from "../../dom/input";
import type { UiState } from "../store";
import type { Policy } from "./policy";
import {
  UNAVAILABLE,
  refuse,
  type ActionResult,
  type Change,
  type Agreed,
  type AnswerStep,
  type Asked,
  type BeforeClose,
  type Deferred,
  type HistoryMode,
  type Intent,
  type LinkState,
  type Op,
  type Snapshot,
  type Toast,
} from "./outcome";

/** Where apply() reads and writes: the store's state, how a patch lands on it, and its effect sinks. */
export interface ApplyIO {
  get(): UiState;
  snapshotOf(s: UiState): Snapshot;
  /** `s` with `patch` over it, refitted when its room or pane cap changed (`refit`: the address then follows). Pure. */
  reduce(s: UiState, patch: Partial<UiState>): { state: UiState; refit: boolean };
  /** Put `s` in place and run `effects`, as one batch: told once it ends. */
  publish(s: UiState, effects: () => void): void;
  url(mode: HistoryMode): void;
  announce(text: string): void;
  toast(t: Toast): void;
  focus(id: NodeId): void;
  /** The person discarded these panes' drafts: their saved pane state goes from storage too, not only from memory. */
  discarded?(panes: { pane: NodeId; of: string }[]): void;
  /** Schedule (or cancel) a deferred step; without it, deferred steps are dropped. */
  defer?(d: Deferred): void;
  /** A focus or swap op that moved something: development reports it. */
  unstable?: ((op: Op, before: string, after: string) => void) | undefined;
  /** A layout change was committed by `op`, for `action` when one is named. */
  committed?(op: Op, action?: ActionName): void;
  beforeClose?: BeforeClose | undefined;
  /** How long the instance's own params would be in the address it writes, for `s`; absent when it writes none (no URL
   *  sync), so text is then no limit. */
  linkText?: ((s: LinkState) => number) | undefined;
  /** Whether `action` is done once the panes it was about are gone, however they went (its step's `done`). */
  doneWhenGone?(action: ActionName): boolean;
  /** Aborted by `destroy()`: nothing is committed after, and every held answer settles as `"unavailable"`. */
  signal: AbortSignal;
}

/** A run held for a question (the host's `beforeClose`, or "Discard unsaved changes?": state/commit/guard.ts). */
export interface Hold {
  /** What runs again once the question is answered: set where the action (or part) it held is discarded. */
  intent: Intent;
  settled?: Promise<ActionResult> | undefined;
  /** The host holds it (a promise from `beforeClose`): its answer is awaited already. */
  host?: true | undefined;
}

/** One working out of an action. Its proposal, `p`, is a private state and the effects that wait for the commit. */
export interface Run {
  io: ApplyIO;
  p: { state: UiState; effects: (() => void)[]; snap?: Snapshot | undefined };
  /** The store's state the proposal started from: if host code changes it meanwhile, the proposal is stale. */
  base: UiState;
  agreed: Agreed;
  hold?: Hold | undefined;
  /** The public action being made, if one is: the `layout` event names it. */
  action?: ActionName | undefined;
  /** Shared by every part of one `apply`: the panes the host let go, whether to stop (see `stop`), the input of
   *  whoever asked for an action it answers, and how a held answer is made later (`apply`, state/commit/run.ts). */
  top: {
    host: Asked;
    stop: boolean;
    input?: JaliInput | undefined;
    make: (answer: AnswerStep) => ActionResult;
  };
}

/** A step's result, and whether a boundary inside it settled it already (a refusal said, a question held). */
export interface Res {
  r: ActionResult;
  settled: boolean;
}
export const ok = (r: ActionResult): Res => ({ r, settled: false });

export const snap = (c: Run) => (c.p.snap ??= c.io.snapshotOf(c.p.state));
export const set = (c: Run, patch: Partial<UiState>) => {
  const r = c.io.reduce(c.p.state, patch);
  c.p.state = r.state;
  c.p.snap = undefined;
  // A refit's folds are part of what is on screen, so the address follows, once the size rests.
  if (r.refit) fx(c, () => c.io.url("debounce"));
};
export const fx = (c: Run, effect: () => void) => void c.p.effects.push(effect);
/** Stop working the action out: host code ended the instance, or wrote the state it is worked out from. */
export const stop = (c: Run): Res => ((c.top.stop = true), { r: UNAVAILABLE, settled: true });
export const disturbed = (c: Run) => c.io.signal.aborted || c.io.get() !== c.base;

/** Hold the run for a question. Its intent is set where the action (or the part of an `each`) is discarded. */
export function holdFor(c: Run): Hold {
  c.hold = { intent: () => refuse("kept") };
  return c.hold;
}

/** Whoever asked for the action `c` works out: when it answers a question, whoever asked that, through every question
 *  it asks again; otherwise the input behind it now. */
export const askedBy = (c: Run): JaliInput => c.top.input ?? currentInput();

/** What the host has let go: in what was agreed around this run, and in this `apply`. */
export const hostAgreed = (c: Run): Asked => [...(c.agreed.host ?? []), ...c.top.host];

/** A change being made: the state it starts from, its op's policy, and what it proposes. */
export interface Making {
  o: Change;
  s: UiState;
  p: Policy;
  next: { layout: Layout; view: ViewState };
  /** The state the change proposes, as far as a link holds it: its page and preset may come with it. */
  proposed: LinkState;
}
