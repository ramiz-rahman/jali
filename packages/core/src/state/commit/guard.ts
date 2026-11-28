/**
 * What a change asks before it removes anything: the host's `beforeClose`, then the person, when work would be lost
 * ("Discard unsaved changes?"). Held questions (C8–C10 in docs/reviews/QUALITY-REVIEW.md): what waits for an answer is
 * the intent, not the change it computed. The answer runs it again against the state then (an `AnswerStep`), and asks
 * again if it would now remove or replace more than was asked about.
 */
import * as core from "../../layout/engine";
import type { Layout, NodeId } from "../../layout/types";
import { sameRef } from "../../layout/ops/ref";
import type { ActionName } from "../../actions/public";
import type { JaliInput } from "../../dom/input";
import { say } from "../messages";
import type { UiState } from "../store";
import {
  UNAVAILABLE,
  isRefusal,
  refused,
  type ActionResult,
  type Agreed,
  type AnswerStep,
  type Asked,
  type BeforeClose,
  type CloseRequest,
  type Intent,
} from "./outcome";
import { CLOSE_REASON } from "./policy";
import {
  askedBy,
  holdFor,
  hostAgreed,
  ok,
  set,
  snap,
  stop,
  type ApplyIO,
  type Making,
  type Res,
  type Run,
} from "./proposal";

/** "Discard unsaved changes?": the panes that would lose work, and the action held (held questions, above).
 *  Discard runs the action again: made if it still loses only the work asked about, else asked again. */
export interface ConfirmState {
  panes: NodeId[];
  /** The panes asked about, with the objects they showed. */
  asked: Asked;
  /** What was agreed before the question (the host's `beforeClose` yes). */
  agreed: Agreed;
  /** The public action held, which the `layout` event names when Discard makes it. */
  action?: ActionName | undefined;
  intent: Intent;
  /** How the question ended: what the answer did, or `"kept"` (Keep editing, or a newer question took its place). */
  settled: Promise<ActionResult>;
  settle(r: ActionResult | Promise<ActionResult>): void;
  /** Whoever asked for the held action: Discard makes it as theirs, as a host's held yes does. */
  input: JaliInput;
}

/**
 * Panes with unsaved work that `next` would remove or point at another object: their content would unmount and the
 * work would be lost. A pane moved, tabbed, folded, tucked or hidden stays mounted, so it keeps its work.
 */
export function wouldLoseWork(s: UiState, next: Layout): NodeId[] {
  const dirty = Object.keys(s.unsaved);
  if (!dirty.length || next === s.layout) return [];
  const before = new Map(core.tree.panes(s.layout.root).map((p) => [p.id, p]));
  const after = new Map(core.tree.panes(next.root).map((p) => [p.id, p]));
  return dirty.filter((id) => {
    const a = before.get(id),
      b = after.get(id);
    return !!a && (!b || !sameRef(a.ref, b.ref));
  });
}

/** Every pane `next` would remove or point at another object, with what it shows now (`beforeClose` is asked). */
export function leavingPanes(s: UiState, next: Layout): CloseRequest["panes"] {
  if (next === s.layout) return [];
  const after = new Map(core.tree.panes(next.root).map((p) => [p.id, p]));
  return core.tree
    .panes(s.layout.root)
    .filter((a) => {
      const b = after.get(a.id);
      return !b || !sameRef(a.ref, b.ref);
    })
    .map((p) => ({ pane: p.id, ref: p.ref }));
}

/** Ask the host. An answer that throws or rejects keeps the panes. */
function ask(guard: BeforeClose, request: CloseRequest): boolean | Promise<boolean> {
  try {
    const answer = guard(request);
    return typeof answer === "boolean"
      ? answer
      : Promise.resolve(answer).then(Boolean, () => false);
  } catch {
    return false;
  }
}

/** Every pane is one that was agreed to, still showing the object it showed then. */
const covered = (panes: Asked, agreed?: Asked) =>
  !!agreed && panes.every((p) => agreed.some((a) => a.pane === p.pane && sameRef(a.ref, p.ref)));

/** How a host's held answer ends: a yes makes `again` (`make`: the engine's `apply`) against the state then; a no is `"kept"`. The instance ending
 *  settles it as `"unavailable"` at once, and a later answer changes nothing. It settles once, and never rejects. */
function heldAnswer(
  io: ApplyIO,
  answer: Promise<boolean>,
  make: Run["top"]["make"],
  again: AnswerStep,
): Promise<ActionResult> {
  return new Promise<ActionResult>((resolve) => {
    const ended = () => resolve(UNAVAILABLE);
    if (io.signal.aborted) return ended();
    io.signal.addEventListener("abort", ended, { once: true });
    void answer.then((yes) => {
      io.signal.removeEventListener("abort", ended);
      if (io.signal.aborted) return ended();
      if (!yes) return resolve(refused("kept"));
      try {
        // The change made on a yes is still the one asked for, by whoever asked: `again` carries their input.
        const r = make(again);
        resolve(r.reason === "pending" && r.settled ? r.settled : r);
      } catch (err) {
        console.error(err);
        resolve(refused("kept"));
      }
    });
  });
}

