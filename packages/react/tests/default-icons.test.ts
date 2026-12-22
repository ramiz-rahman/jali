// @vitest-environment node
/**
 * Jali's default icons are Phosphor's paths, copied into @jali/react by tooling/icons.mjs. This fails when the copy
 * and the script disagree (an edited file, or a changed SOURCES or Phosphor version): run `pnpm icons`.
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
// @ts-expect-error: a plain ES module script, without types.
import { OUT, SOURCES, generate } from "../../../tooling/icons.mjs";
import { defaultIcons } from "../src/icons/default";
import { defaultIconPaths, type DefaultIconSpec } from "../src/icons/default-paths";
import type { JaliIconName } from "../src/icons/types";

/** How many numbers each path command takes (or a multiple of it). */
const ARGUMENTS: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};

const pathOf = (spec: DefaultIconSpec) => (typeof spec === "string" ? spec : spec[0]);

const words = (s: string) => s.replace(/\s+/g, "").replace(/,(?=[\]}])/g, "");

describe("default icons", () => {
  it("default-paths.ts is what tooling/icons.mjs writes", async () => {
    expect(words(readFileSync(OUT, "utf8"))).toBe(words(await generate()));
  }, 30_000);

  // A browser draws a path up to its first mistake and logs an error, so a lost number is half an icon.
  it.each(
    Object.entries(defaultIconPaths).flatMap(([name, d]) =>
      pathOf(d).startsWith("M") ? [[name, pathOf(d)]] : [],
    ),
  )("%s has every number its path's commands take", (_, d) => {
    for (const [, command, args] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
      const count = args!.match(/-?(?:\d+\.?\d*|\.\d+)/g)?.length ?? 0;
      const takes = ARGUMENTS[command!.toUpperCase()]!;
      expect(takes ? count % takes : count, `${command}${args}`).toBe(0);
      if (takes) expect(count).toBeGreaterThan(0);
    }
  });

  it("the script names a source for every icon Jali draws", () => {
    const names: Record<JaliIconName, true> = {
      close: true,
      fullScreen: true,
      exitFullScreen: true,
      maximise: true,
      restore: true,
      tuck: true,
      putBack: true,
      newTab: true,
      more: true,
      menu: true,
      popOut: true,
      current: true,
      fold: true,
      grip: true,
      follow: true,
      keep: true,
      pin: true,
      activityError: true,
      defaultKind: true,
      openBeside: true,
      addToTabs: true,
      singleView: true,
      splitView: true,
      back: true,
      reset: true,
      dropLeft: true,
      dropRight: true,
      dropTop: true,
      dropBottom: true,
      dropSwap: true,
      dropTab: true,
    };
    expect(Object.keys(SOURCES).sort()).toEqual(Object.keys(names).sort());
  });

  it("applies rotation and mirror transforms to the inner <path> inside viewBox 0 0 256 256", () => {
    for (const [name, expected] of [
      ["dropTop", 'transform="rotate(90 128 128)"'],
      ["dropRight", 'transform="rotate(180 128 128)"'],
      ["dropBottom", 'transform="rotate(270 128 128)"'],
      ["openBeside", 'transform="translate(256 0) scale(-1 1)"'],
    ] as const) {
      const html = renderToStaticMarkup(createElement(defaultIcons[name], { size: 16 }));
      expect(html).not.toMatch(/<svg[^>]*transform=/);
      expect(html).toContain(`<path`);
      expect(html).toContain(expected);
    }
  });
});
