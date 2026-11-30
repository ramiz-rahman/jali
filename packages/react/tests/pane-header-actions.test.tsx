/**
 * `<PaneHeaderActions>` portals a pane's header controls from its call site inside the pane's component tree, so
 * React contexts created inside the pane reach them (unlike `useHeaderActions`, which renders beside the component).
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createContext, memo, useContext, useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { JaliRoot, PaneHeaderActions, definePane, useHeaderActions, usePane } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const make = (
  panes: Parameters<typeof createJali>[0]["panes"],
  layout: Parameters<typeof createJali>[0]["layout"],
  extra: Partial<Parameters<typeof createJali>[0]> = {},
) =>
  createJali({
    panes,
    layout,
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1200, height: 600 },
    moveFocus: false,
    ...extra,
  });

const headerOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-pane="${id}"] .jali-pane-header`)!;

describe("PaneHeaderActions", () => {
  it("preserves React contexts created inside the pane and reacts to context updates", () => {
    const FormContext = createContext({ dirty: false, count: 0, save: () => {} });
    const SaveButton = memo(function SaveButton() {
      const { dirty, count, save } = useContext(FormContext);
      const { node } = usePane();
      return (
        <button type="button" disabled={!dirty} data-from-pane={node.id} onClick={save}>
          Save ({count})
        </button>
      );
    });
    const editor = definePane("editor", {
      title: "Editor",
      Component: () => {
        const [count, setCount] = useState(0);
        const [saved, setSaved] = useState(0);
        return (
          <FormContext.Provider
            value={{ dirty: count !== saved, count, save: () => setSaved(count) }}
          >
            <PaneHeaderActions>
              <SaveButton />
            </PaneHeaderActions>
            <button type="button" onClick={() => setCount((c) => c + 1)}>
              Edit
            </button>
            <p>Saved: {saved}</p>
          </FormContext.Provider>
        );
      },
    });

    render(<JaliRoot jali={make([editor], pane(editor(), { id: "e" }))} />);
    const h = headerOf("e");
    const tools = h.querySelector<HTMLElement>(".jali-pane-tools")!;
    const title = h.querySelector(".jali-pane-title")!;
    const actions = h.querySelector(".jali-pane-actions")!;
    expect(title.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tools.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const save = within(tools).getByRole<HTMLButtonElement>("button", { name: "Save (0)" });
    expect(save.disabled).toBe(true);
    expect(save.dataset.fromPane).toBe("e");

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(save.textContent).toBe("Save (1)");
    expect(save.disabled).toBe(false);

    fireEvent.click(save);
    expect(save.disabled).toBe(true);
    expect(screen.getByText("Saved: 1")).toBeTruthy();
  });

  it("draws no header slot for null, false, empty arrays or unmount", () => {
    const toggleable = definePane("toggleable", {
      title: "Toggle",
      Component: () => {
        const [mode, setMode] = useState<"shown" | "false" | "array" | "unmounted">("shown");
        return (
          <>
            {mode !== "unmounted" ? (
              <PaneHeaderActions>
                {mode === "shown" ? <button type="button">Act</button> : null}
                {mode === "array" ? false : null}
              </PaneHeaderActions>
            ) : null}
            <button type="button" onClick={() => setMode("false")}>
              Clear
            </button>
            <button type="button" onClick={() => setMode("array")}>
              Array
            </button>
            <button type="button" onClick={() => setMode("unmounted")}>
              Unmount
            </button>
            <button type="button" onClick={() => setMode("shown")}>
              Show
            </button>
          </>
        );
      },
    });

    render(<JaliRoot jali={make([toggleable], pane(toggleable(), { id: "t" }))} />);
    expect(headerOf("t").querySelector(".jali-pane-tools button")?.textContent).toBe("Act");

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(headerOf("t").querySelector(".jali-pane-tools")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Array" }));
    expect(headerOf("t").querySelector(".jali-pane-tools")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(headerOf("t").querySelector(".jali-pane-tools button")?.textContent).toBe("Act");

    fireEvent.click(screen.getByRole("button", { name: "Unmount" }));
    expect(headerOf("t").querySelector(".jali-pane-tools")).toBeNull();
  });

  it("shares render-order ownership with nested PaneHeaderActions and useHeaderActions", () => {
    let toggleChild: (on: boolean) => void = () => {};
    let toggleHookChild: (on: boolean) => void = () => {};

    function PortalChild() {
      return (
        <PaneHeaderActions>
          <button type="button">Portal child</button>
        </PaneHeaderActions>
      );
    }
    function HookChild() {
      useHeaderActions(<button type="button">Hook child</button>);
      return null;
    }

    const mixed = definePane("mixed", {
      title: "Mixed",
      Component: () => {
        const [portalChild, setPortalChild] = useState(true);
        const [hookChild, setHookChild] = useState(false);
        toggleChild = setPortalChild;
        toggleHookChild = setHookChild;
        useHeaderActions(<button type="button">Hook parent</button>);
        return (
          <>
            <PaneHeaderActions>
              <button type="button">Portal parent</button>
            </PaneHeaderActions>
            {portalChild ? <PortalChild /> : null}
            {hookChild ? <HookChild /> : null}
          </>
        );
      },
    });

    render(<JaliRoot jali={make([mixed], pane(mixed(), { id: "m" }))} />);
    // Mounted together: innermost PortalChild wins over Portal parent and Hook parent.
    expect(headerOf("m").querySelector(".jali-pane-tools")?.textContent).toBe("Portal child");

    // Unmounting PortalChild restores Portal parent (which rendered after Hook parent).
    act(() => toggleChild(false));
    expect(headerOf("m").querySelector(".jali-pane-tools")?.textContent).toBe("Portal parent");

    // Mounting HookChild later wins over Portal parent.
    act(() => toggleHookChild(true));
    expect(headerOf("m").querySelector(".jali-pane-tools")?.textContent).toBe("Hook child");

    // Unmounting HookChild restores Portal parent.
    act(() => toggleHookChild(false));
    expect(headerOf("m").querySelector(".jali-pane-tools")?.textContent).toBe("Portal parent");
  });

  it("renders nothing in the peek sheet, where there is no header", () => {
    const detail = definePane("detail", {
      title: "Detail",
      Component: () => (
        <>
          <PaneHeaderActions>
            <button type="button">Header only</button>
          </PaneHeaderActions>
          <p>Detail body</p>
        </>
      ),
    });
    const list = definePane("list", {
      title: "List",
      Component: ({ peek }) => (
        <button type="button" onClick={() => peek(detail())}>
          Peek
        </button>
      ),
    });

    render(<JaliRoot jali={make([list, detail], pane(list(), { id: "l" }))} />);
    fireEvent.click(screen.getByRole("button", { name: "Peek" }));
    expect(screen.getByText("Detail body")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Header only" })).toBeNull();
  });

  it("throws when rendered outside a pane", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <PaneHeaderActions>
          <button type="button">Orphan</button>
        </PaneHeaderActions>,
      ),
    ).toThrow(/<PaneHeaderActions> must be rendered inside a pane/);
  });

  it("keeps errors inside PaneHeaderActions contained in the pane's error boundary", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onPaneError = vi.fn();
    function Boom(): never {
      throw new Error("portal boom");
    }
    const note = definePane("note", {
      params: { id: Number },
      title: ({ id }) => `Note ${id}`,
      Component: ({ params }) => (
        <>
          <PaneHeaderActions>{params.id === 2 ? <Boom /> : null}</PaneHeaderActions>
          <p>note body {params.id}</p>
        </>
      ),
    });

    render(
      <JaliRoot
        jali={make(
          [note],
          row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })),
          { onPaneError },
        )}
      />,
    );
    expect(screen.getByText("note body 1")).toBeTruthy();
    expect(screen.queryByText("note body 2")).toBeNull();
    expect(screen.getByText(/Note 2 could not be shown/)).toBeTruthy();
    expect(headerOf("b").querySelector(".jali-pane-tools")).toBeNull();
    expect(onPaneError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ pane: "b" }),
    );
  });

  it("renders cleanly during server rendering without portalling", () => {
    const ssrPane = definePane("ssr", {
      title: "SSR",
      Component: () => (
        <>
          <PaneHeaderActions>
            <button type="button">Client only</button>
          </PaneHeaderActions>
          <p>Server content</p>
        </>
      ),
    });
    const html = renderToString(<JaliRoot jali={make([ssrPane], pane(ssrPane(), { id: "s" }))} />);
    expect(html).toContain("Server content");
    expect(html).not.toContain("Client only");
  });
});
