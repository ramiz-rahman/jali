/**
 * React Docks (#100): rendering edge slots, APG window splitters, shared-edge tabs, floating box, phone sheet,
 * maximise/full-screen, pane hooks (useTitle, useUnsaved, useActivity, usePaneState, PaneHeaderActions), and
 * preserving mounted React state when moving between places.
 */
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type Feature } from "@jali/core";
import { popOutFeature, storeOf, type FloatingWindow } from "@jali/core/adapter";
import {
  JaliRoot,
  JaliView,
  PaneHeaderActions,
  definePage,
  definePane,
  useActivity,
  usePaneState,
  useTitle,
  useUnsaved,
} from "../src";
import { dock, docks } from "../src/docks/feature";

afterEach(cleanup);

const work = definePane("work", {
  params: { id: Number },
  title: ({ id }) => `Work ${id}`,
  width: { min: 300, comfortable: 420 },
  Component: ({ params }) => <div data-testid={`work-${params.id}`}>Work {params.id}</div>,
});

const assistant = definePane("assistant", {
  params: {},
  title: () => "Assistant",
  width: { min: 240, comfortable: 320 },
  height: { min: 160, comfortable: 220 },
  Component: () => {
    const [count, setCount] = useState(0);
    const [draft, setDraft] = usePaneState("draft", "");
    const [dirty, setDirty] = useState(false);
    useTitle(count > 0 ? `Assistant (${count})` : "Assistant");
    useActivity(count > 0 ? "working" : "idle");
    useUnsaved(dirty ? "unsaved message" : false);
    return (
      <div>
        <PaneHeaderActions>
          <button type="button" onClick={() => setCount((c) => c + 1)}>
            Bump
          </button>
        </PaneHeaderActions>
        <span data-testid="assistant-count">{count}</span>
        <input
          aria-label="Draft"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setDirty(e.target.value.length > 0);
          }}
        />
      </div>
    );
  },
});

const inspector = definePane("inspector", {
  params: {},
  title: () => "Inspector",
  width: { min: 220, comfortable: 280 },
  Component: () => <div data-testid="inspector-body">Inspector body</div>,
});

function make(size = { width: 1200, height: 800 }) {
  return createJali({
    panes: [work, assistant, inspector],
    presets: [
      { id: "one", label: "One", layout: row(pane(work({ id: 1 }), { id: "w1" })) },
      {
        id: "two",
        label: "Two",
        layout: row(pane(work({ id: 1 }), { id: "w1" }), pane(work({ id: 2 }), { id: "w2" })),
      },
    ],
    features: [
      docks([
        dock("assistant", assistant({}), {
          at: "right",
          places: ["left", "right", "bottom", "float"],
        }),
        dock("inspector", inspector({}), {
          at: "right",
          places: ["left", "right", "bottom", "float"],
        }),
      ]),
    ],
    storage: memoryStorage(),
    size,
    moveFocus: false,
  });
}

function renderWorkspace(size = { width: 1200, height: 800 }) {
  const jali = make(size);
  const view = render(
    <JaliRoot jali={jali}>
      <JaliView />
    </JaliRoot>,
  );
  // jsdom measures clientWidth/clientHeight as 0 on mount; restore the test workspace size.
  act(() => {
    storeOf(jali).set({ area: size });
  });
  return { jali, ...view };
}

