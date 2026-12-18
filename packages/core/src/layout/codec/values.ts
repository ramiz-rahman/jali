export const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
export const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;
/** A size: exactly one finite positive px or weight. */
export const oneSize = (value: unknown): value is import("../types").Size =>
  record(value) &&
  Object.keys(value).length === 1 &&
  (positive(value.px) || positive(value.weight));
/** A param a link can carry: a string, a boolean or a finite number. */
export const plain = (p: unknown): p is string | number | boolean =>
  typeof p === "string" || typeof p === "boolean" || (typeof p === "number" && Number.isFinite(p));
