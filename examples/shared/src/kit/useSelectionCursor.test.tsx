/** A list's cursor is Jali's selection on it (useSelectionCursor.ts), in a rendered workspace. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type Jali } from "jali-layout";
import { JaliRoot, definePane, type PaneProps } from "jali-layout/react";
import { useSelectionCursor } from "./useSelectionCursor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ITEMS = [1, 2, 3];
const item = (id: number) => ({ kind: "item", params: { id } });
let cursor: ReturnType<typeof useSelectionCursor<number>> | undefined;
let starts = true;

function List({ node, select }: PaneProps) {
  cursor = useSelectionCursor({
    node,
    select,
    items: ITEMS,
    refOf: item,
    ...(starts ? { start: () => ITEMS[0] } : {}),
  });
  return null;
}
const list = definePane("list", { title: "List", Component: List });
const detail = definePane("item", {
  params: { id: Number },
  title: ({ id }) => `Item ${id}`,
  Component: () => null,
});

const mounted: Root[] = [];
afterEach(() => {
  act(() => mounted.splice(0).forEach((r) => r.unmount()));
  document.body.replaceChildren();
  cursor = undefined;
  starts = true;
});

function mount(): Jali {
  const jali = createJali({
    panes: [list, detail],
    layout: row(pane(list(), { id: "list" })),
    storage: memoryStorage(),
    size: { width: 1200, height: 700 },
    moveFocus: false,
  });
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  mounted.push(root);
  act(() => root.render(<JaliRoot jali={jali} />));
  return jali;
}
const selected = (jali: Jali) => jali.get().selection["list"]?.ref;

describe("useSelectionCursor", () => {
  it("starts where it is told to when nothing of its own is selected", () => {
    const jali = mount();
    expect(selected(jali)).toEqual(item(1));
    expect(cursor).toMatchObject({ at: 0, current: 1 });
  });

  it("starts nowhere without a start", () => {
    starts = false;
    const jali = mount();
    expect(selected(jali)).toBeUndefined();
    expect(cursor).toMatchObject({ at: -1, current: undefined });
  });

  it("moves by selecting, and follows a selection made elsewhere", () => {
    const jali = mount();
    act(() => cursor!.moveTo(3));
    expect(selected(jali)).toEqual(item(3));
    expect(cursor).toMatchObject({ at: 2, current: 3 });
    act(() => void jali.actions.select("list", item(2)));
    expect(cursor).toMatchObject({ at: 1, current: 2 });
  });
});