describe("React docks", () => {
  it("moves focus out of the desk when a dock becomes a modal sheet", () => {
    const { jali, container } = renderWorkspace();
    act(() => {
      jali.docks.open("assistant");
    });
    const pane = container.querySelector<HTMLElement>('section[data-pane="w1"]')!;
    act(() => pane.focus());
    expect(jali.get().view.focused).toBe("w1");
    act(() => storeOf(jali).set({ area: { width: 410, height: 700 } }));
    const sheet = screen.getByRole("dialog", { name: "Assistant" });
    expect(sheet.contains(document.activeElement)).toBe(true);
    // An `aside` may not be a dialog.
    expect(sheet.tagName).toBe("DIV");
    expect(jali.get().view.focused).toBe("assistant");
  });
  it("enters the sheet on an initial phone mount", () => {
    // jsdom has no layout. Keep the first browser measurement at phone size.
    const width = vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(390);
    const height = vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(720);
    try {
      const jali = make({ width: 390, height: 720 });
      jali.docks.open("assistant");
      render(<JaliRoot jali={jali} />);
      expect(
        screen.getByRole("dialog", { name: "Assistant" }).contains(document.activeElement),
      ).toBe(true);
    } finally {
      width.mockRestore();
      height.mockRestore();
    }
  });
  it("renders a complementary dock, supports pane hooks, and keeps local state across place moves", () => {
    const { jali, container } = renderWorkspace();

    expect(container.querySelector(".jali-dock")).toBeNull();

    act(() => {
      storeOf(jali).set({ area: { width: 1200, height: 800 } });
      jali.docks.open("assistant");
    });
    const assistant = container.querySelector<HTMLElement>('.jali-dock[data-pane="assistant"]')!;
    expect(assistant).not.toBeNull();
    expect(assistant.getAttribute("role")).toBe("complementary");
    expect(assistant.dataset.dock).toBe("right");

    // PaneHeaderActions, useTitle, useActivity all work inside a dock!
    fireEvent.click(screen.getByRole("button", { name: "Bump" }));
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");
    expect(assistant.getAttribute("aria-label")).toBe("Assistant (1)");
    expect(assistant.dataset.activity).toBe("working");

    // Moving right -> bottom -> float keeps local React state (count === 1) mounted!
    act(() => void jali.docks.move("assistant", "bottom"));
    expect(assistant.dataset.dock).toBe("bottom");
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");

    act(() => void jali.docks.move("assistant", "float"));
    expect(assistant.dataset.dock).toBe("float");
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");
  });

  it("resizes docked slots via keyboard on the APG separator and resets on double click", () => {
    const { jali } = renderWorkspace();
    act(() => {
      storeOf(jali).set({ area: { width: 1200, height: 800 } });
      jali.docks.open("assistant");
    });
    const sep = screen.getByRole("separator", { name: "Resize Assistant" });
    expect(sep.getAttribute("aria-orientation")).toBe("vertical");
    expect(sep.getAttribute("aria-valuenow")).toBe("320");

    // Right dock: ArrowLeft grows by 16px, Shift+ArrowLeft grows by 64px, Home sets min, double-click resets.
    fireEvent.keyDown(sep, { key: "ArrowLeft" });
    expect(jali.docks.get("assistant")?.size.width).toBe(336);
    fireEvent.keyDown(sep, { key: "ArrowLeft", shiftKey: true });
    expect(jali.docks.get("assistant")?.size.width).toBe(400);
    fireEvent.keyDown(sep, { key: "Home" });
    expect(jali.docks.get("assistant")?.size.width).toBe(240);
    fireEvent.doubleClick(sep);
    expect(jali.docks.get("assistant")?.size.width).toBe(320);
  });

  it("renders shared-edge tabs when two docks occupy the same edge and switches with click and arrows", () => {
    const { jali } = renderWorkspace();
    act(() => {
      jali.docks.open("assistant");
      jali.docks.open("inspector");
    });

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Assistant", "Inspector"]);
    expect(tabs[1]?.getAttribute("aria-selected")).toBe("true");

    fireEvent.click(tabs[0]!);
    expect(screen.getAllByRole("tab")[0]?.getAttribute("aria-selected")).toBe("true");
  });

  it("switches places from the dock header position menu and renders a phone sheet below phone.below", () => {
    const { jali, container } = renderWorkspace();
    act(() => {
      storeOf(jali).set({ area: { width: 1200, height: 800 } });
      jali.docks.open("assistant");
    });

    fireEvent.click(screen.getByRole("button", { name: "Dock position for Assistant" }));
    const menu = screen.getByRole("menu", { name: "Dock position" });
    expect(menu.className).toContain("jali-tab-menu");
    expect(menu.className).toContain("jali-tab-actions-menu");
    for (const item of screen.getAllByRole("menuitemradio")) {
      expect(item.className).toContain("jali-tab-menu-item");
    }
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Dock bottom/i }));
    expect(jali.docks.get("assistant")?.at).toBe("bottom");

    // Shrink to phone width -> renders as sheet with scrim; Escape closes it.
    act(() => {
      storeOf(jali).set({ area: { width: 420, height: 760 } });
    });
    const sheet = container.querySelector<HTMLElement>('.jali-dock[data-pane="assistant"]')!;
    expect(sheet.dataset.dock).toBe("sheet");
    expect(container.querySelector(".jali-dock-scrim")).not.toBeNull();

    fireEvent.keyDown(sheet, { key: "Escape" });
    expect(jali.docks.get("assistant")?.open).toBe(false);
  });

  it("visually hides inactive phone sheets when multiple docks are open below phone.below", () => {
    const { jali, container } = renderWorkspace();
    act(() => {
      jali.docks.open("assistant");
      jali.docks.open("inspector");
      storeOf(jali).set({ area: { width: 420, height: 760 } });
    });

    const assistantSheet = container.querySelector<HTMLElement>(
      '.jali-dock[data-pane="assistant"]',
    )!;
    const inspectorSheet = container.querySelector<HTMLElement>(
      '.jali-dock[data-pane="inspector"]',
    )!;
    expect(container.querySelector<HTMLElement>(".jali-dock-content")!.inert).toBe(true);
    expect(inspectorSheet.getAttribute("role")).toBe("dialog");
    // Inspector was opened last, so it is the active phone sheet and assistant is hidden visually.
    expect(inspectorSheet.style.display).not.toBe("none");
    expect(assistantSheet.style.display).toBe("none");

    // Switching to the assistant tab reveals assistant and hides inspector.
    const assistantTab = Array.from(
      inspectorSheet.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((btn) => btn.textContent === "Assistant")!;
    fireEvent.click(assistantTab);
    expect(assistantSheet.style.display).not.toBe("none");
    expect(inspectorSheet.style.display).toBe("none");
    act(() => {
      jali.docks.close("assistant");
    });
    expect(jali.get().view.focused).toBe("inspector");
    act(() => {
      jali.docks.close("inspector");
    });
    expect(container.querySelector<HTMLElement>(".jali-dock-content")!.inert).toBe(false);
  });

  it("mounts dock content in an imperative host element so pop-out DOM relocation preserves state and never throws", async () => {
    const pipRoot = document.createElement("div");
    document.body.append(pipRoot);
    let popped: string | undefined;
    let moved: HTMLElement | null = null;
    const listeners = new Set<() => void>();
    const win: FloatingWindow = {
      can: () => true,
      pane: () => popped,
      subscribe: (fn) => {
        listeners.add(fn);
        return () => void listeners.delete(fn);
      },
      target: () => null,
      async open(store, id) {
        const frame = store.dom.pane(id);
        moved = frame?.querySelector<HTMLElement>(".jali-pane-content > [data-jali-host]") ?? null;
        if (moved) pipRoot.append(moved);
        popped = id;
        listeners.forEach((fn) => fn());
        return true;
      },
      close(store) {
        const id = popped;
        popped = undefined;
        const frame = id ? store.dom.pane(id) : null;
        if (moved && frame) frame.querySelector(".jali-pane-content")?.append(moved);
        moved = null;
        listeners.forEach((fn) => fn());
      },
    };
    const popFeature: Feature = popOutFeature(win, { popOut: win });

    const jali = createJali({
      panes: [work, assistant],
      layout: row(pane(work({ id: 1 })), pane(work({ id: 2 }))),
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      features: [
        docks([
          dock("assistant", assistant({}), { at: "right", places: ["right", "float", "out"] }),
        ]),
        popFeature,
      ],
    });
    const { container } = render(
      <JaliRoot jali={jali}>
        <JaliView />
      </JaliRoot>,
    );
    act(() => {
      storeOf(jali).set({ area: { width: 1200, height: 800 } });
      jali.docks.open("assistant");
    });
    fireEvent.click(screen.getByRole("button", { name: "Bump" }));
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");

    const content = container.querySelector<HTMLElement>(
      '.jali-dock[data-pane="assistant"] .jali-pane-content',
    )!;
    const hostEl = content.querySelector<HTMLElement>("[data-jali-host]")!;
    expect(hostEl).not.toBeNull();

    // Popping out moves [data-jali-host] into pipRoot and toggles `out` without throwing NotFoundError.
    await act(async () => {
      expect(jali.docks.move("assistant", "out").ok).toBe(true);
      await Promise.resolve();
    });
    expect(pipRoot.contains(hostEl)).toBe(true);
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");
    expect(jali.docks.get("assistant")?.place).toBe("out");

    // Closing the PiP window moves [data-jali-host] back and returns the dock to its edge with state intact.
    act(() => win.close(storeOf(jali)));
    expect(content.contains(hostEl)).toBe(true);
    expect(jali.docks.get("assistant")?.place).toBe("right");
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");

    await act(async () => {
      jali.docks.move("assistant", "out");
      await Promise.resolve();
    });
    act(() => {
      jali.docks.open("assistant");
    });
    expect(win.pane(storeOf(jali))).toBeUndefined();
    expect(content.contains(hostEl)).toBe(true);
    pipRoot.remove();
  });

  it("checks the chosen edge and explains tight edges in the position menu when forced to float", () => {
    const { jali } = renderWorkspace();
    // Preset "two" needs 606px + 240px dock + 6px gap = 852px; at 760px side docks float while bottom fits.
    act(() => {
      jali.actions.preset("two");
      storeOf(jali).set({ area: { width: 760, height: 800 } });
      jali.docks.open("assistant");
    });
    expect(jali.docks.get("assistant")).toMatchObject({ at: "right", place: "float" });

    fireEvent.click(screen.getByRole("button", { name: "Dock position for Assistant" }));
    const rightItem = screen.getByRole("menuitemradio", { name: /Dock right/i });
    const floatItem = screen.getByRole("menuitemradio", { name: /^Float$/i });
    const bottomItem = screen.getByRole("menuitemradio", { name: /^Dock bottom$/i });
    expect(rightItem.getAttribute("aria-checked")).toBe("true");
    expect(rightItem.textContent).toContain("Floats");
    expect(floatItem.getAttribute("aria-checked")).toBe("false");
    expect(bottomItem.textContent).not.toContain("Floats");
    expect(screen.getByRole("menu", { name: "Dock position" }).textContent).toContain(
      "Not enough room to dock there without folding panes",
    );
    // A menu holds only items, groups and separators: the note is each tight item's description, not a child to read.
    const foot = document.getElementById(rightItem.getAttribute("aria-describedby") ?? "");
    expect(foot?.textContent).toContain("Not enough room to dock there without folding panes");
    expect(foot?.getAttribute("aria-hidden")).toBe("true");
    expect(bottomItem.hasAttribute("aria-describedby")).toBe(false);
  });

  it("renders shared tabs on a floating dock when two open docks cannot fit on edges (#123)", () => {
    const { jali, container } = renderWorkspace();
    act(() => {
      jali.actions.preset("two");
      storeOf(jali).set({ area: { width: 760, height: 800 } });
      jali.docks.open("assistant");
      jali.docks.open("inspector");
    });

    const inspectorEl = container.querySelector<HTMLElement>('.jali-dock[data-pane="inspector"]')!;
    const assistantEl = container.querySelector<HTMLElement>('.jali-dock[data-pane="assistant"]')!;
    expect(inspectorEl.dataset.dock).toBe("float");
    expect(inspectorEl.style.display).not.toBe("none");
    expect(assistantEl.dataset.dock).toBe("float");
    expect(assistantEl.style.display).toBe("none");

    const tabs = Array.from(inspectorEl.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.map((t) => t.textContent)).toEqual(["Assistant", "Inspector"]);
    fireEvent.click(tabs[0]!);

    expect(assistantEl.style.display).not.toBe("none");
    expect(inspectorEl.style.display).toBe("none");
  });

  it("keeps docks visible and uncovered when a layout pane is maximised, at desktop and phone widths (#125)", () => {
    const { jali, container } = renderWorkspace();
    act(() => {
      jali.actions.preset("two");
      storeOf(jali).set({ area: { width: 1200, height: 800 } });
      jali.actions.toggleZoom("w1");
      jali.docks.open("assistant");
    });

    const dockEl = container.querySelector<HTMLElement>('.jali-dock[data-pane="assistant"]')!;
    expect(dockEl.dataset.covered).toBeUndefined();
    expect(dockEl.inert).toBe(false);
    expect(dockEl.dataset.focused).toBe("true");
    expect(jali.get().view.zoomed).toBe("w1");

    // Clicking the maximised layout pane and then clicking back into the dock must not maximise the dock (#125).
    const w1El = container.querySelector<HTMLElement>('section[data-pane="w1"]')!;
    fireEvent.pointerDown(w1El);
    expect(jali.get().view.focused).toBe("w1");
    expect(jali.get().view.zoomed).toBe("w1");

    fireEvent.pointerDown(dockEl.querySelector('input[aria-label="Draft"]')!);
    expect(jali.get().view.focused).toBe("assistant");
    expect(jali.get().view.zoomed).toBe("w1");
    expect(dockEl.dataset.zoomed).toBeUndefined();
    expect(w1El.dataset.covered).toBeUndefined();

    // Narrowing to a phone keeps the sheet uncovered and interactive even while w1 stays zoomed in state.
    act(() => {
      storeOf(jali).set({ area: { width: 390, height: 640 } });
    });
    expect(dockEl.dataset.dock).toBe("sheet");
    expect(dockEl.dataset.covered).toBeUndefined();
    expect(dockEl.inert).toBe(false);

    // Back at desktop: maximising assistant covers inspector, and opening inspector restores assistant.
    act(() => {
      storeOf(jali).set({ area: { width: 1200, height: 800 } });
      jali.actions.toggleZoom("assistant");
    });
    expect(jali.get().view.zoomed).toBe("assistant");
    act(() => {
      jali.docks.open("inspector");
    });
    expect(jali.get().view.zoomed).toBeUndefined();
    const inspectorEl = container.querySelector<HTMLElement>('.jali-dock[data-pane="inspector"]')!;
    expect(inspectorEl.dataset.covered).toBeUndefined();
    expect(inspectorEl.inert).toBe(false);

    // Phone round trip with a maximised dock keeps the layout pane unfocused under the sheet and returns dock zoomed.
    act(() => {
      jali.actions.toggleZoom("assistant");
      storeOf(jali).set({ area: { width: 390, height: 800 } });
    });
    expect(w1El.dataset.focused).toBeUndefined();
    // Moving focus to another dock on phone transfers zoom so widening never leaves the focused dock covered.
    act(() => {
      storeOf(jali).actions.focusPane("inspector");
      storeOf(jali).set({ area: { width: 1200, height: 800 } });
    });
    expect(jali.get().view.zoomed).toBe("inspector");
    expect(inspectorEl.dataset.zoomed).toBe("true");
    expect(inspectorEl.dataset.covered).toBeUndefined();
    expect(inspectorEl.inert).toBe(false);
  });

  it("wraps a curated page (Rail, Header, PageTabs, Panes) inside the dock frame and covers it when a dock maximises (Phase 1)", () => {
    const Icon = () => <svg aria-hidden />;
    const page = definePage({
      id: "review",
      name: "Review",
      itemNoun: "item",
      roles: [
        { id: "overview", label: "Overview", priority: "primary", icon: Icon },
        { id: "details", label: "Details", priority: "supporting", icon: Icon },
      ],
      home: "overview",
      firstItem: 1,
      chrome: { width: 272, height: 100 },
      Rail: ({ item }) => <nav data-testid="page-rail">Rail {item}</nav>,
      Header: ({ item }) => <header data-testid="page-header">Header {item}</header>,
      build: (id: number) =>
        row(
          pane(work({ id }), { id: "overview", role: "overview" }),
          pane(work({ id: id + 10 }), { id: "details", role: "details" }),
        ),
      bind: (id: number) => ({ overview: work({ id }), details: work({ id: id + 10 }) }),
    });

    const jali = createJali({
      panes: [work, assistant, inspector],
      page,
      features: [
        docks([
          dock("assistant", assistant({}), {
            at: "right",
            places: ["left", "right", "bottom", "float"],
          }),
          dock("inspector", inspector({}), {
            at: "bottom",
            places: ["bottom", "float"],
          }),
        ]),
      ],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });

    const { container } = render(
      <JaliRoot jali={jali}>
        <JaliView />
      </JaliRoot>,
    );

    act(() => {
      storeOf(jali).measurePage({ width: 1200, height: 800 });
      storeOf(jali).set({ area: { width: 600, height: 680 } });
      jali.docks.open("assistant");
      jali.docks.open("inspector");
    });

    // Docks sit as siblings of `.jali-dock-content` (which holds Rail, Header, PageTabs and Panes), NOT inside `<Panes>`.
    const frame = container.querySelector<HTMLElement>(".jali-dock-frame")!;
    const content = container.querySelector<HTMLElement>(".jali-dock-content")!;
    const dockEl = container.querySelector<HTMLElement>('.jali-dock[data-pane="assistant"]')!;
    expect(frame).not.toBeNull();
    expect(content.contains(screen.getByTestId("page-rail"))).toBe(true);
    expect(content.contains(screen.getByTestId("page-header"))).toBe(true);
    expect(content.contains(container.querySelector(".jali-page-tabs"))).toBe(true);
    expect(content.contains(dockEl)).toBe(false);
    expect(frame.contains(dockEl)).toBe(true);

    // Content shrinks by inset (6) + dock size + gap (6) on each occupied edge: right = 6 + 320 + 6 = 332, bottom = 6 + 240 + 6 = 252.
    expect(content.style.right).toBe("332px");
    expect(content.style.bottom).toBe("252px");
    expect(content.style.left).toBe("0px");
    expect(content.style.top).toBe("0px");

    // Side dock runs the sheet's full height (800px), owning the bottom-right corner.
    expect(dockEl.style.height).toBe("800px");

    // Maximising a dock covers and makes the entire curated page (Rail, Header, Tabs, Panes) inert.
    act(() => void jali.actions.toggleZoom("assistant"));
    expect(content.dataset.covered).toBe("true");
    expect(content.inert).toBe(true);
    expect(dockEl.style.width).toBe("1200px");
    expect(dockEl.style.height).toBe("800px");

    // Restoring un-covers the curated page.
    act(() => void jali.actions.toggleZoom("assistant"));
    expect(content.dataset.covered).toBeUndefined();
    expect(content.inert).toBe(false);
  });

  it("renders no dock frame wrapper when docks() is not enabled (0 overhead for layout-only apps)", () => {
    const jali = createJali({
      panes: [work],
      layout: row(pane(work({ id: 1 }), { id: "w1" })),
      storage: memoryStorage(),
      size: { width: 1000, height: 700 },
      moveFocus: false,
    });
    const { container } = render(
      <JaliRoot jali={jali}>
        <JaliView />
      </JaliRoot>,
    );
    expect(container.querySelector(".jali-dock-frame")).toBeNull();
    expect(container.querySelector(".jali-dock-content")).toBeNull();
  });

  it("marks a maximised dock's Restore button as on, with its icons hidden from the name", () => {
    const { jali } = renderWorkspace();
    act(() => void jali.docks.open("assistant"));
    const assistant = () =>
      document.querySelector<HTMLElement>('.jali-dock[data-pane="assistant"]')!;
    const zoom = () => assistant().querySelector<HTMLElement>('[data-action="zoom"]')!;
    expect(zoom().getAttribute("aria-pressed")).toBe("false");
    act(() => void jali.actions.toggleZoom("assistant"));
    expect(assistant().classList.contains("is-zoomed")).toBe(true);
    expect(zoom().getAttribute("aria-pressed")).toBe("true");
    const icons = assistant().querySelectorAll(".jali-pane-actions svg");
    expect(icons.length).toBeGreaterThan(2);
    for (const svg of icons) expect(svg.getAttribute("aria-hidden")).toBe("true");
  });
});
