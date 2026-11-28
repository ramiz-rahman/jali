/**
 * Actions are pure: `(x: Snapshot, ...args) => Outcome`. One `apply()` commits an outcome: state, then URL, then
 * announcement, toast and DOM focus, as the POLICY table says for its op (state/commit/policy.ts). Nothing that did not
 * happen is written or announced: an unchanged layout keeps its object, pushes no history and says nothing.
 *
 * An action is a proposal until it commits. However many steps it is made of (a sequence, a step computed from the
 * state the last one left), they are worked out on a private copy of the state, and land together or not at all: a
 * refusal or a question that holds the action discards the proposal, and nothing needs putting back. What others write
 * meanwhile (a pane's reports, the host's own actions inside `beforeClose`) are commits of their own, and stay. An
 * action that may partly happen says so (`each`): each of its parts is then all or nothing on its own.
 *
 * Timing is declared, not hidden: a change may carry a `defer`red step (keyed; a newer step with the same key replaces
 * or cancels it). The store runs it after `ms` against the state at that moment. Linked selection uses it: a list's
 * detail follows the selection once it rests (actions/follow.ts).
 */
import type { Layout } from "../../layout/types";
import type { ActionName } from "../../actions/public";
import { currentInput, withInput } from "../../dom/input";
import {
  DONE,
  UNAVAILABLE,
  each,
  refuse,
  refused,
  type ActionResult,
  type Agreed,
  type AnswerStep,
  type EachStep,
  type Intent,
  type Outcome,
} from "./outcome";
import { change } from "./land";
import { resumed } from "./guard";
import { fx, ok, set, snap, stop, disturbed, type ApplyIO, type Res, type Run } from "./proposal";

/** `o` as an intent to run again: a step, or the answer to a question (its own intent runs again), as it is; a
 *  change computed outside a step is made only on the layout it was computed from. */
function intentOf(o: Outcome, from: Layout): Intent {
  if (typeof o === "function") return o;
  if (o && !Array.isArray(o) && o.op === "answer") return () => o;
  return (x) => (x.s.layout === from ? o : refuse("kept"));
}

/**
 * Commit an outcome: worked out first, then committed in one go. Returns the last step's `result` as `pane`, or the
 * refusal that stopped it, or the question that holds it (`"pending"`, `"unsaved"`, with `settled`). Host code it calls
 * (`beforeClose`, a callback) that writes the state has it worked out again; one that ends the instance makes it
 * `"unavailable"`.
 */
export function apply(io: ApplyIO, o: Outcome, action?: ActionName): ActionResult {
  if (io.signal.aborted) return UNAVAILABLE;
  const intent = intentOf(o, io.get().layout);
  const top: Run["top"] = { host: [], stop: false, make: (answer) => apply(io, answer) };
  for (let tries = 0; ; tries++) {
    const base = io.get();
    const c: Run = { io, p: { state: base, effects: [] }, base, agreed: {}, action, top };
    top.stop = false;
    const res = whole(c, tries ? resumed(io, intent, action, top.host) : intent);
    if (io.signal.aborted) return UNAVAILABLE;
    const written = io.get() === base ? undefined : afterWrite(c, intent, res.r, tries);
    if (written === "again") continue;
    if (written) return written;
    commitRun(c);
    return res.r;
  }
}

/**
 * Host code wrote the state while `c` was worked out. Held by the host: its answer is awaited already, and runs the
 * whole action again against the state then. Stopped, or with a change of its own: worked out again from the state
 * now, eight times at most. `undefined`: nothing of it changed, so it commits what it says.
 */
function afterWrite(
  c: Run,
  intent: Intent,
  r: ActionResult,
  tries: number,
): ActionResult | "again" | undefined {
  if (c.hold?.host) {
    c.hold.intent = intent;
    return r;
  }
  if (!c.top.stop && c.p.state === c.base) return undefined;
  return tries < 8 ? "again" : refused("kept");
}

/** Put the run's proposal in place and run its effects, as one batch. */
function commitRun(c: Run): void {
  const { io } = c;
  const { effects } = c.p;
  const changed = c.p.state !== c.base;
  // Nothing changed but what is said (a refusal's announcement): the state is the one now, which host code may have
  // written meanwhile (a `beforeClose` that acted, then said no), never `base` again over it.
  const state = changed ? c.p.state : io.get();
  // Each effect may run host code (a URL writer, a focus callback) that ends the instance.
  const publish = () => io.publish(state, () => effects.forEach((e) => io.signal.aborted || e()));
  if (changed || effects.length) withInput(c.top.input ?? currentInput(), publish);
}

