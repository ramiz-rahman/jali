/** Jali's toasts become Sonner's (toasts.tsx), in a rendered workspace. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type Jali } from "jali-layout";
import { JaliRoot, definePane } from "jali-layout/react";

const sonner = vi.hoisted(() => {
  const toast = Object.assign(vi.fn(), { error: vi.fn() });
  return { toast, Toaster: () => null };
});
vi.mock("sonner", () => sonner);
const { notify, useJaliToasts } = await import("./toasts");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: () => null,
});
let options: Parameters<typeof useJaliToasts>[0];
function Toasts() {
  useJaliToasts(options);
  return null;
}

const mounted: Root[] = [];
beforeEach(() => {
  sonner.toast.mockClear();
  sonner.toast.error.mockClear();
});
afterEach(() => {
  act(() => mounted.splice(0).forEach((r) => r.unmount()));
  document.body.replaceChildren();
});

function mount(): Jali {
  const jali = createJali({
    panes: [note],
    layout: row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" })),
    storage: memoryStorage(),
    size: { width: 1200, height: 700 },
    moveFocus: false,
  });
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  mounted.push(root);
  act(() => root.render(<JaliRoot jali={jali} overlays={<Toasts />} />));
  return jali;
}

describe("useJaliToasts", () => {
  it("shows Jali's undo toast with Undo, which runs Jali's undo", () => {
    options = {};
    const jali = mount();
    act(() => void jali.actions.close("b"));
    const [, shown] = sonner.toast.mock.calls.at(-1) as [string, { action?: { onClick(): void } }];
    expect(shown.action).toMatchObject({ label: "Undo" });
    act(() => shown.action?.onClick());
    expect(jali.model().pane("b")).toBeDefined();
  });

  it("says the keys that undo, and stays as long as asked, when told to", () => {
    options = { undoKeys: true, duration: 8000 };
    const jali = mount();
    act(() => void jali.actions.close("b"));
    const [, shown] = sonner.toast.mock.calls.at(-1) as [string, { description?: string }];
    expect(shown).toMatchObject({ duration: 8000 });
    expect(shown.description).toMatch(/to undo$/);
  });
});

describe("notify", () => {
  it("is a plain toast, with Undo when it can be undone", () => {
    const undo = vi.fn();
    notify("Saved");
    notify("Removed", { undo });
    expect(sonner.toast).toHaveBeenCalledWith("Saved", undefined);
    expect(sonner.toast).toHaveBeenLastCalledWith("Removed", {
      action: { label: "Undo", onClick: undo },
    });
  });
});
