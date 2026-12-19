import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { renderToString } from "react-dom/server";
import { column, LiteRoot, pane, row, tabs, type LiteProps } from "../../jali/src/lite";

const panel = (id: string) => pane({ kind: "note", params: { value: "private" } }, { id });
const props: LiteProps = {
  initial: column(panel("top"), tabs(panel("a"), panel("b"))),
  panels: {
    top: { title: "Top", content: "Top content" },
    a: { title: "Alpha", content: <input aria-label="Draft" /> },
    b: { title: "Beta", content: "Beta content" },
  },
  storageKey: "lite-state",
};
function sized(width = 800) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("server rendering leaves a host for measurement", () => {
  expect(renderToString(<LiteRoot {...props} />)).toContain('class="jali-lite"');
});

it("restores nested tabs and vertical splits, never content or refs", () => {
  sized();
  const first = render(<LiteRoot {...props} />);
  const separator = first.getByRole("separator");
  expect(separator.getAttribute("aria-orientation")).toBe("horizontal");
  fireEvent.keyDown(separator, { key: "ArrowDown", shiftKey: true });
  fireEvent.click(first.getByRole("tab", { name: "Beta" }));
  expect(localStorage.getItem("lite-state")).not.toContain("private");
  first.unmount();
  const second = render(<LiteRoot {...props} />);
  expect(second.getByRole("separator").getAttribute("aria-valuenow")).toBe("342");
  expect(second.getByRole("tabpanel").textContent).toBe("Beta content");
  second.rerender(<LiteRoot {...props} storageKey="another-layout" />);
  expect(second.getByRole("separator").getAttribute("aria-valuenow")).toBe("294");
  expect(second.getByRole("textbox")).toBeTruthy();
});

it("ignores a saved tab choice from a different initial tree", () => {
  sized();
  const first = render(<LiteRoot {...props} />);
  fireEvent.click(first.getByRole("tab", { name: "Beta" }));
  first.unmount();
  const next = render(
    <LiteRoot {...props} initial={row(panel("top"), tabs(panel("a"), panel("b")))} />,
  );
  expect(next.getByRole("textbox")).toBeTruthy();
});

it("keeps controls working when the browser denies access to storage", () => {
  sized();
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const app = render(<LiteRoot {...props} />);
  fireEvent.click(app.getByRole("tab", { name: "Beta" }));
  expect(app.getByRole("tabpanel").textContent).toBe("Beta content");
});

it("remembers the active tab in each automatically folded row", () => {
  sized(300);
  const initial = column(
    row(panel("a"), panel("b")),
    row(pane({ kind: "note", params: {} }, { id: "c", kept: true }), panel("d")),
  );
  const panels = Object.fromEntries(
    ["a", "b", "c", "d"].map((id) => [id, { title: id, content: id }]),
  );
  const root = <LiteRoot initial={initial} panels={panels} storageKey="folded" />;
  const first = render(root);
  fireEvent.click(first.getByRole("tab", { name: "b" }));
  fireEvent.click(first.getByRole("tab", { name: "d" }));
  const visible = () =>
    Array.from(
      document.querySelectorAll('[role="tab"][aria-selected="true"]'),
      (tab) => tab.textContent,
    );
  expect(visible()).toEqual(["b", "d"]);
  first.unmount();
  const second = render(root);
  expect(visible()).toEqual(["b", "d"]);
  second.unmount();
  const saved = JSON.parse(localStorage.getItem("folded")!);
  localStorage.setItem(
    "folded",
    JSON.stringify({ ...saved, shown: { a: "unknown", c: 42 }, selected: null }),
  );
  render(root);
  expect(visible()).toEqual(["a", "c"]);
});

it("keeps a nine-pane grid unfolded by default and respects an explicit paneCap", () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(2400);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1600);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const ids = Array.from({ length: 9 }, (_, i) => `p${i + 1}`);
  const nine = column(
    row(panel("p1"), panel("p2"), panel("p3")),
    row(panel("p4"), panel("p5"), panel("p6")),
    row(panel("p7"), panel("p8"), panel("p9")),
  );
  const panels = Object.fromEntries(ids.map((id) => [id, { title: id, content: id }]));
  const visibleBodies = (container: HTMLElement) =>
    container.querySelectorAll(".jali-lite-body:not([hidden])").length;

  const unfolded = render(<LiteRoot initial={nine} panels={panels} />);
  expect(visibleBodies(unfolded.container)).toBe(9);
  expect(unfolded.queryAllByRole("tab")).toHaveLength(0);
  unfolded.unmount();

  const capped = render(<LiteRoot initial={nine} panels={panels} paneCap={4} />);
  expect(visibleBodies(capped.container)).toBe(4);
  capped.unmount();

  const cappedEight = render(<LiteRoot initial={nine} panels={panels} paneCap={8} />);
  expect(visibleBodies(cappedEight.container)).toBe(8);
});
