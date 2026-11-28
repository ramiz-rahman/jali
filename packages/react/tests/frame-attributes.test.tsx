/**
 * Public attributes for a theme that draws its own pane frame (Netrunner FINDINGS, "The pane frame"): `data-framed` on
 * a pane drawn as an island (not a lone pane, a phone's or one on the whole screen), and `data-dragging` on the root
 * while a pane or a divider is dragged. Before, a theme read the private `.is-bare` and `body.jali-pane-dragging`.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";
import { noUrl } from "./features";

const size = { clientWidth: 1400, clientHeight: 800 };
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  for (const [k, v] of Object.entries(size))
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
});
afterAll(() => {
  for (const k of Object.keys(size))
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
});
afterEach(cleanup);

const note = definePane("note", { params: { n: Number }, title: "Note", Component: () => null });
const open = (layout: Parameters<typeof createJali>[0]["layout"]) =>
  createJali({
    panes: [note],
    layout,
    features: noUrl(),
    storage: memoryStorage(),
    size: { width: 1400, height: 800 },
    moveFocus: false,
  });
const framed = (c: HTMLElement) =>
  [...c.querySelectorAll<HTMLElement>(".jali-pane")].map((p) => p.hasAttribute("data-framed"));

describe("a pane's frame", () => {
  it("is data-framed beside another pane, not alone or on the whole screen", () => {
    const two = render(<JaliRoot jali={open(row(note({ n: 1 }), note({ n: 2 })))} />);
    expect(framed(two.container)).toEqual([true, true]);
    two.unmount();
    const alone = render(<JaliRoot jali={open(pane(note({ n: 1 }), { id: "a" }))} />);
    expect(framed(alone.container)).toEqual([false]);
  });
});

describe("the root while something is dragged", () => {
  it("says what with data-dragging, and nothing once it ends", () => {
    const jali = open(row(note({ n: 1 }), note({ n: 2 })));
    const { container } = render(<JaliRoot jali={jali} />);
    const root = container.querySelector("[data-jali]")!;
    expect(root.hasAttribute("data-dragging")).toBe(false);
    act(() => storeOf(jali).dom.setDragging("pane"));
    expect(root.getAttribute("data-dragging")).toBe("pane");
    act(() => storeOf(jali).dom.setDragging(null));
    expect(root.hasAttribute("data-dragging")).toBe(false);
  });
});
