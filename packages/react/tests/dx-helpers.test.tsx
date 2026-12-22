/**
 * First-party React DX helpers: `useCreateJali`, `<JaliToasts />`, and `<PaneLink>`.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import * as React from "react";
import { StrictMode, useState, type ComponentType, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { JaliRoot, JaliToasts, JaliView, PaneLink, definePane, useCreateJali } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

/** From React 19.2: the tests run on 18 too, which has neither it nor its type. */
const { Activity } = React as {
  Activity?: ComponentType<{ mode: "visible" | "hidden"; children: ReactNode }>;
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => (
    <div>
      <p>Note body {params.id}</p>
      <PaneLink to={note({ id: params.id + 5 })}>Next beside</PaneLink>
      <PaneLink to={note({ id: params.id + 10 })} target="here">
        Open here
      </PaneLink>
      <PaneLink to={note({ id: params.id + 20 })} target="peek">
        Peek next
      </PaneLink>
      <PaneLink to={note({ id: params.id + 30 })} href={`/notes/${params.id + 30}`}>
        Href link
      </PaneLink>
    </div>
  ),
});

const make = () =>
  createJali({
    panes: [note],
    layout: row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1200, height: 600 },
    moveFocus: false,
    phone: { below: 0 },
  });

describe("useCreateJali", () => {
  it("survives React StrictMode double-mount and destroys on real unmount", () => {
    vi.useFakeTimers();
    let instance: ReturnType<typeof make> | undefined;

    function App() {
      const [n, setN] = useState(0);
      const jali = useCreateJali(make);
      instance = jali;
      return (
        <div>
          <button type="button" onClick={() => setN((v) => v + 1)}>
            Rerender {n}
          </button>
          <JaliRoot jali={jali} />
        </div>
      );
    }

    const { unmount } = render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    act(() => {
      vi.runAllTimers();
    });
    // Still alive after StrictMode simulated unmount + remount.
    act(() => {
      expect(instance!.actions.close("b").ok).toBe(true);
    });

    // Re-rendering keeps the same instance.
    const same = instance;
    fireEvent.click(screen.getByRole("button", { name: "Rerender 0" }));
    expect(instance).toBe(same);

    // Real unmount destroys it on the next tick.
    unmount();
    act(() => {
      vi.runAllTimers();
    });
    expect(instance!.actions.toggleZoom("a")).toEqual(
      expect.objectContaining({ ok: false, reason: "unavailable" }),
    );
  });

  // Next.js keeps the routes people leave, hidden, for when they come back: effects stop, the component stays.
  it.runIf(Activity)("keeps the instance while React hides it", () => {
    vi.useFakeTimers();
    const Hidden = Activity!;
    let instance!: ReturnType<typeof make>;
    function Workspace() {
      instance = useCreateJali(make);
      return <JaliRoot jali={instance} />;
    }
    const at = (mode: "visible" | "hidden") => (
      <StrictMode>
        <Hidden mode={mode}>
          <Workspace />
        </Hidden>
      </StrictMode>
    );
    const { rerender, unmount } = render(at("visible"));
    const first = instance;
    act(() => void instance.actions.close("b"));
    for (const mode of ["hidden", "visible"] as const) {
      rerender(at(mode));
      act(() => void vi.runAllTimers());
    }
    expect(instance).toBe(first);
    // What they did before leaving is still there, and the workspace still answers.
    expect(instance.model().panes.map((p) => p.id)).toEqual(["a"]);
    act(() => expect(instance.actions.openBeside("a", note({ id: 3 })).ok).toBe(true));

    unmount();
    act(() => void vi.runAllTimers());
    expect(instance.actions.toggleZoom("a")).toMatchObject({ ok: false, reason: "unavailable" });
  });

  it("renders cleanly on the server", () => {
    function ServerApp() {
      const jali = useCreateJali(make);
      return <JaliRoot jali={jali} />;
    }
    const html = renderToString(<ServerApp />);
    expect(html).toContain("Note 1");
    expect(html).toContain("Note body");
  });
});

