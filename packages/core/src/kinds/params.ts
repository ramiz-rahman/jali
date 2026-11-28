/**
 * A kind's params: the types an app declares them with (`String`, `optional`, `appOnly`, `oneOf`, a standard
 * schema), and reading a ref's params with them.
 */
import { own } from "../own";
import { isStandardSchema, type StandardSchemaV1 } from "../standard-schema";

// ---------- params ----------

/** One param's value, as a ref holds it and every link carries it. */
export type ParamValue = string | number | boolean;
export type Params = Record<string, ParamValue>;

/**
 * How to read one param. A link can turn values into text, so a kind names the type it expects back: `Number`,
 * `String`, `Boolean`, `oneOf(...)`, or any function from a param value to the value the kind wants. A function
 * says a value can't be read by returning `undefined` or `NaN`, or by throwing.
 */
export type ParamType = (value: ParamValue) => ParamValue | undefined;

/** A param a ref may leave out: `optional(String)`. The kind's code sees it as `T | undefined`. */
export interface OptionalParam<T extends ParamType = ParamType> {
  readonly optional: T;
  /** `false`: the pane's own, kept out of the address (`optional(String, { link: false })`). */
  readonly link?: false;
}

/** How an optional param travels: `optional(String, { link: false })`. */
export interface ParamOptions {
  /**
   * `false`: the param is the pane's own state for this page load, and stays out of the address. Jali leaves it out
   * of every link it writes (the address, Copy link, Back and Forward), as for `appOnly`; unlike `appOnly`, it is part
   * of what the pane shows (two refs that differ in it are two objects), and a link that does carry it still sets it.
   * Back and Forward keep it on a pane that is still open: a run id, a draft's key, a value that means nothing in
   * another tab. Default: the param is in the link.
   */
  link?: false;
}

/** A kind's `params`, one by one: how each is read, and whether a ref may leave it out. */
export type ParamTypes = Record<string, ParamType | OptionalParam>;

/**
 * A kind's `params`: one by one with Jali's constructors (`{ id: Number, tab: optional(String) }`), or one Standard
 * Schema of the whole object from any library that implements it (`v.object({ id: v.number() })`, `z.object(…)`). A schema decides
 * what is valid, and its output is what the pane gets; Jali's codec still decides how values are written in a link.
 * `appOnly` and `link: false` are Jali's: give params one by one to use them.
 */
export type ParamsDeclaration = ParamTypes | StandardSchemaV1<any, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * A param a ref may leave out: `params: { id: Number, tab: optional(String) }` gives `{ id: number; tab?: string }`.
 * `{ link: false }` keeps it out of the address (`ParamOptions`).
 */
export function optional<T extends ParamType>(type: T, options?: ParamOptions): OptionalParam<T> {
  return options?.link === false ? { optional: type, link: false } : { optional: type };
}

/** A param only the app sets: `appOnly(Boolean)`. Links never carry it (see `appOnly`). */
export interface AppOnlyParam<T extends ParamType = ParamType> extends OptionalParam<T> {
  readonly appOnly: true;
}

/**
 * A param only the app sets, never a link: `params: { sql: String, autorun: appOnly(Boolean) }`. Jali leaves it out
 * of every link it writes (the address, Copy link, Back and Forward) and drops it from every link it reads, so a link
 * can't set it: a query that runs as it opens, an edit mode, a permission. It is optional, since a pane opened from a
 * link has none, and it is not part of what the pane shows: two refs that differ only in it are the same object.
 */
export function appOnly<T extends ParamType>(type: T): AppOnlyParam<T> {
  return { optional: type, appOnly: true };
}

const isAppOnly = (t: ParamType | OptionalParam): boolean =>
  typeof t !== "function" && (t as Partial<AppOnlyParam>).appOnly === true;

/** A declaration's params one by one; none for a schema of the whole object. */
const oneByOne = (types: ParamsDeclaration | undefined) =>
  isStandardSchema(types) ? undefined : (types as ParamTypes | undefined);

