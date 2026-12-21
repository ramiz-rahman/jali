import type { Rect } from "../layout/types";

/** Value comparisons for internal lists, rects and plain records. */
export const sameList = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
export const sameRect = (
  a: Readonly<Rect> | null | undefined,
  b: Readonly<Rect> | null | undefined,
) =>
  a === b ||
  (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);
export const sameRecord = (a: object | undefined, b: object | undefined) =>
  a === b ||
  (!!a &&
    !!b &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([k, v]) => (b as Record<string, unknown>)[k] === v));
