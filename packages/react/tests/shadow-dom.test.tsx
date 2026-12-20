/**
 * Shadow DOM integration tests for `@jali/react`: mounting `<JaliRoot>` inside `host.attachShadow({ mode: "open" })`,
 * pane rendering and focus tracking, F6 / keyboard shortcuts (`scope: "page"` and `scope: "local"`), `Mod+K` command
 * palette rendering inside the shadow root (never `document.body`), modal dialog focus trapping and Escape restoration,
 * context menus (`Menu`) with arrow/Enter/Escape handling, `aria-labelledby` heading resolution (`useHeadingLabel`),
 * and in-place rename (`startRename` / blur / Escape).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { createJali, memoryLocation, memoryStorage, pane, row, tabs } from "@jali/core";
import { activeElementOf, storeOf } from "@jali/core/adapter";
import type { JaliOptions, LayoutInput, Rename } from "@jali/core";
import { JaliRoot, definePane } from "@jali/react";
import { defaultFeatures, rename, urlSync } from "./features";

let hosts: HTMLElement[] = [];

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  for (const [prop, px] of [
    ["clientWidth", 1200],
    ["clientHeight", 600],
  ] as const)
    Object.defineProperty(HTMLElement.prototype, prop, {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains("jali-layout") ? px : 0;
      },
    });
});

afterEach(() => {
  cleanup();
  for (const h of hosts) h.remove();
  hosts = [];
  vi.restoreAllMocks();
});

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => (
    <div>
      <p>note body {params.id}</p>
      <button type="button">Action {params.id}</button>
    </div>
  ),
});

function mountInShadow(ui: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const shadow = host.attachShadow({ mode: "open" });
  const container = document.createElement("div");
  shadow.append(container);
  const view = render(ui, { container });
  return { host, shadow, ...view };
}

const make = (layout: LayoutInput, options: Partial<JaliOptions> = {}, renameOpts?: Rename) =>
  createJali({
    panes: [note],
    layout,
    features: [
      ...defaultFeatures(),
      urlSync({ location: memoryLocation() }),
      ...(renameOpts ? [rename(renameOpts)] : []),
    ],
    storage: memoryStorage(),
    size: { width: 1200, height: 600 },
    moveFocus: false,
    ...options,
  });

const modKey = (jali: ReturnType<typeof make>) =>
  jali.keymap.platform === "mac" ? { metaKey: true } : { ctrlKey: true };

/** Dispatch a composed keydown as a browser sends for user keyboard input inside a shadow tree. */
function pressKey(target: EventTarget, init: KeyboardEventInit & { code?: string }) {
  const e = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  act(() => {
    target.dispatchEvent(e);
  });
  return e;
}

describe("Shadow DOM: pane rendering and focus tracking", () => {
  it("respects editor shortcuts and moves DOM focus out of nested shadow content on F6", () => {
    const jali = make(row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })), {
      moveFocus: true,
    });
    const { container } = mountInShadow(<JaliRoot jali={jali} />);
    const host = document.createElement("div");
    host.dataset.paneKeys = "content";
    within(container).getByText("note body 1").append(host);
    const editor = document.createElement("input");
    host.attachShadow({ mode: "open" }).append(editor);
    act(() => editor.focus());
    pressKey(editor, { key: "k", code: "KeyK", ...modKey(jali) });
    expect(storeOf(jali).get().paletteOpen).toBe(false);
    editor.addEventListener("keydown", (e) => e.stopPropagation());
    pressKey(editor, { key: "F6" });
    expect(jali.get().view.focused).toBe("b");
    expect(storeOf(jali).dom.pane("b")?.contains(activeElementOf(container))).toBe(true);
  });

  it("renders panes inside the open ShadowRoot and tracks focus without leaking to light DOM", () => {
    const jali = make(row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })));
    const { shadow, container } = mountInShadow(<JaliRoot jali={jali} />);

    // Panes live inside the shadow tree, not document.body's light DOM.
    expect(document.body.querySelector("section[data-pane]")).toBeNull();
    const panes = shadow.querySelectorAll("section[data-pane]");
    expect(panes).toHaveLength(2);

    const store = storeOf(jali);
    const paneA = store.dom.pane("a");
    const paneB = store.dom.pane("b");
    expect(paneA).not.toBeNull();
    expect(paneB).not.toBeNull();
    expect(shadow.contains(paneA)).toBe(true);
    expect(shadow.contains(paneB)).toBe(true);

    const btnB = within(container).getByRole("button", { name: "Action 2" });
    act(() => {
      btnB.focus();
      fireEvent.focusIn(btnB);
    });
    expect(activeElementOf(shadow)).toBe(btnB);
    expect(jali.get().view.focused).toBe("b");

    const btnA = within(container).getByRole("button", { name: "Action 1" });
    act(() => {
      btnA.focus();
      fireEvent.focusIn(btnA);
    });
    expect(activeElementOf(shadow)).toBe(btnA);
    expect(jali.get().view.focused).toBe("a");
  });
});