describe("JaliToasts", () => {
  it("shows an undo toast on close, restores the pane on Undo, and auto-dismisses", () => {
    vi.useFakeTimers();
    const jali = make();
    render(<JaliRoot jali={jali} overlays={<JaliToasts duration={3000} />} />);

    expect(screen.queryByRole("region", { name: "Notifications" })).toBeNull();

    act(() => void jali.actions.close("b"));
    const region = screen.getByRole("region", { name: "Notifications" });
    expect(within(region).getByRole("status").textContent).toContain("Note 2");

    fireEvent.click(within(region).getByRole("button", { name: "Undo" }));
    expect(screen.queryByRole("region", { name: "Notifications" })).toBeNull();
    expect(jali.model().panes.map((p) => p.id)).toContain("b");

    // Closing again and waiting past duration auto-dismisses.
    act(() => void jali.actions.close("b"));
    expect(screen.getByRole("region", { name: "Notifications" })).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByRole("region", { name: "Notifications" })).toBeNull();
  });

  it("caps visible toasts to max and allows manual dismissal", () => {
    const jali = createJali({
      panes: [note],
      layout: row(
        pane(note({ id: 1 }), { id: "a" }),
        pane(note({ id: 2 }), { id: "b" }),
        pane(note({ id: 3 }), { id: "c" }),
      ),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1200, height: 600 },
      moveFocus: false,
      phone: { below: 0 },
    });
    render(<JaliRoot jali={jali} overlays={<JaliToasts duration={0} max={1} />} />);
    act(() => {
      jali.actions.close("b");
      jali.actions.close("c");
    });
    const region = screen.getByRole("region", { name: "Notifications" });
    const statuses = within(region).getAllByRole("status");
    expect(statuses).toHaveLength(1);
    expect(statuses[0]!.textContent).toContain("Note 3");

    fireEvent.click(within(region).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "Notifications" })).toBeNull();
  });
});

describe("PaneLink", () => {
  it("opens beside, here, and peek from inside a pane", () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);
    const paneA = document.querySelector<HTMLElement>('[data-pane="a"]')!;

    fireEvent.click(within(paneA).getByRole("button", { name: "Open here" }));
    expect(jali.model().pane("a")?.ref.params.id).toBe(11);

    fireEvent.click(within(paneA).getByRole("button", { name: "Peek next" }));
    expect(jali.get().view.peek?.params.id).toBe(31);

    fireEvent.click(within(paneA).getByRole("button", { name: "Next beside" }));
    expect(jali.model().panes.some((p) => p.ref.params.id === 16)).toBe(true);
  });

  it("renders an anchor when href is given and lets modified clicks pass through", () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);
    const paneA = document.querySelector<HTMLElement>('[data-pane="a"]')!;
    const link = within(paneA).getByRole<HTMLAnchorElement>("link", { name: "Href link" });
    expect(link.getAttribute("href")).toBe("/notes/31");

    // Modified click (Cmd/Ctrl) does not open a pane in Jali.
    fireEvent.click(link, { ctrlKey: true });
    expect(jali.model().panes.some((p) => p.ref.params.id === 31)).toBe(false);

    // Plain click opens in Jali.
    fireEvent.click(link);
    expect(jali.model().panes.some((p) => p.ref.params.id === 31)).toBe(true);
  });

  it("works outside a pane inside JaliRoot and respects disabled / preventDefault", () => {
    const jali = make();
    render(
      <JaliRoot jali={jali}>
        <nav>
          <PaneLink to={note({ id: 99 })}>Open 99</PaneLink>
          <PaneLink to={note({ id: 88 })} target="peek">
            Peek 88
          </PaneLink>
          <PaneLink to={note({ id: 77 })} disabled>
            Disabled
          </PaneLink>
          <PaneLink to={note({ id: 66 })} onClick={(e) => e.preventDefault()}>
            Prevented
          </PaneLink>
        </nav>
        <JaliView />
      </JaliRoot>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Disabled" }));
    fireEvent.click(screen.getByRole("button", { name: "Prevented" }));
    expect(jali.model().panes.some((p) => p.ref.params.id === 77 || p.ref.params.id === 66)).toBe(
      false,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open 99" }));
    expect(jali.model().panes.some((p) => p.ref.params.id === 99)).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Peek 88" }));
    expect(jali.get().view.peek?.params.id).toBe(88);
  });
});