/** The closes: what a host's `beforeClose` can do for them, by closing their panes itself. */
const CLOSES: ReadonlySet<ActionName | undefined> = /* @__PURE__ */ new Set<ActionName>([
  "close",
  "closeOthers",
  "closeTabs",
  "page.back",
]);

/**
 * `intent` resuming: worked out again after a `beforeClose` that wrote, or as the answer to a question. A close among
 * them that finds nothing left to do, with every pane it was about (`named`: what the host let go, what the person
 * agreed to discard) gone already, however they went (most often the host's own close), has reached its goal: it is
 * done, not refused. Only a close, and only resuming: a first run on a pane that isn't there is still not-found.
 */
export const resumed = (intent: Intent, action: ActionName | undefined, named: Asked): Intent =>
  CLOSES.has(action) && named.length
    ? (x) => {
        const out = intent(x);
        return isRefusal(out) &&
          (out.reason === "not-found" || out.reason === "nothing-to-do") &&
          named.every((p) => !core.tree.find(x.s.layout.root, p.pane))
          ? null
          : out;
      }
    : intent;

/** The panes the change would remove or point elsewhere that the host hasn't let go yet; none when it isn't asked. */
function toAskHost(c: Run, { o, s, next }: Making): Asked {
  if (!c.io.beforeClose || o.allowed) return [];
  const leaving = leavingPanes(s, next.layout);
  return covered(leaving, hostAgreed(c)) ? [] : leaving;
}

/** The host's `beforeClose`, for the panes the change would remove or point elsewhere. */
export function askHost(c: Run, m: Making): Res | undefined {
  const io = c.io;
  const leaving = toAskHost(c, m);
  if (!leaving.length) return undefined;
  const request: CloseRequest = { panes: leaving, reason: CLOSE_REASON[m.o.op] ?? "layout" };
  // Nothing of this action is written yet, so whatever the host does meanwhile is its own commit, and stays.
  const reply = ask(io.beforeClose!, request);
  if (io.signal.aborted) return stop(c);
  if (reply === false) return ok(refused("kept"));
  if (reply !== true) return hostHolds(c, reply, leaving);
  c.top.host.push(...leaving);
  // The host wrote while it decided (unsaved work it reported, an action of its own): the action is worked out
  // again from the state now, and what the host allowed is not asked again.
  if (io.get() !== c.base) return stop(c);
  return undefined;
}

/** Allowed later: the intent runs again then, and asks again if it would now remove something else. */
function hostHolds(c: Run, reply: Promise<boolean>, leaving: Asked): Res {
  const hold = holdFor(c);
  hold.host = true;
  hold.settled = heldAnswer(c.io, reply, c.top.make, {
    op: "answer",
    intent: (x) => hold.intent(x),
    agreed: { ...c.agreed, host: [...hostAgreed(c), ...leaving] },
    action: c.action,
    input: askedBy(c),
  });
  return ok({ ok: false, reason: "pending", settled: hold.settled });
}

/**
 * Panes with unsaved work the change would lose: the ones the person agreed to discard, or the refusal or question
 * that stops it. A pane the host removed has no work left to keep: its object is gone. `confirmDiscard: false`: the
 * app asked already (beforeClose), so its yes stands.
 */
export function unsavedWork(
  c: Run,
  { o, s, next }: Making,
  layoutChanged: boolean,
): NodeId[] | Res {
  const losing = layoutChanged && o.op !== "remove" ? wouldLoseWork(s, next.layout) : [];
  if (!losing.length) return [];
  if (o.op === "follow")
    return ok(refused("unsaved", say(snap(c)).keptUnsaved(s.unsaved[losing[0]!]!)));
  if (snap(c).env.confirmDiscard === false) return [];
  const refs = new Map(core.tree.panes(s.layout.root).map((n) => [n.id, n.ref]));
  const asked = losing.map((pane) => ({ pane, ref: refs.get(pane)! }));
  return covered(asked, c.agreed.discard) ? losing : askDiscard(c, losing, asked);
}

/** "Discard unsaved changes?": the run holds for the person's answer. */
function askDiscard(c: Run, losing: NodeId[], asked: Asked): Res {
  const hold = holdFor(c);
  let settle!: (r: ActionResult | Promise<ActionResult>) => void;
  const settled = new Promise<ActionResult>((r) => (settle = r));
  hold.settled = settled;
  set(c, {
    confirm: {
      panes: losing,
      asked,
      agreed: { ...c.agreed, host: hostAgreed(c) },
      action: c.action,
      intent: (x) => hold.intent(x),
      settled,
      settle,
      input: askedBy(c),
    },
  });
  return ok({ ok: false, reason: "unsaved", settled });
}
