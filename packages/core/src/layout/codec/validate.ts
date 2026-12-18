import type { KindRegistry, Layout, ObjectRef } from "../types";
import { AUTO_PREFIX } from "../fit/overlay";
import { MAX_DEPTH, MAX_NODES } from "./limits";

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
type Rec = Record<string, unknown>;
/**
 * A node id: letters, digits, `_`, `.`, `:` and `-`, 1 to 128 of them. Every id Jali makes (`pane-3`, `split-1`, a
 * builder's `orders-2`) fits, and so does any id written into a DOM attribute or a CSS selector without escaping.
 */
const NODE_ID = /^[\w.:-]{1,128}$/;
/** Ids that name something on `Object.prototype`: never an id, wherever one enters (code, a preset, storage, a link). */
export const UNSAFE_IDS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);
const nodeId = (value: unknown): value is string =>
  typeof value === "string" && NODE_ID.test(value) && !UNSAFE_IDS.has(value);
const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;
/** A size: exactly one finite positive px or weight. */
const oneSize = (value: unknown) =>
  record(value) &&
  Object.keys(value).length === 1 &&
  (positive(value.px) || positive(value.weight));
/** A field that is either absent or a boolean. */
const notFlag = (v: Rec, key: string) => v[key] !== undefined && typeof v[key] !== "boolean";
/** A param a link can carry: a string, a boolean or a finite number. */
const plain = (p: unknown) =>
  typeof p === "string" || typeof p === "boolean" || (typeof p === "number" && Number.isFinite(p));
const knownKind = (ref: unknown, kinds: KindRegistry): ref is Rec & { kind: string } =>
  record(ref) && typeof ref.kind === "string" && Object.hasOwn(kinds, ref.kind);

/** What is wrong with a node, as a test and its message, in the order they are said. */
type Check = readonly [wrong: (v: Rec) => boolean, message: string];

/** Every node's checks, after its id. */
const NODE_CHECKS: readonly Check[] = [
  [
    (v) => v.legacy !== undefined || v.collapsed !== undefined || v.tuckedFrom !== undefined,
    "unsupported legacy node",
  ],
  [(v) => v.base !== undefined && !oneSize(v.base), "invalid reset size"],
  [(v) => !oneSize(v.size), "size must have exactly one finite positive px or weight"],
  [(v) => notFlag(v, "userSized"), "userSized must be boolean"],
];

/** A pane's checks, after its ref. */
const PANE_CHECKS: readonly Check[] = [
  [(v) => v.linkedTo !== undefined && !nodeId(v.linkedTo), "invalid linkedTo"],
  [(v) => notFlag(v, "kept"), "kept must be boolean"],
  [(v) => notFlag(v, "pinned"), "pinned must be boolean"],
  [(v) => notFlag(v, "follows"), "follows must be boolean"],
  [
    (v) => v.born !== undefined && !(Number.isInteger(v.born) && (v.born as number) >= 0),
    "born must be a nonnegative integer",
  ],
  [
    (v) =>
      v.role !== undefined &&
      !(typeof v.role === "string" && v.role.length > 0 && v.role.length <= 64),
    "role must be a short id",
  ],
  [
    (v) => v.priority !== undefined && v.priority !== "primary" && v.priority !== "supporting",
    "unknown priority",
  ],
];

/** A tab group's checks, after the ones every group has. */
const STACK_CHECKS: readonly Check[] = [
  [(v) => v.origin !== undefined && v.origin !== "user", "invalid stack origin"],
  [
    (v) =>
      typeof v.active !== "string" ||
      !(v.children as unknown[]).some((c) => record(c) && c.id === v.active),
    "active tab is not a child",
  ],
  [(v) => v.axis !== undefined, "unsupported restore axis"],
];

/** One walk of a layout's tree: what it has seen so far, and where it says what is wrong. */
interface Walk {
  kinds: KindRegistry;
  params: boolean;
  limits: boolean;
  ids: Set<string>;
  seen: Set<object>;
  count: number;
  error(path: string, message: string): void;
}

const checkAll = (w: Walk, path: string, v: Rec, checks: readonly Check[]) => {
  for (const [wrong, message] of checks) if (wrong(v)) w.error(path, message);
};

/** The node itself, before what it holds: `undefined` when the walk goes no further into it. */
function nodeAt(w: Walk, value: unknown, path: string, depth: number): Rec | undefined {
  if (w.limits && (++w.count > MAX_NODES || depth > MAX_DEPTH)) {
    w.error(path, "tree is too large or deep");
    return undefined;
  }
  if (!record(value)) {
    w.error(path, "expected a node");
    return undefined;
  }
  if (w.seen.has(value)) {
    w.error(path, "cyclic or shared node");
    return undefined;
  }
  w.seen.add(value);
  return value;
}

function checkId(w: Walk, path: string, id: unknown): void {
  if (!nodeId(id))
    w.error(
      path,
      "id must be 1 to 128 letters, digits, _ . : or -, and not __proto__, constructor or prototype",
    );
  else if (w.ids.has(id)) w.error(path, `duplicate id ${id}`);
  else w.ids.add(id);
}

