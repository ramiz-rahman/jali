/**
 * Arriving layouts (Back, links, reload) must never leave focus on a hidden pane (#199): tucked, folded, behind a
 * stack tab, off-screen, or covered by zoom. Focus lands on the pane shown in that same stack where there is one,
 * else the most recent visible pane in focus history, else the first pane on screen.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  createJali,
  memoryStorage,
  pane,
  row,
  tabs,
  type JaliOptions,
  type LocationPort,
} from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { urlSync } from "../src/url/feature";

function history(initial = "") {
  const entries = [initial];
  let at = 0;
  const fns = new Set<() => void>();
  const port: LocationPort & { back(): void; visit(search: string): void } = {
    search: () => entries[at]!,
    href: () => `memory:${entries[at]!}`,
    navigate(search, mode) {
      if (mode === "push") {
        entries.splice(at + 1, Infinity, search);
        at++;
      } else entries[at] = search;
    },
    subscribe(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
    back() {
      at--;
      for (const fn of fns) fn();
    },
    visit(search) {
      entries.splice(at + 1, Infinity, search);
      at++;
      for (const fn of fns) fn();
    },
  };
  return port;
}

const note = { kind: "note", title: "Note", params: { id: Number }, width: { min: 240 } };
const n = (id: number) => ({ kind: "note", params: { id } });

const make = (location: LocationPort, o: Partial<JaliOptions> = {}) => {
  const jali = createJali({
    panes: [note],
    layout: row(pane(n(1), { id: "n1" })),
    features: [urlSync({ location })],
    storage: memoryStorage(),
    size: { width: 1250, height: 600 },
    moveFocus: false,
    ...o,
  });
  jali.start();
  return jali;
};

describe("arrive focus visibility (#199)", () => {
  it("moves focus to the shown pane of the stack when Back restores a layout where the focused pane is tucked", () => {
    const port = history();
    const jali = make(port);
    const store = storeOf(jali);
    const n2 = jali.actions.openBeside("n1", n(2));
    const n3 = jali.actions.openBeside(n2.pane!, n(3));
    expect(n2.ok && n3.ok).toBe(true);

    // Tuck Note 1 into Note 2: Note 2 takes focus, and this layout is in history.
    jali.actions.focus("n1");
    expect(jali.actions.tuck("n1").ok).toBe(true);
    expect(jali.get().view.focused).toBe(n2.pane);

    // Close Note 3, then reveal Note 1 (hiding Note 2 behind it).
    jali.actions.focus(n3.pane!);
    expect(jali.actions.close(n3.pane).ok).toBe(true);
    jali.actions.focus("n1");
    expect(jali.get().view.focused).toBe("n1");

    // Back restores the step-2 layout where Note 1 is tucked behind Note 2.
    port.back();
    const m = store.model();
    expect(m.resolved.panes.find((b) => b.id === "n1")?.hidden).toBe("tab");
    expect(m.visible).toContain(n2.pane);
    expect(m.visible).not.toContain("n1");
    expect(jali.get().view.focused).toBe(n2.pane);
    expect(store.get().view.focusHistory[0]).toBe(n2.pane);
  });

  it("does not leave focus on a tucked pane after Back at phone width and widening to desktop", () => {
    const port = history();
    const jali = make(port, {
      layout: row(pane(n(1), { id: "n1" }), pane(n(2), { id: "n2" })),
      size: { width: 1250, height: 600 },
    });
    const store = storeOf(jali);
    jali.actions.focus("n1");
    expect(jali.actions.tuck("n1").ok).toBe(true);
    store.url?.flush?.();
    const tuckedUrl = port.search();

    // Open a third pane and switch focus to n1, then narrow to phone width and arrive at the tucked URL.
    const n3 = jali.actions.openBeside("n2", n(3));
    expect(n3.ok).toBe(true);
    jali.actions.focus("n1");
    expect(jali.get().view.focused).toBe("n1");

    store.measure({ area: { width: 360, height: 640 }, dir: "ltr", hinge: undefined });
    expect(store.model().onePane).toBe(true);

    port.visit(tuckedUrl);
    expect(jali.get().view.focused).toBe("n2");

    // Widening back to 768px keeps focus on the visible pane (n2), never a hidden pane.
    store.measure({ area: { width: 768, height: 640 }, dir: "ltr", hinge: undefined });
    expect(store.model().onePane).toBe(false);
    expect(jali.get().view.focused).toBe("n2");
    expect(store.model().visible).toContain("n2");
  });

  it("moves focus to the active tab when Back returns a deliberate stack whose active tab differs", () => {
    const port = history();
    const jali = make(port, {
      layout: row(tabs({ active: "n2" }, pane(n(1), { id: "n1" }), pane(n(2), { id: "n2" }))),
    });
    const store = storeOf(jali);
    const initial = port.search();
    expect(jali.get().view.focused).toBe("n2");

    jali.actions.focus("n1");
    expect(jali.get().view.focused).toBe("n1");
    port.visit(initial);

    expect(store.model().resolved.panes.find((b) => b.id === "n1")?.hidden).toBe("tab");
    expect(store.model().visible).toEqual(["n2"]);
    expect(jali.get().view.focused).toBe("n2");
  });

  it("moves focus to the zoomed pane when arriving at a zoomed link", () => {
    const port = history();
    const jali = make(port, {
      layout: row(pane(n(1), { id: "n1" }), pane(n(2), { id: "n2" })),
    });
    const store = storeOf(jali);
    jali.actions.focus("n2");
    jali.actions.toggleZoom("n2");
    store.url?.flush?.();
    const zoomedUrl = port.search();

    jali.actions.toggleZoom("n2");
    jali.actions.focus("n1");
    expect(jali.get().view.focused).toBe("n1");

    port.visit(zoomedUrl);
    expect(jali.get().view.zoomed).toBe("n2");
    expect(jali.get().view.focused).toBe("n2");
    expect(store.model().visible).toEqual(["n2"]);
  });

  it("keeps focus on the current pane when it is visible in the arriving layout", () => {
    const port = history();
    const jali = make(port, {
      layout: row(pane(n(1), { id: "n1" }), pane(n(2), { id: "n2" })),
    });
    const twoUrl = port.search();
    jali.actions.openBeside("n2", n(3));
    jali.actions.focus("n2");
    expect(jali.get().view.focused).toBe("n2");

    port.visit(twoUrl);
    expect(jali.get().view.focused).toBe("n2");
    expect(storeOf(jali).model().visible).toContain("n2");
  });
});
