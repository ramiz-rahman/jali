// @vitest-environment node
/**
 * No layout effect warns on a server (#17): React 18 logs a warning for every `useLayoutEffect` a server render meets,
 * so Jali's parts use `useIsomorphicLayoutEffect` (src/layout-effect.ts), which is `useEffect` there. React 19 dropped
 * the warning, so a render can't show it here; the source is read instead.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vite-plus/test";

const src = fileURLToPath(new URL("../src", import.meta.url));
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );

// Still on React's own, left for the change that owns them in this round (the lead moves them over when they meet).
const pending = [
  "chrome/Shelf.tsx",
  "pane/TabIndicator.tsx",
  "pane/TabItem.tsx",
  "pane/header-width.ts",
];

it("every layout effect is the isomorphic one", () => {
  const raw = files(src)
    .map((f) => relative(src, f).split("\\").join("/"))
    .filter((f) => f !== "layout-effect.ts")
    .filter((f) => /\buseLayoutEffect\b/.test(readFileSync(join(src, f), "utf8")));
  expect(raw.filter((f) => !pending.includes(f))).toEqual([]);
});
