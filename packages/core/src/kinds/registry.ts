/**
 * An instance's pane kinds (`createPaneKinds`): the registry a store keeps of them, and the framework-free view the
 * layout reads (sizes, app-only params).
 */
import type { KindRegistry, ObjectRef, PaneKind } from "../layout/types";

import {
  appOnlyParams,
  asText,
  describeProblems,
  isValue,
  parseParams,
  unlinkedParams,
  without,
  type ParamProblem,
  type Params,
  type ParamValue,
} from "./params";
import { DEFAULT_MIN_HEIGHT, DEFAULT_MIN_WIDTH, type PaneKindBase, type PaneWidth } from "./define";
import { devMessage } from "../dev-message";

declare const process: { env: { NODE_ENV?: string } };

// ---------- the registry ----------

/**
 * An instance's pane kinds. Each instance has its own, so two instances on one page, an instance in a dialog and
 * every test are independent. `register` after creation is for late imports and HMR; caches key on `version()`.
 */
export interface PaneKinds<D extends PaneKindBase = PaneKindBase> {
  register(def: D): void;
  get(kind: string): D | undefined;
  /** Bumped by every registration. */
  version(): number;
  onChange(l: () => void): () => void;
  /** The framework-free view, for the layout (resolve, validate, decode). Same object per version. */
  registry(): KindRegistry;
  /** `ref`'s params, read with its kind's param types. */
  params(ref: ObjectRef): Params;
  /** What is wrong with `ref`'s params for its kind: required params it is missing, values its types can't read. */
  problems(ref: ObjectRef): ParamProblem[];
  /** Title for a ref, falling back to the kind name when the kind is unknown. */
  title(ref: ObjectRef): string;
  /** The ref's identity as text, or undefined for scratch kinds. */
  identityOf(ref: ObjectRef): string | undefined;
  /** Same object: the same object type (`shows`, else the kind) and identity. Scratch refs match nothing. */
  sameObject(a: ObjectRef, b: ObjectRef): boolean;
  /** What a following pane of `kind` shows when its list selects `selected`: `selected` itself for its own kind,
   *  else what the kind's `follow` gives, when the kind can read it. Undefined: the pane keeps what it shows. */
  follow(kind: string, selected: ObjectRef): ObjectRef | undefined;
  /** Same entry in Recent: the same object, or (scratch kinds) the same params. */
  sameRecent(a: ObjectRef, b: ObjectRef): boolean;
  isRecordable(ref: ObjectRef): boolean;
  isTransient(ref: ObjectRef): boolean;
}

/** A kind's own functions take its typed params; the registry calls them with the params it read. */
type Fn<R> = ((params: Params) => R) | undefined;

/** A kind's `identity` of `params`, as JSON text; undefined when it says the pane is no object, null when it threw or
 *  gave what JSON can't write. */
function identityText(
  identity: (params: Params) => unknown,
  params: Params,
): string | null | undefined {
  try {
    const id = identity(params);
    if (id === undefined) return undefined;
    const text = JSON.stringify(id);
    return typeof text === "string" ? text : null;
  } catch {
    return null;
  }
}

/** A size a kind can give: a finite number of at least 0. */
const isSize = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/**
 * A kind's sizes as the layout can use them. A size that isn't a finite number of at least 0 (`NaN`, a string, -10)
 * is left out, so the default stands; a max below the min is left out too (a comfortable size outside them is
 * clamped to them, as before).
 * Each is a development error: before, `min: NaN` put panes at NaN px.
 */
function warnInvalidSizes(
  kind: string,
  axis: "width" | "height",
  given: PaneWidth,
  out: { min?: number; comfortable?: number; max?: number },
) {
  for (const key of ["min", "comfortable", "max"] as const) {
    const v = given[key as keyof PaneWidth] as unknown;
    if (v !== undefined && !isSize(v))
      console.error(devMessage("J003", `kind "${kind}": ${axis}.${key} ${String(v)} is left out`));
  }
  if (out.max !== undefined && out.min !== undefined && out.max < out.min)
    console.error(
      devMessage(
        "J003",
        `kind "${kind}": ${axis}.max ${out.max} (below its min ${out.min}) is left out`,
      ),
    );
}

function sizesOf(
  kind: string,
  axis: "width" | "height",
  given: PaneWidth | undefined,
  dev: boolean,
) {
  const out: { min?: number; comfortable?: number; max?: number } = {};
  if (!given || typeof given !== "object") return out;
  for (const key of ["min", "comfortable", "max"] as const) {
    const v = given[key as keyof PaneWidth] as unknown;
    if (isSize(v)) out[key] = v;
  }
  try {
    if (process.env.NODE_ENV !== "production" && dev) warnInvalidSizes(kind, axis, given, out);
  } catch {
    /* no `process`: production */
  }
  if (out.max! < out.min!) delete out.max;
  return out;
}

type Sizes = ReturnType<typeof sizesOf>;

/** A kind as the fitter reads it: its sizes, with the defaults' minimums. */
function sizedKind(kind: string, title: PaneKind["title"], w: Sizes, h: Sizes): PaneKind {
  const k: PaneKind = {
    kind,
    title,
    minWidth: w.min ?? DEFAULT_MIN_WIDTH,
    minHeight: h.min ?? DEFAULT_MIN_HEIGHT,
  };
  if (w.max !== undefined) k.maxWidth = w.max;
  if (w.comfortable !== undefined) k.comfortableWidth = w.comfortable;
  if (h.max !== undefined) k.maxHeight = h.max;
  if (h.comfortable !== undefined) k.comfortableHeight = h.comfortable;
  return k;
}

