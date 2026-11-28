/** Class names joined with spaces, leaving out the ones not given: `cx("key", className)`. */
export const cx = (...names: (string | false | null | undefined)[]) =>
  names.filter(Boolean).join(" ");
