import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type PaneOf } from "jali-layout";
import {
  defineWorkspaceElement,
  mountWorkspace,
  type JaliWorkspaceElement,
} from "jali-layout/vanilla";

const note = {
  kind: "note",
  params: { id: Number },
  title: ({ id }: { id: number }) => `Note ${id}`,
  width: { min: 280 },
};

const noteRef = (id: number) => ({ kind: "note", params: { id } });

function makeJali(ids = [1, 2, 3], width = 1200) {
  return createJali({
    panes: [note],
    layout: row(...ids.map((id) => pane(noteRef(id), { id: `note-${id}` }))),
    storage: memoryStorage(),
    size: { width, height: 600 },
    inset: 0,
  });
}

function renderNote(p: PaneOf) {
  const article = document.createElement("article");
  const heading = document.createElement("h2");
  heading.textContent = p.title;
  const input = document.createElement("textarea");
  input.setAttribute("aria-label", p.title);
  article.append(heading, input);
  return article;
}

const cleanupFns: Array<() => void> = [];

afterEach(() => {
  while (cleanupFns.length) cleanupFns.pop()!();
  document.body.replaceChildren();
});

describe("jali-layout/vanilla custom element", () => {
  it("registers <jali-workspace> idempotently and supports custom tag names", () => {
    const first = defineWorkspaceElement();
    const second = defineWorkspaceElement();
    expect(first).toBeDefined();
    expect(second).toBe(first);
    expect(customElements.get("jali-workspace")).toBe(first);

    const custom = defineWorkspaceElement("field-notes-workspace");
    expect(custom).toBeDefined();
    expect(custom).not.toBe(first);
    expect(customElements.get("field-notes-workspace")).toBe(custom);
    expect(defineWorkspaceElement("field-notes-workspace")).toBe(custom);
  });

  it("mounts panes and toolbar buttons, supports arrow switching and pane focus", () => {
    defineWorkspaceElement();
    const jali = makeJali();
    cleanupFns.push(() => jali.destroy());

    const el = document.createElement("jali-workspace") as JaliWorkspaceElement;
    el.jali = jali;
    el.renderPane = renderNote;
    document.body.append(el);

    const toolbar = el.querySelector<HTMLElement>('[data-jali-part="tools"]')!;
    const desk = el.querySelector<HTMLElement>('[data-jali-part="desk"]')!;
    expect(toolbar.className).toBe("jali-vanilla-tools");
    expect(toolbar.getAttribute("role")).toBe("toolbar");
    expect(toolbar.getAttribute("aria-label")).toBe("Workspace panes");
    expect(desk.className).toBe("jali-vanilla-desk");

    const buttons = [...toolbar.querySelectorAll("button")];
    const sections = [...desk.querySelectorAll("section")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Note 1", "Note 2", "Note 3"]);
    expect(sections.map((s) => s.getAttribute("aria-label"))).toEqual([
      "Note 1",
      "Note 2",
      "Note 3",
    ]);
    expect(buttons[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(buttons[0]!.tabIndex).toBe(0);
    expect(buttons[1]!.tabIndex).toBe(-1);

    // ArrowRight moves focus to Note 2 and focuses its toolbar button.
    buttons[0]!.focus();
    toolbar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(jali.get().view.focused).toBe("note-2");
    expect(document.activeElement).toBe(buttons[1]);
    expect(buttons[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(sections[1]!.hasAttribute("data-active")).toBe(true);

    // ArrowLeft wraps back to Note 1, then again to Note 3.
    toolbar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(jali.get().view.focused).toBe("note-1");
    toolbar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(jali.get().view.focused).toBe("note-3");
    expect(document.activeElement).toBe(buttons[2]);

    // Clicking a toolbar button activates and focuses its section.
    buttons[0]!.click();
    expect(jali.get().view.focused).toBe("note-1");
    expect(document.activeElement).toBe(sections[0]);

    // Focusing inside a pane updates the active pane.
    sections[2]!.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(jali.get().view.focused).toBe("note-3");
  });

  it("upgrades properties assigned before defineWorkspaceElement is called", () => {
    const tag = "pre-upgrade-workspace";
    const el = document.createElement(tag) as JaliWorkspaceElement;
    document.body.append(el);

    const jali = makeJali([1, 2]);
    cleanupFns.push(() => jali.destroy());
    const render = vi.fn(renderNote);
    el.jali = jali;
    el.renderPane = render;
    el.toolbarLabel = "Upgraded notes";

    defineWorkspaceElement(tag);

    expect(el.querySelectorAll("section")).toHaveLength(2);
    expect(el.querySelector('[role="toolbar"]')?.getAttribute("aria-label")).toBe("Upgraded notes");
    // Mounted once (each of the two panes rendered once).
    expect(render).toHaveBeenCalledTimes(2);
  });

  it("cleanly swaps jali or renderPane and tears down when cleared to null", () => {
    defineWorkspaceElement();
    const first = makeJali([1, 2]);
    const second = makeJali([10, 11, 12]);
    cleanupFns.push(
      () => first.destroy(),
      () => second.destroy(),
    );

    const el = document.createElement("jali-workspace") as JaliWorkspaceElement;
    document.body.append(el);
    el.jali = first;
    el.renderPane = renderNote;

    expect([...el.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Note 1",
      "Note 2",
    ]);

    // Reassigning jali unmounts the previous instance and mounts the new one.
    el.jali = second;
    expect([...el.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Note 10",
      "Note 11",
      "Note 12",
    ]);

    // Actions on the unmounted first instance no longer mutate this element.
    first.actions.openBeside("note-1", noteRef(99));
    expect([...el.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Note 10",
      "Note 11",
      "Note 12",
    ]);

    // Reassigning renderPane remounts panes with the new renderer.
    el.renderPane = (p) => {
      const div = document.createElement("div");
      div.dataset.custom = p.id;
      div.textContent = `Custom ${p.title}`;
      return div;
    };
    expect(el.querySelectorAll('[data-custom^="note-"]')).toHaveLength(3);
    expect(el.querySelector('[data-custom="note-10"]')?.textContent).toBe("Custom Note 10");

    // Setting jali to null tears down cleanly.
    el.jali = null;
    expect(el.querySelectorAll("button")).toHaveLength(0);
    expect(el.querySelectorAll("section")).toHaveLength(0);

    // Re-attaching jali and clearing renderPane also tears down cleanly.
    el.jali = second;
    expect(el.querySelectorAll("section")).toHaveLength(3);
    el.renderPane = null;
    expect(el.querySelectorAll("section")).toHaveLength(0);
    expect(el.querySelectorAll("button")).toHaveLength(0);
  });

  it("cleans up on disconnect and remounts cleanly on reconnect", () => {
    defineWorkspaceElement();
    const jali = makeJali([1, 2]);
    cleanupFns.push(() => jali.destroy());

    const el = document.createElement("jali-workspace") as JaliWorkspaceElement;
    el.setAttribute("toolbar-label", "Drafts");
    el.jali = jali;
    el.renderPane = renderNote;
    document.body.append(el);

    expect(el.querySelectorAll("section")).toHaveLength(2);
    expect(el.querySelectorAll("button")).toHaveLength(2);

    // Disconnect tears down DOM and listeners.
    el.remove();
    expect(el.childElementCount).toBe(0);
    jali.actions.openBeside("note-1", noteRef(3));
    expect(el.childElementCount).toBe(0);

    // Reconnect remounts with current workspace state and preserved toolbar-label.
    document.body.append(el);
    expect(el.querySelector('[role="toolbar"]')?.getAttribute("aria-label")).toBe("Drafts");
    expect([...el.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Note 1",
      "Note 3",
      "Note 2",
    ]);
    expect(el.querySelectorAll("section")).toHaveLength(3);
  });

  it("syncs toolbar-label attribute and toolbarLabel property to aria-label", () => {
    defineWorkspaceElement();
    const el = document.createElement("jali-workspace") as JaliWorkspaceElement;
    el.setAttribute("toolbar-label", "Choose a note");
    document.body.append(el);

    const toolbar = el.querySelector<HTMLElement>('[role="toolbar"]')!;
    expect(el.toolbarLabel).toBe("Choose a note");
    expect(toolbar.getAttribute("aria-label")).toBe("Choose a note");

    el.setAttribute("toolbar-label", "Open panes");
    expect(el.toolbarLabel).toBe("Open panes");
    expect(toolbar.getAttribute("aria-label")).toBe("Open panes");

    el.toolbarLabel = "Documents";
    expect(el.getAttribute("toolbar-label")).toBe("Documents");
    expect(toolbar.getAttribute("aria-label")).toBe("Documents");

    el.removeAttribute("toolbar-label");
    expect(el.toolbarLabel).toBe("Workspace panes");
    expect(toolbar.getAttribute("aria-label")).toBe("Workspace panes");
  });

  it("still supports direct mountWorkspace mounting and cleanup", () => {
    const jali = makeJali([1, 2]);
    cleanupFns.push(() => jali.destroy());

    const tools = document.createElement("div");
    tools.setAttribute("role", "toolbar");
    const desk = document.createElement("div");
    document.body.append(tools, desk);

    const dispose = mountWorkspace(jali, desk, tools, renderNote);
    expect(tools.querySelectorAll("button")).toHaveLength(2);
    expect(desk.querySelectorAll("section")).toHaveLength(2);

    dispose();
    expect(tools.childElementCount).toBe(0);
    expect(desk.childElementCount).toBe(0);
  });
});