/**
 * `o`, all or nothing: refused, every change it made is discarded and the refusal is said; held, its changes are
 * discarded too (the question stays) and `o` is what runs again.
 */
function whole(c: Run, o: Outcome): Res {
  const at = { state: c.p.state, effects: c.p.effects.length };
  const res = step(c, o);
  if (res.settled || c.top.stop) return res;
  if (!c.hold && res.r.ok) return res;
  const confirm = c.p.state.confirm;
  c.p.state = at.state;
  c.p.snap = undefined;
  c.p.effects.length = at.effects;
  if (c.hold) {
    // The question is the one thing a held action leaves: it is what the person answers. One it takes the place of
    // ends as kept.
    const was = at.state.confirm;
    if (confirm !== was) {
      set(c, { confirm });
      if (was) fx(c, () => was.settle(refused("kept")));
    }
    c.hold.intent = intentOf(o, at.state.layout);
  } else if (res.r.message) {
    const text = res.r.message;
    fx(c, () => c.io.announce(text));
  }
  return { r: res.r, settled: true };
}

function step(c: Run, o: Outcome): Res {
  if (!o) return ok(DONE);
  if (typeof o === "function") {
    const next = o(snap(c));
    // A step may call host code (a kind's callback, the app's `allow`): it may have ended the instance or written.
    return disturbed(c) ? stop(c) : step(c, next);
  }
  if (Array.isArray(o)) return inOrder(c, o);
  if (o.op === "refused") return ok(refused(o.reason, o.msg));
  if (o.op === "each") return eachPart(c, o);
  if (o.op === "answer") return answered(c, o);
  return change(c, o);
}

/** In order, all or nothing: the first refusal or question stops it, and `whole` discards what came before. */
function inOrder(c: Run, parts: Outcome[]): Res {
  let out: ActionResult = DONE;
  for (const part of parts) {
    const res = step(c, part);
    if (res.settled || c.hold || !res.r.ok) return res;
    out = res.r;
  }
  return ok(out);
}

/** Each part whole, on its own: a refused part leaves the others made. */
function eachPart(c: Run, o: EachStep): Res {
  let out: ActionResult | undefined,
    last: ActionResult = DONE;
  for (let i = 0; i < o.parts.length; i++) {
    const res = whole(c, o.parts[i]);
    if (c.top.stop) return res;
    if (c.hold) {
      // A part held: it and the parts after it wait for the answer; the parts before it stay made.
      const held = c.hold.intent,
        rest = o.parts.slice(i + 1);
      c.hold.intent = rest.length ? () => each(held, ...rest) : held;
      return { r: res.r, settled: true };
    }
    if (!res.r.ok) out ??= res.r;
    else last = res.r;
  }
  return { r: out ?? last, settled: true };
}

/** What an answer agreed to, added to what was agreed around it. */
const agreedWith = (a: Agreed, b: Agreed): Agreed => ({
  host: [...(a.host ?? []), ...(b.host ?? [])],
  discard: [...(a.discard ?? []), ...(b.discard ?? [])],
});

/** A question answered: its intent runs again, with what the answer agreed to. */
function answered(c: Run, o: AnswerStep): Res {
  // What this answer agreed to adds to what was agreed around it: a host's yes to a held Discard runs Discard again,
  // whose own answer must not forget that yes and ask the host once more.
  const agreed = agreedWith(c.agreed, o.agreed);
  const inner: Run = { ...c, agreed, action: o.action, hold: undefined };
  if (o.input) c.top.input = o.input;
  const res = whole(
    inner,
    resumed(c.io, o.intent, o.action, [...agreed.host!, ...agreed.discard!]),
  );
  if (c.top.stop) return res;
  // Asked again: this question ends as that one does. Told once this commit lands.
  const settle = o.settle,
    end = inner.hold?.settled ?? res.r;
  if (settle) fx(c, () => settle(end));
  if (inner.hold) c.hold = inner.hold;
  return res;
}
