/**
 * Focus is on a pane on screen. An action that focuses a pane shows it, as `focus` does (focus-reveals.test.ts): one
 * behind another tab has its tab chosen. Each case here once left focus, and with it the keyboard, on a pane behind
 * another tab, with the panes on screen unchanged. Found by the property tests (properties.test.ts).
 */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, tabs, type ObjectRef } from "@jali/core";
import { storeOf } from "@jali/core/adapter";

const item = (id: number): ObjectRef => ({ kind: "item", params: { id } });
const list: ObjectRef = { kind: "list", params: {} };
const kinds = [
  { kind: "list", title: "List", width: { min: 260 } },
  { kind: "item", title: "Item", params: { id: Number }, width: { min: 320 } },
  { kind: "chart", title: "Chart", params: { id: Number }, width: { min: 520 } },
];
const make = (layout: Parameters<typeof createJali>[0]["layout"], width = 1400) => {
  const jali = createJali({
    panes: kinds,
    layout,
    storage: memoryStorage(),
    size: { width, height: 800 },
    moveFocus: false,
  });
  const onScreen = () => storeOf(jali).model().visible;
  return { jali, a: jali.actions, onScreen };
};

describe("an action that focuses a pane shows it", () => {
  it("openHere on a tab behind another shows that tab", () => {
    const { jali, a, onScreen } = make(row(list, tabs(item(1), pane(item(2), { id: "two" }))));
    expect(onScreen()).toEqual(["list", "item"]);
    expect(a.openHere("two", item(3)).ok).toBe(true);
    expect(jali.get().view.focused).toBe("two");
    expect(onScreen()).toEqual(["list", "two"]);
  });

  it("undo of a tab closed from behind another shows the tab it focuses", () => {
    const { jali, a, onScreen } = make(
      row(list, tabs(item(1), pane(item(2), { id: "two" }), item(3))),
    );
    expect(a.close("two").ok).toBe(true);
    expect(a.undo().ok).toBe(true);
    expect(jali.get().view.focused).toBe("two");
    expect(onScreen()).toEqual(["list", "two"]);
  });

  it("Close tabs after, on a tab behind another, shows that tab", () => {
    const { jali, a, onScreen } = make(
      row(list, tabs(item(1), pane(item(2), { id: "two" }), item(3))),
    );
    expect(a.closeTabs("two", "after").ok).toBe(true);
    expect(jali.get().view.focused).toBe("two");
    expect(onScreen()).toEqual(["list", "two"]);
  });

  it("merging a pane into a group the fit folded shows it", () => {
    // At most two panes on screen: b and c fold into a's group. With b chosen there, d joins a's tabs.
    const { jali, a, onScreen } = make(
      row(
        pane(item(1), { id: "a" }),
        pane(item(2), { id: "b" }),
        pane(item(3), { id: "c" }),
        pane(item(4), { id: "d" }),
      ),
    );
    a.changeSettings({ paneCap: 2 });
    a.focus("b");
    expect(onScreen()).toEqual(["b", "d"]);
    expect(a.mergeInto("d", "a").ok).toBe(true);
    expect(jali.get().view.focused).toBe("d");
    expect(onScreen()).toContain("d");
  });

  it("a link to a pane already open beside its source, short of room, takes focus with it to the front", () => {
    // 700px: the list (260) and its chart (520) don't fit side by side; the chart folds behind the list.
    const chart: ObjectRef = { kind: "chart", params: { id: 1 } };
    const { jali, a, onScreen } = make(
      row(pane(list, { id: "l" }), pane(chart, { id: "chart", linkedTo: "l" })),
      700,
    );
    expect(onScreen()).toEqual(["l"]);
    expect(a.openBeside("l", chart).ok).toBe(true);
    expect(onScreen()).toEqual(["chart"]);
    expect(jali.get().view.focused).toBe("chart");
  });

  it("a new link whose source the fit folds behind it takes focus (the source in the new pane's group)", () => {
    const { jali, a, onScreen } = make(row(list, item(1)));
    a.toggleZoom("item");
    a.openBeside("item", item(2), { edge: "left" });
    a.changeSettings({ paneCap: 2 });
    a.addTab("list", item(3));
    const source = jali.get().view.focused!;
    const r = a.openBeside(source, item(1), { edge: "left" });
    expect(r.ok).toBe(true);
    // The source went behind the new pane, so focus went with the new pane, as "noRoom: show" says.
    expect(onScreen()).not.toContain(source);
    expect(jali.get().view.focused).toBe(r.ok && r.pane);
    expect(onScreen()).toContain(jali.get().view.focused);
  });
});
