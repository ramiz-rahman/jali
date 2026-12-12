/**
 * Maximising: the Restore button reads as on (aria-pressed, in the accent: styles/pane.css), and the pane grows out of
 * the tile it was (PaneFrame's useGrow): its clip opens from the tile to the whole, the panes it covers stay in sight
 * until it has, and nothing moves under reduced motion or when the zoom only passes from one pane to another.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: () => null,
});

const area = { width: 1200, height: 800 };
function renderTwo() {
  const jali = createJali({
    panes: [note],
    layout: row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: area,
    moveFocus: false,
  });
  render(<JaliRoot jali={jali} />);
  act(() => storeOf(jali).set({ area }));
  return jali;
}
const section = (id: string) => document.querySelector<HTMLElement>(`[data-pane="${id}"]`)!;
const zoomButton = (id: string) => section(id).querySelector<HTMLElement>(".jali-act-zoom")!;

let animate: ReturnType<typeof vi.fn>;
let reduced = false;
beforeEach(() => {
  reduced = false;
  animate = vi.fn();
  HTMLElement.prototype.animate = animate as unknown as HTMLElement["animate"];
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduced && q.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  }));
  const real = getComputedStyle;
  const tokens: Record<string, string> = { "--jali-duration": "160ms", "--jali-ease": "ease-out" };
  vi.stubGlobal("getComputedStyle", (el: Element) => {
    const s = real(el);
    return { getPropertyValue: (k: string) => tokens[k] ?? s.getPropertyValue(k) };
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
});

/** The calls to animate() made on `el`, by what they animate. */
const playedOn = (el: HTMLElement) =>
  animate.mock.contexts
    .map((ctx, i) => [ctx, animate.mock.calls[i]!] as const)
    .filter(([ctx]) => ctx === el)
    .map(([, [keyframes, timing]]) => ({ keyframes, timing }));

describe("maximising a pane", () => {
  it("marks its Restore button as on, and off again once restored", () => {
    const jali = renderTwo();
    expect(zoomButton("a").getAttribute("aria-pressed")).toBe("false");
    act(() => void jali.actions.toggleZoom("a"));
    expect(zoomButton("a").getAttribute("aria-pressed")).toBe("true");
    expect(zoomButton("a").getAttribute("aria-label")).toMatch(/^Restore/);
    act(() => void jali.actions.toggleZoom("a"));
    expect(zoomButton("a").getAttribute("aria-pressed")).toBe("false");
  });

  it("grows it out of its tile, at the theme's duration and curve, with the covered pane in sight meanwhile", () => {
    const jali = renderTwo();
    const { left, top, width, height } = section("a").style;
    const [x, y, w, h] = [left, top, width, height].map((v) => parseFloat(v));
    act(() => void jali.actions.toggleZoom("a"));
    expect(section("a").style.width).toBe(`${area.width}px`);
    const tile = `inset(${y}px ${area.width - x! - w!}px ${area.height - y! - h!}px ${x}px)`;
    expect(playedOn(section("a"))).toEqual([
      {
        keyframes: { clipPath: [tile, "inset(-3rem)"] },
        timing: { duration: 160, easing: "ease-out" },
      },
    ]);
    expect(section("b").style.display).not.toBe("none");
    expect(section("b").inert).toBe(true);
    expect(playedOn(section("b"))).toEqual([
      { keyframes: { visibility: ["visible", "visible"] }, timing: expect.anything() },
    ]);
    // Restoring is at once.
    animate.mockClear();
    act(() => void jali.actions.toggleZoom("a"));
    expect(animate).not.toHaveBeenCalled();
  });

  it("cancels the clip immediately on a quick restore or zoom transfer", () => {
    const jali = renderTwo();
    const cancel = vi.fn();
    animate.mockReturnValue({ cancel });
    act(() => void jali.actions.toggleZoom("b"));
    act(() => void jali.actions.toggleZoom("b"));
    expect(cancel).toHaveBeenCalledTimes(2);
    act(() => void jali.actions.toggleZoom("b"));
    act(() => void jali.actions.toggleZoom("a"));
    expect(cancel).toHaveBeenCalledTimes(4);
  });

  it("reads a duration in seconds as well as in milliseconds", () => {
    const real = getComputedStyle;
    vi.stubGlobal("getComputedStyle", (el: Element) => ({
      getPropertyValue: (k: string) =>
        k === "--jali-duration" ? " .2s" : real(el).getPropertyValue(k),
    }));
    const jali = renderTwo();
    act(() => void jali.actions.toggleZoom("a"));
    expect(playedOn(section("a"))[0]?.timing).toMatchObject({ duration: 200 });
  });

  it("moves nothing under reduced motion", () => {
    reduced = true;
    const jali = renderTwo();
    act(() => void jali.actions.toggleZoom("a"));
    expect(animate).not.toHaveBeenCalled();
  });

  it("doesn't grow a pane the zoom passes to from another", () => {
    const jali = renderTwo();
    act(() => void jali.actions.toggleZoom("a"));
    animate.mockClear();
    act(() => void jali.actions.toggleZoom("b"));
    expect(section("b").classList.contains("is-zoomed")).toBe(true);
    expect(section("b").style.display).not.toBe("none");
    expect(playedOn(section("b"))).toEqual([]);
  });

  it("doesn't throw on a curve the browser can't read", () => {
    animate.mockImplementation(() => {
      throw new TypeError("bad easing");
    });
    const jali = renderTwo();
    expect(() => act(() => void jali.actions.toggleZoom("a"))).not.toThrow();
    expect(section("a").classList.contains("is-zoomed")).toBe(true);
  });
});

describe("the motion styles", () => {
  const css = (f: string) => readFileSync(join(__dirname, "../src/styles", f), "utf8");
  it("move panes, a drop's zone and a new pane only when motion isn't reduced, on the motion tokens", () => {
    const ws = css("workspace.css");
    const motion = ws.slice(ws.indexOf("@media (prefers-reduced-motion: no-preference)"));
    expect(motion.indexOf(".jali-layout.is-reshaping .jali-pane")).toBeGreaterThan(0);
    expect(motion).toMatch(
      /\.jali-drop-indicator,\s*\.jali-drop-label-zone\s*\{\s*transition: var\(--jali-duration\) var\(--jali-ease\);/,
    );
    expect(motion).toContain("@starting-style");
    expect(css("jali-theme.css")).toMatch(
      /--jali-ease: cubic-bezier\(0\.23, 1, 0\.32, 1\);\s*--jali-duration: 160ms;/,
    );
  });

  it("draw a button that is on in the accent, and in Highlight under forced colours", () => {
    const pane = css("pane.css");
    expect(pane).toMatch(
      /\.jali-pane-actions \.jali-icon-btn\[aria-pressed="true"\] \{\s*opacity: 1;\s*background: var\(--jali-accent-mid\);\s*color: var\(--jali-accent\);/,
    );
    const forced = pane.slice(pane.indexOf("@media (forced-colors: active)"));
    expect(forced).toMatch(
      /\.jali-pane-actions \[aria-pressed="true"\] \{\s*outline: 2px solid Highlight;/,
    );
  });
});