/** The params of `types` that only the app sets (`appOnly`). */
export const appOnlyParams = (declared: ParamsDeclaration | undefined): string[] => {
  const types = oneByOne(declared);
  return types ? Object.keys(types).filter((k) => isAppOnly(types[k]!)) : [];
};

/** The params of `types` kept out of the address but not out of what the pane shows (`link: false`). */
export const unlinkedParams = (declared: ParamsDeclaration | undefined): string[] => {
  const types = oneByOne(declared);
  return types
    ? Object.keys(types).filter((k) => {
        const t = types[k]!;
        return typeof t !== "function" && t.link === false && !isAppOnly(t);
      })
    : [];
};

/** A param that is one of a few values: `oneOf("open", "closed")` gives `"open" | "closed"`. */
export type OneOf<V extends string | number> = ((value: ParamValue) => V | undefined) & {
  readonly values: readonly V[];
};

/** A param that is one of a few values, compared as text: `status: oneOf("open", "closed")`. */
export function oneOf<const V extends readonly (string | number)[]>(
  ...values: V
): OneOf<V[number]> {
  const read = (value: ParamValue) => values.find((v) => String(v) === String(value));
  return Object.assign(read, { values: [...values] });
}

export type IsAny<T> = 0 extends 1 & T ? true : false;
type ReadAs<T> =
  T extends OptionalParam<infer U>
    ? ReadAs<U>
    : T extends (value: never) => infer R
      ? Exclude<R, undefined>
      : never;
type RequiredKeys<T> = { [K in keyof T]: T[K] extends OptionalParam ? never : K }[keyof T];
type OptionalKeys<T> = { [K in keyof T]: T[K] extends OptionalParam ? K : never }[keyof T];

/**
 * The params a kind's code sees, from its `params`: `ParamsOf<{ id: NumberConstructor }>` is `{ id: number }`, and an
 * `optional(...)` param is optional. A Standard Schema of the whole object gives its output type.
 * Without a declaration, params are plain values (`Params`).
 */
export type ParamsOf<T> =
  IsAny<T> extends true
    ? any // eslint-disable-line @typescript-eslint/no-explicit-any
    : [T] extends [StandardSchemaV1]
      ? StandardSchemaV1.InferOutput<T> extends infer O
        ? { [K in keyof O]: O[K] }
        : never
      : [T] extends [ParamTypes]
        ? { [K in RequiredKeys<T>]: ReadAs<T[K]> } & {
            [K in OptionalKeys<T>]?: ReadAs<T[K]>;
          } extends infer O
          ? { [K in keyof O]: O[K] }
          : never
        : Params;

/** A kind's identity for one object (`PaneOptions.identity`): any value JSON writes as it is. */
export type Identity =
  | string
  | number
  | boolean
  | null
  | readonly Identity[]
  | { readonly [key: string]: Identity };

/** A param a ref is missing (`value` undefined) or holds a value its type can't read. */
export interface ParamProblem {
  param: string;
  value?: ParamValue;
}

export const isValue = (v: unknown): v is ParamValue =>
  typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));

/** A number, or text that reads as one. */
function readNumber(value: ParamValue): number | undefined {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN;
  return Number.isFinite(n) ? n : undefined;
}

/** A link can carry a flag as text, and older links as 1 or 0. */
const TRUE: ReadonlySet<ParamValue> = new Set<ParamValue>([true, "true", 1, "1"]);
const FALSE: ReadonlySet<ParamValue> = new Set<ParamValue>([false, "false", 0, "0"]);
const readBoolean = (value: ParamValue) =>
  TRUE.has(value) ? true : FALSE.has(value) ? false : undefined;

/** One value read with its type, or undefined when the type can't read it. */
function readOne(type: ParamType, value: ParamValue): ParamValue | undefined {
  if ((type as unknown) === Number) return readNumber(value);
  if ((type as unknown) === String) return String(value);
  if ((type as unknown) === Boolean) return readBoolean(value);
  try {
    const out = type(value);
    return isValue(out) ? out : undefined;
  } catch {
    return undefined;
  }
}

