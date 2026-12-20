/**
 * A preset shows all its panes, under the default cap: while its layout is the one shown, the cap is at least its pane
 * count (state/invariants.ts, paneCapOf). Once the person changes the layout, what they add meets the setting's cap
 * again. No option: the preset the app wrote is the layout it meant.
 */
import { describe, expect, it } from "vite-plus/test";
import { column, createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";

const item = { kind: "item", title: "Item", params: { id: Number }, width: { min: 100 } };
const ref = (id: number) => ({ kind: "item", params: { id } });
// Nine panes: three rows of three.
const nine = column(
  ...[0, 1, 2].map((r) =>
    row(...[1, 2, 3].map((c) => pane(ref(r * 3 + c), { id: `p${r * 3 + c}` }))),
  ),
);
const two = row(pane(ref(20), { id: "a" }), pane(ref(21), { id: "b" }));

const make = (preset: "grid" | "two", paneCap?: number) =>
  storeOf(
    createJali({
      panes: [item],
      presets: [
        { id: "grid", label: "Grid", layout: nine },
        { id: "two", label: "Two", layout: two },
      ],
      preset,
      ...(paneCap ? { settings: { paneCap } } : {}),
      storage: memoryStorage(),
      size: { width: 2400, height: 1600 },
      moveFocus: false,
    }),
  );
const shown = (store: ReturnType<typeof make>) => store.model().visible.length;

describe("a preset's panes and the pane cap", () => {
  it.each([4, 8])("keeps an explicit cap of %i across preset changes and resets", (cap) => {
    const store = make("grid", cap);
    expect(shown(store)).toBe(cap);
    store.jali.actions.resetLayout();
    expect(shown(store)).toBe(cap);
    store.jali.actions.preset("two");
    store.jali.actions.preset("grid");
    expect(shown(store)).toBe(cap);
    store.jali.actions.changeSettings({ paneCap: 5 });
    store.jali.actions.resetLayout();
    expect(shown(store)).toBe(5);
  });

  it("shows a nine-pane preset whole under the default cap of eight", () => {
    const store = make("grid");
    expect(store.get().settings.paneCap).toBe(8);
    expect(shown(store)).toBe(9);
    expect(store.model().folded).toEqual([]);
  });

  it("shows it whole when it is chosen, and after a resize that leaves room", () => {
    const store = make("two");
    expect(shown(store)).toBe(2);
    store.jali.actions.preset("grid");
    expect(shown(store)).toBe(9);
    store.measure({ area: { width: 2300, height: 1500 }, dir: "ltr", hinge: undefined });
    expect(shown(store)).toBe(9);
  });

  it("gives the setting's cap back to what the person adds once they change the layout", () => {
    const store = make("grid");
    store.jali.actions.openBeside("p9", ref(99));
    // Ten panes, nine of the preset's: the one more folds, as the cap of eight would have it for anything added.
    expect(store.model().panes.length).toBe(10);
    expect(shown(store)).toBe(9);
    // A pane of the preset closed gives its room up: eight of its panes left, the cap of eight again.
    store.jali.actions.close("p1");
    store.jali.actions.close("p2");
    expect(shown(store)).toBe(8);
  });

  it("is the setting's cap again for a layout of the app's own", () => {
    const store = make("grid");
    store.jali.setLayout(nine);
    expect(shown(store)).toBe(8);
  });

  it("folds immediately when the person explicitly changes paneCap in settings", () => {
    const store = make("grid");
    expect(shown(store)).toBe(9);
    store.jali.actions.changeSettings({ theme: "dark" });
    expect(shown(store)).toBe(9);
    store.jali.actions.changeSettings({ paneCap: 4 });
    expect(shown(store)).toBe(4);
  });
});

describe("an app-provided initial layout and the pane cap", () => {
  const makeLayout = (opts?: {
    settings?: Parameters<typeof createJali>[0]["settings"];
    storage?: ReturnType<typeof memoryStorage>;
    size?: { width: number; height: number };
  }) =>
    storeOf(
      createJali({
        panes: [item],
        layout: nine,
        storage: opts?.storage ?? memoryStorage(),
        size: opts?.size ?? { width: 2400, height: 1600 },
        moveFocus: false,
        ...(opts?.settings ? { settings: opts.settings } : {}),
      }),
    );

  it.each([4, 8])("keeps an explicit cap of %i across preset changes and resets", (cap) => {
    const store = make("grid", cap);
    expect(shown(store)).toBe(cap);
    store.jali.actions.resetLayout();
    expect(shown(store)).toBe(cap);
    store.jali.actions.preset("two");
    store.jali.actions.preset("grid");
    expect(shown(store)).toBe(cap);
    store.jali.actions.changeSettings({ paneCap: 5 });
    store.jali.actions.resetLayout();
    expect(shown(store)).toBe(5);
  });

  it("shows a nine-pane initial layout whole under the default cap of eight when it fits", () => {
    const store = makeLayout();
    expect(store.get().settings.paneCap).toBe(8);
    expect(shown(store)).toBe(9);
    expect(store.model().folded).toEqual([]);
  });

  it("still folds when the viewport is too small, and unfolds when room returns", () => {
    const store = makeLayout({ size: { width: 250, height: 1600 } });
    expect(shown(store)).toBeLessThan(9);
    store.measure({ area: { width: 2400, height: 1600 }, dir: "ltr", hinge: undefined });
    expect(shown(store)).toBe(9);
  });

  it("folds an added tenth pane and gives room back as initial panes close", () => {
    const store = makeLayout();
    store.jali.actions.openBeside("p9", ref(99));
    expect(store.model().panes.length).toBe(10);
    expect(shown(store)).toBe(9);
    store.jali.actions.close("p1");
    store.jali.actions.close("p2");
    expect(shown(store)).toBe(8);
  });

  it("respects an explicit settings.paneCap passed to createJali", () => {
    expect(shown(makeLayout({ settings: { paneCap: 4 } }))).toBe(4);
    expect(shown(makeLayout({ settings: { paneCap: 8 } }))).toBe(8);
  });

  it("respects a saved non-default paneCap, but keeps nine panes after toggling another setting", () => {
    const lowered = memoryStorage({ settings: JSON.stringify({ paneCap: 4 }) });
    expect(shown(makeLayout({ storage: lowered }))).toBe(4);

    // Changing theme saves the whole Settings object (including default paneCap: 8); reloading keeps nine panes.
    const themed = memoryStorage();
    const first = makeLayout({ storage: themed });
    const stop = first.jali.start();
    first.jali.actions.changeSettings({ theme: "dark" });
    stop();
    expect(shown(makeLayout({ storage: themed }))).toBe(9);
  });

  it("folds immediately when changeSettings updates paneCap", () => {
    const store = makeLayout();
    expect(shown(store)).toBe(9);
    store.jali.actions.changeSettings({ paneCap: 5 });
    expect(shown(store)).toBe(5);
  });
});
