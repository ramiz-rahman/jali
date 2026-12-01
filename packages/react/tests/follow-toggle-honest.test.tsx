/**
 * The follow toggle and the results note tell the truth for followers of every kind (pane/FollowControl.tsx): a
 * follower whose kind can't show what its list selected says so, quietly, instead of "Following"; and a follower of
 * another kind (a chart following a watchlist of quotes) gets the "Not in the current results" note too.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { act, cleanup, render } from "@testing-library/react";
import { useState } from "react";
import { column, createJali, memoryLocation, memoryStorage, pane, row, tabs } from "@jali/core";
import { JaliRoot, definePane, useTitle } from "@jali/react";
import { FOLLOW_MS } from "../../core/src/actions/follow";
import { defaultFeatures, urlSync } from "./features";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const Nothing = () => null;
/** The list's own name for itself (useTitle), as a test sets it: a filter's name, say. */
let listTitle: { now: string | undefined; set?: (t: string) => void } = { now: undefined };
const watchlist = definePane("watchlist", {
  title: "Watchlist",
  Component: function Watchlist() {
    const [now, set] = useState(listTitle.now);
    listTitle.set = set;
    useTitle(now);
    return null;
  },
});
const quote = definePane("quote", {
  params: { symbol: String },
  title: ({ symbol }) => `${symbol} quote`,
  Component: Nothing,
});
const chart = definePane("chart", {
  params: { symbol: String },
  title: ({ symbol }) => `${symbol} chart`,
  follow: (selected) =>
    selected.kind === "quote" ? { symbol: selected.params.symbol } : undefined,
  Component: Nothing,
});
const article = definePane("article", {
  params: { id: Number },
  title: ({ id }) => `Article ${id}`,
  Component: Nothing,
});

function mount() {
  vi.useFakeTimers();
  const follows = { linkedTo: "watch", follows: true } as const;
  const jali = createJali({
    panes: [watchlist, quote, chart, article],
    layout: row(
      pane(watchlist(), { id: "watch" }),
      column(pane(chart({ symbol: "LMNA" }), { id: "chart", ...follows })),
    ),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1400, height: 800 },
    moveFocus: false,
  });
  const { container } = render(<JaliRoot jali={jali} />);
  const select = (ref: Parameters<typeof jali.actions.select>[1], inResults = true) =>
    act(() => {
      jali.actions.select("watch", ref, { inResults });
      vi.advanceTimersByTime(FOLLOW_MS + 1);
    });
  const toggle = () =>
    container.querySelector<HTMLElement>('section[data-pane="chart"] .jali-follow-toggle')!;
  const note = () => container.querySelector('section[data-pane="chart"] .jali-pane-note');
  return { jali, select, toggle, note };
}

describe("the follow toggle and the results note, for followers of every kind", () => {
  it("says Following while the pane shows its list's selection", () => {
    const { select, toggle } = mount();
    select(quote({ symbol: "ORBD" }));
    expect(toggle().dataset.follow).toBe("following");
    expect(toggle().getAttribute("aria-description")).toBe(
      "Follows the selection in Watchlist. Click to keep this one",
    );
  });

  it("is quieter, and says why, while its list has selected something it can't show", () => {
    const { jali, select, toggle } = mount();
    select(quote({ symbol: "ORBD" }));
    select(article({ id: 7 }));
    // It kept the chart it had, and the toggle says so instead of "Following".
    expect(jali.model().pane("chart")?.ref).toEqual(chart({ symbol: "ORBD" }));
    expect(toggle().dataset.follow).toBe("idle");
    expect(toggle().textContent).toBe("Holding");
    expect(toggle().getAttribute("aria-description")).toBe(
      "Follows the selection in Watchlist, but can't show Article 7, so it keeps this one until it can. Click to keep it",
    );
    // Its name starts with its visible word (WCAG 2.5.3).
    expect(toggle().getAttribute("aria-label")).toBe("Holding, following Watchlist");
    select(quote({ symbol: "HLXS" }));
    expect(toggle().dataset.follow).toBe("following");
    expect(toggle().textContent).toBe("Following");
  });

  it("notes a filtered-out selection on a follower of another kind", () => {
    const { select, note } = mount();
    select(quote({ symbol: "ORBD" }));
    expect(note()).toBeNull();
    select(quote({ symbol: "ORBD" }), false);
    expect(note()?.textContent).toBe("Not in the current results of Watchlist");
    // Not for a selection it can't show: it isn't showing that one.
    select(article({ id: 7 }), false);
    expect(note()).toBeNull();
  });

  it("names the list as the list names itself now", () => {
    listTitle = { now: undefined };
    const { select, note } = mount();
    select(quote({ symbol: "ORBD" }), false);
    expect(note()?.textContent).toBe("Not in the current results of Watchlist");
    act(() => listTitle.set!("Tech stocks"));
    expect(note()?.textContent).toBe("Not in the current results of Tech stocks");
  });
});

describe("the toggle in a header of tabs", () => {
  function mountTabs() {
    vi.useFakeTimers();
    const follows = { linkedTo: "watch", follows: true } as const;
    const jali = createJali({
      panes: [watchlist, quote, chart, article],
      layout: row(
        tabs(
          pane(chart({ symbol: "LMNA" }), { id: "chart", ...follows }),
          pane(article({ id: 1 }), { id: "article" }),
        ),
        pane(watchlist(), { id: "watch" }),
      ),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1400, height: 800 },
      moveFocus: false,
    });
    const { container } = render(<JaliRoot jali={jali} />);
    const select = (ref: Parameters<typeof jali.actions.select>[1]) =>
      act(() => {
        jali.actions.select("watch", ref);
        vi.advanceTimersByTime(FOLLOW_MS + 1);
      });
    // The shown tab's header: the one with the tab strip.
    const toggle = () =>
      container.querySelector<HTMLElement>(
        'section[data-pane="chart"] .jali-pane-header:has([role="tablist"]) .jali-follow-toggle',
      );
    return { jali, select, toggle };
  }

  it("is there for the shown tab: its icon alone while it follows, its word when it holds or is kept", () => {
    const { jali, select, toggle } = mountTabs();
    select(quote({ symbol: "ORBD" }));
    expect(toggle()?.dataset.follow).toBe("following");
    expect(toggle()?.textContent).toBe("");
    expect(toggle()?.getAttribute("aria-label")).toBe("Following Watchlist");
    select(article({ id: 7 }));
    expect(toggle()?.textContent).toBe("Holding");
    act(() => toggle()?.click());
    expect(jali.model().pane("chart")?.kept).toBe(true);
    expect(toggle()?.textContent).toBe("Kept");
  });
});

describe("the toggle on a plain link", () => {
  it("is its icon alone, named for where it was opened from, so it never reads like a follower", () => {
    const jali = createJali({
      panes: [watchlist, quote, chart, article],
      layout: row(
        pane(watchlist(), { id: "watch" }),
        pane(article({ id: 1 }), { id: "article", linkedTo: "watch" }),
      ),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1400, height: 800 },
      moveFocus: false,
    });
    const { container } = render(<JaliRoot jali={jali} />);
    const toggle = container.querySelector<HTMLElement>(
      'section[data-pane="article"] .jali-follow-toggle',
    )!;
    expect(toggle.dataset.follow).toBe("plain");
    expect(toggle.textContent).toBe("");
    expect(toggle.getAttribute("aria-label")).toBe("Opened from Watchlist");
    expect(toggle.getAttribute("aria-description")).toBe(
      "The next link from Watchlist shows here. Click to keep this one and open the next beside it",
    );
  });
});