/** `k` with what a link reads of the kind's params: those only the app sets, those a link leaves out, and the check. */
function withParams(k: PaneKind, d: PaneKindBase): PaneKind {
  const types = d.params;
  const local = appOnlyParams(types);
  if (local.length) k.appOnly = local;
  const unlinked = unlinkedParams(types);
  if (unlinked.length) k.unlinked = unlinked;
  if (d.scratch) k.scratch = true;
  // A link drops app-only params once read, so a value of one it can't read doesn't break the link.
  if (types)
    k.checkParams = (p) =>
      describeProblems(parseParams(types, p).problems.filter((pr) => !local.includes(pr.param)));
  return k;
}

export function createPaneKinds<D extends PaneKindBase = PaneKindBase>(
  defs: readonly D[] = [],
): PaneKinds<D> {
  // Two definitions of one kind: the last wins, as it always has, and development says so. Behind a literal
  // `NODE_ENV` test, so a production build drops it (dev.ts).
  let reported: WeakSet<D> | undefined;
  try {
    if (process.env.NODE_ENV !== "production") {
      reported = new WeakSet<D>();
      const seen = new Set<string>();
      for (const d of defs) {
        if (seen.has(d.kind))
          console.error(devMessage("J004", `kind "${d.kind}" is defined twice`));
        seen.add(d.kind);
      }
    }
  } catch {
    /* no `process`: production */
  }
  // Copies, so the registry holds plain data rather than each definition's call.
  const kinds = new Map<string, D>(defs.map((d) => [d.kind, { ...d }]));
  const listeners = new Set<() => void>();
  let version = 0;
  let cached: { version: number; value: KindRegistry } | null = null;

  const parsed = (ref: ObjectRef) => parseParams(kinds.get(ref.kind)?.params, ref.params);
  const params = (ref: ObjectRef) => parsed(ref).params;
  const problems = (ref: ObjectRef) => parsed(ref).problems;

  const title = (ref: ObjectRef): string => {
    const def = kinds.get(ref.kind);
    if (!def) return ref.kind;
    if (typeof def.title === "string") return def.title;
    // A ref its kind can't read has no title of its own: the pane says what is wrong instead.
    if (problems(ref).length) return ref.kind;
    try {
      return (def.title as Fn<string>)!(params(ref));
    } catch {
      return ref.kind;
    }
  };

  const identityOf = (ref: ObjectRef): string | undefined => {
    const def = kinds.get(ref.kind);
    if (def?.scratch) return undefined;
    const identity = def?.identity as Fn<unknown>;
    const fallback = () => asText(without(ref.params, appOnlyParams(def?.params)));
    // An app-only param says how the pane opens, not what it shows.
    if (!identity || problems(ref).length) return fallback();
    // A host's function is guarded like `title` and `follow`, its answer written as JSON inside the guard: one that
    // throws, or gives what JSON can't write (a bigint, a cycle, a function), makes the pane the object its params
    // name, as for a kind without `identity`, so `open` and `sameObject` keep working.
    const text = identityText(identity, params(ref));
    return text === null ? fallback() : text;
  };

  const objectType = (ref: ObjectRef) => kinds.get(ref.kind)?.shows ?? ref.kind;

  return {
    register(def) {
      kinds.set(def.kind, { ...def });
      version++;
      for (const l of listeners) l();
    },
    get: (kind) => kinds.get(kind),
    version: () => version,
    onChange(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    registry() {
      if (cached?.version === version) return cached.value;
      // No prototype: a kind called `constructor` or `toString` is one only if it was registered.
      const value: KindRegistry = Object.create(null);
      for (const d of kinds.values()) {
        let warn = false;
        try {
          if (process.env.NODE_ENV !== "production" && reported && !reported.has(d)) {
            warn = true;
            reported.add(d);
          }
        } catch {
          /* no `process`: production */
        }
        const w = sizesOf(d.kind, "width", d.width, warn),
          h = sizesOf(d.kind, "height", d.height, warn);
        value[d.kind] = withParams(sizedKind(d.kind, title, w, h), d);
      }
      cached = { version, value };
      return value;
    },
    params,
    problems,
    title,
    identityOf,
    sameObject(a, b) {
      if (objectType(a) !== objectType(b)) return false;
      const ia = identityOf(a);
      return ia !== undefined && ia === identityOf(b);
    },
    follow(kind, selected) {
      if (selected.kind === kind) return selected;
      const def = kinds.get(kind);
      const of = def?.follow as
        | ((s: ObjectRef) => Record<string, ParamValue | undefined> | undefined)
        | undefined;
      if (!of || !def) return undefined;
      let given: Record<string, ParamValue | undefined> | undefined;
      try {
        given = of(selected);
      } catch {
        return undefined;
      }
      if (!given) return undefined;
      const params = Object.fromEntries(
        Object.entries(given).filter((e): e is [string, ParamValue] => isValue(e[1])),
      );
      const ref = { kind, params };
      return parseParams(def.params, params).problems.length ? undefined : ref;
    },
    sameRecent: (a, b) =>
      a.kind === b.kind &&
      (identityOf(a) ?? asText(a.params)) === (identityOf(b) ?? asText(b.params)),
    isRecordable(ref) {
      const def = kinds.get(ref.kind);
      if (problems(ref).length) return false;
      const inRecent = def?.inRecent as boolean | Fn<boolean>;
      if (typeof inRecent === "function") return inRecent(params(ref));
      return inRecent ?? !def?.scratch;
    },
    isTransient: (ref) => !!kinds.get(ref.kind)?.transient,
  };
}