describe("Shadow DOM: keyboard commands, palette portal, dialog focus trap, and Escape", () => {
  it('handles F6 and Mod+K inside the shadow root (scope: "page"), traps focus in the palette, and restores focus on Escape', async () => {
    const jali = make(row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })), {
      keyboard: { scope: "page" },
    });
    const { shadow, container } = mountInShadow(<JaliRoot jali={jali} />);

    const btnA = within(container).getByRole("button", { name: "Action 1" });
    act(() => {
      btnA.focus();
    });
    expect(jali.get().view.focused).toBe("a");

    // F6 cycles focus to pane b inside the shadow tree
    pressKey(btnA, { key: "F6" });
    expect(jali.get().view.focused).toBe("b");

    // Mod+K opens the command palette inside the shadow root (NOT document.body)
    const btnB = within(container).getByRole("button", { name: "Action 2" });
    act(() => {
      btnB.focus();
    });
    pressKey(btnB, { key: "k", code: "KeyK", ...modKey(jali) });

    const dialog = shadow.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(shadow.contains(dialog)).toBe(true);
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();

    // Flush microtasks so ModalDialog initial focus settles
    await act(async () => {});
    const activeInDialog = activeElementOf(shadow) as HTMLElement | null;
    expect(activeInDialog).not.toBeNull();
    expect(dialog!.contains(activeInDialog)).toBe(true);

    // Focus trapping: Tab / Shift+Tab + focusout stays inside the dialog inside the shadow root
    fireEvent.keyDown(activeInDialog!, { key: "Tab" });
    act(() => (activeElementOf(shadow) as HTMLElement | null)?.blur());
    await act(async () => {});
    expect(dialog!.contains(activeElementOf(shadow))).toBe(true);

    fireEvent.keyDown(activeElementOf(shadow)!, { key: "Tab", shiftKey: true });
    act(() => (activeElementOf(shadow) as HTMLElement | null)?.blur());
    await act(async () => {});
    expect(dialog!.contains(activeElementOf(shadow))).toBe(true);

    // Escape closes the palette and restores focus back to btnB inside the shadow root
    fireEvent.keyDown(activeElementOf(shadow)!, { key: "Escape" });
    expect(shadow.querySelector('[role="dialog"]')).toBeNull();
    expect(activeElementOf(shadow)).toBe(btnB);
  });

  it('isolates scope: "local" keyboard commands to the shadow root', () => {
    const jali = make(row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })), {
      keyboard: { scope: "local" },
    });
    const { container } = mountInShadow(<JaliRoot jali={jali} />);

    const outsideBtn = document.createElement("button");
    document.body.append(outsideBtn);
    hosts.push(outsideBtn);

    const before = jali.get().view.focused;
    // Key outside the shadow root must be ignored by the local shadow workspace
    pressKey(outsideBtn, { key: "F6" });
    expect(jali.get().view.focused).toBe(before);

    // Key inside the shadow root moves focus
    const btnA = within(container).getByRole("button", { name: "Action 1" });
    act(() => {
      btnA.focus();
    });
    pressKey(btnA, { key: "F6" });
    expect(jali.get().view.focused).not.toBe(before);
  });
});

