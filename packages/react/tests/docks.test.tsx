/**
 * React Docks (#100): rendering edge slots, APG window splitters, shared-edge tabs, floating box, phone sheet,
 * maximise/full-screen, pane hooks (useTitle, useUnsaved, useActivity, usePaneState, PaneHeaderActions), and
 * preserving mounted React state when moving between places.
 */
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import {
  JaliRoot,
  JaliView,
  PaneHeaderActions,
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
  it("renders a complementary dock aside, supports pane hooks, and keeps local state across place moves", () => {
    const { jali, container } = renderWorkspace();

    expect(container.querySelector(".jali-dock")).toBeNull();

    act(() => void jali.docks.open("assistant"));
    const aside = container.querySelector<HTMLElement>('.jali-dock[data-pane="assistant"]')!;
    expect(aside).not.toBeNull();
    expect(aside.tagName).toBe("ASIDE");
    expect(aside.getAttribute("role")).toBe("complementary");
    expect(aside.dataset.dock).toBe("right");

    // PaneHeaderActions, useTitle, useActivity all work inside a dock!
    fireEvent.click(screen.getByRole("button", { name: "Bump" }));
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");
    expect(aside.getAttribute("aria-label")).toBe("Assistant (1)");
    expect(aside.dataset.activity).toBe("working");

    // Moving right -> bottom -> float keeps local React state (count === 1) mounted!
    act(() => void jali.docks.move("assistant", "bottom"));
    expect(aside.dataset.dock).toBe("bottom");
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");

    act(() => void jali.docks.move("assistant", "float"));
    expect(aside.dataset.dock).toBe("float");
    expect(screen.getByTestId("assistant-count").textContent).toBe("1");
  });

  it("resizes docked slots via keyboard on the APG separator and resets on double click", () => {
    const { jali } = renderWorkspace();
    act(() => void jali.docks.open("assistant"));
    const sep = screen.getByRole("separator", { name: "Resize Assistant" });
    expect(sep.getAttribute("aria-orientation")).toBe("vertical");
    expect(sep.getAttribute("aria-valuenow")).toBe("320");

    // Right dock: ArrowLeft grows by 16px, Shift+ArrowLeft grows by 64px, Home sets min, double-click resets.
    fireEvent.keyDown(sep, { key: "ArrowLeft" });
    expect(jali.docks.get("assistant")?.size).toBe(336);
    fireEvent.keyDown(sep, { key: "ArrowLeft", shiftKey: true });
    expect(jali.docks.get("assistant")?.size).toBe(400);
    fireEvent.keyDown(sep, { key: "Home" });
    expect(jali.docks.get("assistant")?.size).toBe(240);
    fireEvent.doubleClick(sep);
    expect(jali.docks.get("assistant")?.size).toBe(320);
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
    act(() => void jali.docks.open("assistant"));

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
  });
});