const typeOf = (t: ParamType | OptionalParam): { type: ParamType; optional: boolean } =>
  typeof t === "function" ? { type: t, optional: false } : { type: t.optional, optional: true };

/**
 * `params` through a schema of the whole object. Its output is what the pane gets; params it leaves out (a schema
 * that strips unknown keys) pass through, as undeclared params do. Each issue is a problem with the param its path
 * starts with.
 */
function parseWithSchema(
  schema: StandardSchemaV1,
  params: Params,
): { params: Params; problems: ParamProblem[] } {
  const r = schema["~standard"].validate(params);
  // A schema that validates asynchronously can't read a link: a pane's params are read as it renders.
  if (r instanceof Promise) return { params, problems: [{ param: "params" }] };
  if (r.issues)
    return {
      params,
      problems: r.issues.map((i) => {
        const first = i.path?.[0];
        const param = String((first as { key?: PropertyKey })?.key ?? first ?? "params");
        const value = own(params, param);
        return value === undefined ? { param } : { param, value };
      }),
    };
  // A schema may transform, but what it gives back must still be params (text, numbers, flags): a ref is data a link
  // writes and reads. A field that isn't one is a problem of that param, and the ref keeps what it was given.
  const value: unknown = r.value;
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { params, problems: [{ param: "params" }] };
  const problems = Object.entries(value)
    .filter(([, v]) => v !== undefined && !isValue(v))
    .map(([param]) => {
      const given = own(params, param);
      return given === undefined ? { param } : { param, value: given };
    });
  if (problems.length) return { params, problems };
  const read = Object.fromEntries(
    Object.entries(value).filter((e): e is [string, ParamValue] => e[1] !== undefined),
  );
  return { params: { ...params, ...read }, problems: [] };
}

/**
 * `params` read with `types`: each declared param in its type. Params the kind does not declare pass through as they
 * are. `problems` lists each required param that is missing and each value its type can't read (kept as it was).
 */
export function parseParams(
  types: ParamsDeclaration | undefined,
  params: Params,
): { params: Params; problems: ParamProblem[] } {
  const problems: ParamProblem[] = [];
  if (!types) return { params, problems };
  if (isStandardSchema(types)) return parseWithSchema(types, params);
  const out: Params = { ...params };
  for (const [key, declared] of Object.entries(types)) {
    const { type, optional } = typeOf(declared);
    const value = own(params, key);
    if (value === undefined) {
      if (!optional) problems.push({ param: key });
      continue;
    }
    const read = readOne(type, value);
    if (read === undefined) problems.push({ param: key, value });
    else out[key] = read;
  }
  return { params: out, problems };
}

/** `params` read with `types` (see `parseParams`). */
export function readParams(types: ParamsDeclaration | undefined, params: Params): Params {
  return parseParams(types, params).params;
}

/** What is wrong with a ref's params, in a sentence for logs and the layout validator; undefined when nothing is. */
export function describeProblems(problems: readonly ParamProblem[]): string | undefined {
  if (!problems.length) return undefined;
  return problems
    .map((p) =>
      p.value === undefined
        ? `"${p.param}" is missing`
        : `"${p.param}" can't be read from ${JSON.stringify(p.value)}`,
    )
    .join("; ");
}

/** `params` without those named in `drop`; the same object when it has none of them. */
export function without(params: Params, drop: readonly string[] | undefined): Params {
  if (!drop?.some((k) => Object.hasOwn(params, k))) return params;
  const out: Params = { ...params };
  for (const k of drop) delete out[k];
  return out;
}

/** Params as order-free text, so ids compare as text (`1` equals `"1"`). */
export const asText = (params: Params) =>
  JSON.stringify(
    Object.keys(params)
      .sort()
      .map((k) => [k, String(params[k])]),
  );