describe("Shadow DOM: context menu (Menu)", () => {
  it("opens inside the shadow root, navigates with arrows, runs on Enter, and restores focus on Escape", () => {
    const ran = vi.fn();
    const jali = make(
      row(
        tabs(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })),
        pane(note({ id: 3 }), { id: "c" }),
      ),
      {
        tabMenu: () => [{ id: "custom-act", title: "Custom action", run: ran }],
      },
    );
    const { shadow, container } = mountInShadow(<JaliRoot jali={jali} />);

    const tabA = within(container).getByRole("tab", { name: "Note 1" });
    act(() => {
      tabA.focus();
    });

    // Open tab context menu from keyboard (Shift+F10)
    fireEvent.keyDown(tabA, { key: "F10", shiftKey: true });

    const menu = shadow.querySelector<HTMLElement>('[role="menu"]');
    expect(menu).not.toBeNull();
    expect(shadow.contains(menu)).toBe(true);
    expect(document.body.querySelector('[role="menu"]')).toBeNull();

    // First item focused inside the shadow root
    expect(activeElementOf(shadow)?.getAttribute("data-menu-item")).toBe("close");

    // ArrowDown moves to the next item inside the shadow root
    fireEvent.keyDown(activeElementOf(shadow)!, { key: "ArrowDown" });
    expect(activeElementOf(shadow)?.getAttribute("data-menu-item")).toBe("close-others");

    // ArrowUp moves back to first item
    fireEvent.keyDown(activeElementOf(shadow)!, { key: "ArrowUp" });
    expect(activeElementOf(shadow)?.getAttribute("data-menu-item")).toBe("close");

    // Escape closes the menu and restores focus back to the tab inside the shadow root
    fireEvent.keyDown(activeElementOf(shadow)!, { key: "Escape" });
    expect(shadow.querySelector('[role="menu"]')).toBeNull();
    expect(activeElementOf(shadow)).toBe(tabA);

    // Reopen and navigate to End (custom item) then press Enter to activate
    fireEvent.keyDown(tabA, { key: "F10", shiftKey: true });
    expect(shadow.querySelector('[role="menu"]')).not.toBeNull();
    fireEvent.keyDown(activeElementOf(shadow)!, { key: "End" });
    expect(activeElementOf(shadow)?.textContent).toContain("Custom action");
    fireEvent.keyDown(activeElementOf(shadow)!, { key: "Enter" });
    expect(ran).toHaveBeenCalledTimes(1);
    expect(shadow.querySelector('[role="menu"]')).toBeNull();

    // Pointer press inside menu keeps it open; pointer press outside closes it
    fireEvent.keyDown(tabA, { key: "F10", shiftKey: true });
    const reopened = shadow.querySelector<HTMLElement>('[role="menu"]')!;
    act(() => {
      reopened.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    });
    expect(shadow.querySelector('[role="menu"]')).not.toBeNull();
    act(() => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    });
    expect(shadow.querySelector('[role="menu"]')).toBeNull();
  });
});

describe("Shadow DOM: aria-labelledby heading resolution (useHeadingLabel)", () => {
  it("resolves heading text inside the shadow root and tracks live mutations", async () => {
    const jali = make(row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })));
    const { shadow, container } = mountInShadow(
      <>
        <h2 id="shadow-heading">Shadow Workspace</h2>
        <JaliRoot jali={jali} aria-labelledby="shadow-heading" />
      </>,
    );

    // Light DOM document.getElementById cannot see inside the shadow root
    expect(document.getElementById("shadow-heading")).toBeNull();
    expect(shadow.getElementById("shadow-heading")).not.toBeNull();

    // Pane landmark carries the resolved shadow heading name
    const paneA = within(container).getByRole("region", { name: /Note 1.*Shadow Workspace/ });
    expect(paneA).toBeTruthy();

    // Mutating the heading text inside the shadow root updates the landmark name via MutationObserver
    await act(async () => {
      shadow.getElementById("shadow-heading")!.textContent = "Updated Shadow Title";
      await Promise.resolve();
    });
    expect(
      within(container).getByRole("region", { name: /Note 1.*Updated Shadow Title/ }),
    ).toBeTruthy();
  });
});

describe("Shadow DOM: rename (startRename / blur / Escape)", () => {
  it("opens the rename field inside the shadow root, cancels on Escape with focus restoration, and commits on blur", async () => {
    const saved: string[] = [];
    const jali = make(
      row(
        tabs(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })),
        pane(note({ id: 3 }), { id: "c" }),
      ),
      {},
      { run: (_pane, text) => void saved.push(text) },
    );

    const rafs: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafs.push(cb);
      return rafs.length;
    });

    const { shadow, container } = mountInShadow(<JaliRoot jali={jali} />);

    // 1. startRename + Escape cancels without saving and restores focus to the tab inside shadow root
    act(() => void jali.actions.startRename("a"));
    const inputEsc = within(container).getByRole<HTMLInputElement>("textbox");
    expect(shadow.contains(inputEsc)).toBe(true);
    expect(inputEsc.value).toBe("Note 1");

    fireEvent.change(inputEsc, { target: { value: "Discarded" } });
    act(() => void fireEvent.keyDown(inputEsc, { key: "Escape" }));
    expect(saved).toEqual([]);
    expect(within(container).queryByRole("textbox")).toBeNull();

    // Flush rAF focus restoration from rename-session.ts
    act(() => {
      for (const cb of rafs.splice(0)) cb(0);
    });
    expect(activeElementOf(shadow)).toBe(within(container).getByRole("tab", { name: "Note 1" }));

    // 2. startRename + blur commits the new name
    act(() => void jali.actions.startRename("a"));
    const inputBlur = within(container).getByRole<HTMLInputElement>("textbox");
    expect(shadow.contains(inputBlur)).toBe(true);
    fireEvent.change(inputBlur, { target: { value: "Renamed In Shadow" } });
    await act(async () => void fireEvent.blur(inputBlur));
    expect(saved).toEqual(["Renamed In Shadow"]);
    expect(within(container).queryByRole("textbox")).toBeNull();
  });
});
