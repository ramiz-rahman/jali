/**
 * Jali's stylesheet stays out of the host page: no page-wide colour scheme, no unprefixed variable, its own
 * boxes sized by their border box, and its stacking set by tokens.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const css = (name: string) => readFileSync(join(__dirname, "../src/styles", name), "utf8");

describe("Jali's styles", () => {
  it("set the dark colour scheme on Jali's elements, not on the page's root", () => {
    const theme = css("jali-theme.css");
    const rule = theme.match(
      /@media \(prefers-color-scheme: dark\) \{([^}]*color-scheme: dark)/,
    )![1]!;
    expect(rule).not.toMatch(/:root/);
    expect(rule).toContain("[data-jali]");
  });

  it("read no variable of the host's", () => {
    for (const f of ["shelf.css", "dialogs.css", "pane.css"])
      expect(css(f)).not.toMatch(/var\(--(?!jali-)/);
  });

  it("size a pane and the dialogs by their border box", () => {
    const ws = css("workspace.css");
    const rule = ws.slice(0, ws.indexOf("box-sizing: border-box"));
    for (const part of [".jali-pane", ".jali-palette-input", ".jali-settings", ".jali-confirm"])
      expect(rule).toContain(part);
  });

  it("stack by the --jali-z-* tokens", () => {
    expect(css("dialogs.css")).toContain("z-index: var(--jali-z-dialog)");
    expect(css("tabs.css")).toContain("z-index: var(--jali-z-menu)");
    expect(css("shelf.css")).toContain("z-index: var(--jali-z-menu)");
    expect(css("pane.css")).toContain("z-index: var(--jali-z-fullscreen)");
  });
});