function checkRef(w: Walk, path: string, ref: unknown): void {
  const known = knownKind(ref, w.kinds);
  if (!known) w.error(path, "unknown pane kind");
  if (!record(ref) || !record(ref.params) || !Object.values(ref.params).every(plain))
    w.error(path, "invalid object params");
  else if (w.params && known) {
    const problem = w.kinds[ref.kind]!.checkParams?.(ref.params as ObjectRef["params"]);
    if (problem) w.error(path, `invalid params for ${ref.kind}: ${problem}`);
  }
}

/** Why a group can't be walked into: a group in a tab group, an unknown type, no children. */
function groupProblem(v: Rec, inStack: boolean): string | undefined {
  if (inStack) return "stacks may contain only panes";
  if (!["row", "column", "stack"].includes(v.type as string)) return "unknown node type";
  if (!Array.isArray(v.children) || !v.children.length) return "children must be non-empty";
  return undefined;
}

function visit(w: Walk, value: unknown, path: string, depth: number, inStack = false): void {
  const v = nodeAt(w, value, path, depth);
  if (!v) return;
  checkId(w, path, v.id);
  checkAll(w, path, v, NODE_CHECKS);
  if (v.type === "pane") {
    checkRef(w, path, v.ref);
    checkAll(w, path, v, PANE_CHECKS);
    return;
  }
  const problem = groupProblem(v, inStack);
  if (problem) return w.error(path, problem);
  if (v.scroll !== undefined && (v.type !== "row" || v.scroll !== "x"))
    w.error(path, "only a row scrolls, and only sideways");
  if (v.type === "stack") checkAll(w, path, v, STACK_CHECKS);
  for (const [i, child] of (v.children as unknown[]).entries())
    visit(w, child, `${path}.children[${i}]`, depth + 1, v.type === "stack");
}

/** A fold may name the automatic group it made (`@auto:<home>`). */
const overlayId = (v: unknown) =>
  nodeId(v) ||
  (typeof v === "string" && v.startsWith(AUTO_PREFIX) && nodeId(v.slice(AUTO_PREFIX.length)));

/** An overlay's lists, with no more entries than the tree may hold (`cap`). */
function floatRecord(v: unknown) {
  return (
    record(v) &&
    overlayId(v.pane) &&
    [v.x, v.y, v.width, v.height].every(Number.isFinite) &&
    Number(v.width) > 0 &&
    Number(v.height) > 0
  );
}
const overlayChecks = (cap: number): readonly Check[] => [
  [
    (o) => !Array.isArray(o.folds) || o.folds.length > cap || !o.folds.every(overlayId),
    "folds must be ids",
  ],
  [
    (o) =>
      !record(o.shown) ||
      Object.keys(o.shown).length > cap ||
      !Object.entries(o.shown).every(([k, v]) => overlayId(k) && overlayId(v)),
    "shown must map ids to ids",
  ],
  [
    (o) =>
      o.floats !== undefined &&
      (!Array.isArray(o.floats) || o.floats.length > cap || !o.floats.every(floatRecord)),
    "invalid floats",
  ],
  [(o) => o.hidden !== undefined && !distinctIds(o.hidden, cap), "hidden must be distinct ids"],
];

const distinctIds = (list: unknown, cap: number) =>
  Array.isArray(list) &&
  list.length <= cap &&
  list.every(overlayId) &&
  new Set(list).size === list.length;

/** A tuck: a pane and its home, apart, in order, each pane tucked once. */
const badTuck = (t: unknown, tucked: Set<string>) =>
  !record(t) ||
  !overlayId(t.pane) ||
  !overlayId(t.home) ||
  t.pane === t.home ||
  !Number.isInteger(t.seq) ||
  (t.seq as number) < 0 ||
  tucked.has(t.pane);

function checkTucks(error: Walk["error"], tucks: unknown, cap: number): void {
  if (!Array.isArray(tucks) || tucks.length > cap) return error("overlay", "tucks must be records");
  const tucked = new Set<string>();
  for (const t of tucks) {
    if (badTuck(t, tucked)) error("overlay", "invalid tuck");
    if (record(t) && typeof t.pane === "string") tucked.add(t.pane);
  }
}

function checkOverlay(error: Walk["error"], o: unknown, cap: number): void {
  if (!record(o)) return error("overlay", "expected overlay");
  for (const [wrong, message] of overlayChecks(cap)) if (wrong(o)) error("overlay", message);
  checkTucks(error, o.tucks, cap);
}

/**
 * What is wrong with `layout` for an instance of `kinds`, or `{ ok: true }`. `params: false` leaves a kind's own param
 * types unchecked: a ref they can't read still opens, in the kind's `Missing` (an app's own layout; a link is read
 * with them). `limits: false` leaves out what a link holds (layout/codec/limits.ts): a layout of the app's own may be
 * larger than a link, and is then refused by size where it would grow (`"blocked"`), never as malformed.
 */
export function validate(
  layout: Layout,
  kinds: KindRegistry,
  {
    params = true,
    limits = true,
  }: { params?: boolean | undefined; limits?: boolean | undefined } = {},
): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const error = (path: string, message: string) => void errors.push(`${path}: ${message}`);
  if (!record(layout) || layout.version !== 1) error("layout", "unsupported version");
  if (record(layout)) {
    visit(
      { kinds, params, limits, ids: new Set(), seen: new Set(), count: 0, error },
      layout.root,
      "root",
      0,
    );
    // An overlay lists nodes of the tree: no more of them than the tree may hold.
    if (layout.overlay !== undefined)
      checkOverlay(error, layout.overlay, limits ? MAX_NODES : Infinity);
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}
