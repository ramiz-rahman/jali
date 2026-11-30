/**
 * A short title (`useTitle(title, { short })`): a tab too narrow for its whole title shows the short one
 * (`data-short`, which the strip marks as it measures), and keeps the whole one as its name, its tooltip, and in the
 * tab menus and ⌘K. The browser suites see the widths; here the strip's measure is given them.
 */
import { act, cleanup, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row, tabs } from "@jali/core";
import { JaliRoot, definePane, useTitle } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const app = definePane("app", {
  params: { id: Number },
  title: ({ id }) => `Application ${id}`,
  width: { min: 200 },
  Component: ({ params }) => {
    useTitle(`Application ${params.id} for Ada Lovelace`, { short: `#${params.id}` });
    return <p>body {params.id}</p>;
  },
});

function make() {
  const jali = createJali({
    panes: [app],
    layout: row(
      tabs(pane(app({ id: 4 }), { id: "a" }), pane(app({ id: 5 }), { id: "b" })),
      pane(app({ id: 6 }), { id: "c" }),
    ),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
  });
  render(<JaliRoot jali={jali} />);
  return jali;
}
const tab = (id: string) => document.querySelector<HTMLElement>(`[role="tab"][data-tab="${id}"]`)!;

describe("a tab's short title", () => {
  it("is drawn beside the whole one, which stays the tab's name and tooltip", () => {
    make();
    const t = tab("b");
    expect(t.querySelector(".jali-tab-title")!.textContent).toBe("Application 5 for Ada Lovelace");
    const short = t.querySelector<HTMLElement>(".jali-tab-short")!;
    expect(short.dataset.text).toBe("#5");
    // Until the tab is too narrow, the tab's text is its whole title alone.
    expect(t.textContent).not.toContain("#5");
    expect(short.getAttribute("aria-hidden")).toBe("true");
    expect(t.getAttribute("aria-label")).toBe("Application 5 for Ada Lovelace");
    expect(t.title).toBe("Application 5 for Ada Lovelace");
  });

  it("shows once the tab is too narrow for the whole title, and not before", () => {
    make();
    expect(tab("b").hasAttribute("data-short")).toBe(false);
    // The whole titles no longer fit their tabs: the strip's next measure marks them.
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("jali-tab-title") ? 200 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("jali-tab-title") ? 40 : 0;
    });
    // A scroll of the strip measures it again, as a resize does.
    act(() => void tab("b").closest(".jali-tabs")!.dispatchEvent(new Event("scroll")));
    expect(tab("b").hasAttribute("data-short")).toBe(true);
    expect(tab("b").querySelector(".jali-tab-short")!.textContent).toBe("#5");
  });

  it("gives the whole title back when the pane drops its short one", () => {
    const dropShort: Record<number, () => void> = {};
    const doc = definePane("doc", {
      params: { id: Number },
      title: ({ id }) => `Document ${id}`,
      width: { min: 200 },
      Component: ({ params }) => {
        const [short, setShort] = useState<string | undefined>(`#${params.id}`);
        dropShort[params.id] = () => setShort(undefined);
        useTitle(`Document ${params.id} for Ada Lovelace`, short ? { short } : undefined);
        return <p>doc {params.id}</p>;
      },
    });
    const jali = createJali({
      panes: [doc],
      layout: tabs(pane(doc({ id: 1 }), { id: "d1" }), pane(doc({ id: 2 }), { id: "d2" })),
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    render(<JaliRoot jali={jali} />);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("jali-tab-title") ? 200 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains("jali-tab-title") ? 40 : 0;
    });
    const measure = () =>
      act(() => void tab("d1").closest(".jali-tabs")!.dispatchEvent(new Event("scroll")));
    measure();
    const whole = () => tab("d1").querySelector<HTMLElement>(".jali-tab-title")!;
    expect(tab("d1").hasAttribute("data-short")).toBe(true);
    expect(whole().style.visibility).toBe("hidden");
    act(() => dropShort[1]!());
    measure();
    expect(tab("d1").querySelector(".jali-tab-short")).toBeNull();
    expect(tab("d1").hasAttribute("data-short")).toBe(false);
    expect(whole().style.visibility).toBe("");
  });

  it("is the pane's own: the model's title, the tab menus' and ⌘K's stay whole", () => {
    const jali = make();
    expect(jali.model().pane("b")?.title).toBe("Application 5 for Ada Lovelace");
  });
});
