/**
 * `@import "@jali/react/styles.css"` works from CSS. Vite's CSS resolver asks for the "style" condition, not
 * "source", so in this repository each stylesheet export names its source under "style" too; the published package
 * (`publishConfig.exports`) has only "default", the built file in `dist`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const pkg = JSON.parse(readFileSync(join(__dirname, "../package.json"), "utf8")) as {
  exports: Record<string, Record<string, string> | string>;
  publishConfig: { exports: Record<string, Record<string, string> | string> };
};
const sheets = Object.keys(pkg.exports).filter((k) => k.endsWith(".css"));

describe("@jali/react's stylesheets", () => {
  it("are styles.css, base.css, the optional per-feature sheets, theme.css and tailwind.css", () => {
    expect(sheets).toEqual([
      "./styles.css",
      "./base.css",
      "./dialogs.css",
      "./shelf.css",
      "./page.css",
      "./popout.css",
      "./docks.css",
      "./theme.css",
      "./tailwind.css",
    ]);
  });

  it.each(sheets)("%s resolves to its source from CSS here, and to dist when published", (key) => {
    const here = pkg.exports[key] as Record<string, string>;
    expect(here.style).toBe(here.source);
    expect(Object.keys(here)).toEqual(["source", "style", "default"]);
    expect(pkg.publishConfig.exports[key]).toEqual({ default: here.default });
    expect(here.default).toMatch(/^\.\/dist\/.+\.css$/);
  });
});

describe("base.css", () => {
  const imports = (file: string) =>
    [
      ...readFileSync(join(__dirname, "../src/styles", file), "utf8").matchAll(
        /@import "\.\/(.+?)";/g,
      ),
    ].map((m) => m[1]);

  it("is styles.css without the dialogs, the shelf, curated pages and pop-out windows, in the same order", () => {
    const optional = new Set(["dialogs.css", "shelf.css", "page.css", "popout.css"]);
    expect(imports("base.css")).toEqual(imports("index.css").filter((f) => !optional.has(f!)));
  });
});
