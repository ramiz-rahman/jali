/**
 * Docks, property-based (#100): random runs of what a person and an app do to docks (open, close, toggle, move, resize,
 * switch tabs, maximise, full screen, the window's size from a phone to a wide screen), checking after every step what
 * must always hold of what React draws. A seeded generator, so a failure names the seed and the steps that reach it.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type Jali } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, JaliView, definePane } from "../src";
import { dock, docks } from "../src/docks/feature";

afterEach(cleanup);

/** mulberry32: small, seeded, good enough to pick steps. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const work = definePane("work", {
  params: { id: Number },
  title: ({ id }) => `Work ${id}`,
  width: { min: 300, comfortable: 420 },
  Component: ({ params }) => <div>Work {params.id}</div>,
});
const side = definePane("side", {
  params: { n: Number },
  title: ({ n }) => `Side ${n}`,
  width: { min: 220, comfortable: 300 },
  height: { min: 140, comfortable: 200 },
  Component: ({ params }) => <div>Side {params.n}</div>,
});

const IDS = ["a", "b", "c"] as const;
const PLACES = ["left", "right", "bottom", "top", "float"] as const;
const SIZES = [
  { width: 390, height: 800 },
  { width: 900, height: 700 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1000 },
];

type Step = [string, (jali: Jali) => unknown];

function steps(next: () => number): Step {
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)]!;
  const id = pick(IDS);
  const all: Step[] = [
    [`open ${id}`, (j) => j.docks.open(id)],
    [`close ${id}`, (j) => j.docks.close(id)],
    [`toggle ${id}`, (j) => j.docks.toggle(id)],
    ...PLACES.map((p): Step => [`move ${id} ${p}`, (j) => j.docks.move(id, p)]),
    [
      `resize ${id}`,
      (j) =>
        j.docks.resize(id, {
          width: Math.round(100 + next() * 700),
          height: Math.round(100 + next() * 500),
        }),
    ],
    [`activate ${id}`, (j) => storeOf(j).env.docks?.activate(storeOf(j), id)],
    [`zoom ${id}`, (j) => j.actions.toggleZoom(id)],
    [`zoom w1`, (j) => j.actions.toggleZoom("w1")],
    [`full screen ${id}`, (j) => j.actions.toggleFullScreen(id)],
    [`focus w2`, (j) => j.actions.focus("w2")],
    ...SIZES.map((s): Step => [`size ${s.width}`, (j) => storeOf(j).set({ area: s })]),
  ];
  return pick(all);
}

/** Each open dock is drawn once, and no closed dock is. */
function drawnOnce(jali: Jali, asides: HTMLElement[]): string[] {
  const bad: string[] = [];
  const drawn = asides.map((a) => a.dataset.pane);
  for (const d of jali.docks.list()) {
    const n = drawn.filter((p) => p === d.id).length;
    if (d.open && n !== 1) bad.push(`open dock ${d.id} drawn ${n} times`);
    if (!d.open && n) bad.push(`closed dock ${d.id} still drawn`);
  }
  return bad;
}

/** A maximised dock still says where it is (its chosen place), as every other dock does. */
function maximisedPlace(jali: Jali, asides: HTMLElement[]): string[] {
  const bad: string[] = [];
  for (const a of asides) {
    if (a.dataset.zoomed !== "true") continue;
    const d = jali.docks.get(a.dataset.pane!);
    if (d && a.dataset.dock !== d.at)
      bad.push(`maximised ${d.id} says data-dock=${a.dataset.dock}, is at ${d.at}`);
  }
  return bad;
}

/** One dock on screen per edge slot (the rest wait behind its tabs), and one floating dock at most. */
function onePerPlace(shown: HTMLElement[]): string[] {
  const perPlace = new Map<string, number>();
  for (const a of shown) perPlace.set(a.dataset.dock!, (perPlace.get(a.dataset.dock!) ?? 0) + 1);
  return [...perPlace]
    .filter(([place, n]) => n > 1 && place !== "out")
    .map(([place, n]) => `${n} docks shown at ${place}`);
}

/** A shared-edge strip has exactly one selected tab, and it names the dock it sits in. */
function oneSelectedTab(shown: HTMLElement[]): string[] {
  const bad: string[] = [];
  for (const a of shown) {
    const tabs = [...a.querySelectorAll('[role="tab"]')];
    if (!tabs.length) continue;
    const sel = tabs.filter((t) => t.getAttribute("aria-selected") === "true");
    const label = a.getAttribute("aria-label");
    if (sel.length !== 1) bad.push(`${a.dataset.pane}: ${sel.length} selected tabs`);
    else if (sel[0]!.textContent !== label)
      bad.push(`${a.dataset.pane}: selected tab "${sel[0]!.textContent}" in "${label}"`);
  }
  return bad;
}

/** The focused dock, if any, is the one marked focused. */
function focusMarked(jali: Jali, asides: HTMLElement[]): string[] {
  const focused = jali.get().view.focused;
  return asides
    .filter((a) => (a.dataset.focused === "true") !== (a.dataset.pane === focused))
    .map((a) => `${a.dataset.pane}: data-focused disagrees with the view (${focused})`);
}

/** A resize handle only for a dock that is shown and not covered, with its value in range. */
function handleProblems(root: HTMLElement, h: HTMLElement): string[] {
  const bad: string[] = [];
  const label = h.getAttribute("aria-label");
  const target = root.querySelector<HTMLElement>(
    `#${CSS.escape(h.getAttribute("aria-controls")!)}`,
  );
  if (!target) bad.push(`handle ${label} controls nothing`);
  else if (target.style.display === "none" || target.inert)
    bad.push(`handle ${label} for a dock no one can see`);
  const [now, min, max] = ["aria-valuenow", "aria-valuemin", "aria-valuemax"].map((k) =>
    Number(h.getAttribute(k)),
  );
  if (!(min! <= now! && now! <= max!)) bad.push(`handle ${label}: ${min} ≤ ${now} ≤ ${max} fails`);
  return bad;
}

/** What must hold of the drawn docks in every state. */
function check(jali: Jali, root: HTMLElement): string[] {
  const asides = [...root.querySelectorAll<HTMLElement>("aside.jali-dock")];
  const shown = asides.filter((a) => a.style.display !== "none" && a.dataset.zoomed !== "true");
  const handles = [...root.querySelectorAll<HTMLElement>(".jali-dock-divider")];
  return [
    ...drawnOnce(jali, asides),
    ...maximisedPlace(jali, asides),
    ...onePerPlace(shown),
    ...oneSelectedTab(shown),
    ...focusMarked(jali, asides),
    ...handles.flatMap((h) => handleProblems(root, h)),
  ];
}

function setup() {
  const size = { width: 1600, height: 900 };
  const jali = createJali({
    panes: [work, side],
    layout: row(pane(work({ id: 1 }), { id: "w1" }), pane(work({ id: 2 }), { id: "w2" })),
    features: [
      docks(
        IDS.map((id, n) =>
          dock(id, side({ n }), { at: n === 2 ? "bottom" : "right", places: [...PLACES] }),
        ),
      ),
    ],
    storage: memoryStorage(),
    size,
    moveFocus: false,
  });
  const view = render(
    <JaliRoot jali={jali}>
      <JaliView />
    </JaliRoot>,
  );
  act(() => storeOf(jali).set({ area: size }));
  return { jali, root: view.container };
}

describe("docks, at random", () => {
  it("keep what React draws consistent with the docks' state through random runs", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const failures: string[] = [];
    for (let seed = 1; seed <= Number(process.env.DOCK_RUNS ?? 60) && failures.length < 5; seed++) {
      const next = rng(seed);
      const { jali, root } = setup();
      const done: string[] = [];
      for (let i = 0; i < Number(process.env.DOCK_STEPS ?? 25); i++) {
        const [name, run] = steps(next);
        done.push(name);
        try {
          act(() => void run(jali));
        } catch (e) {
          failures.push(`seed ${seed}: ${done.join(" → ")}: threw ${(e as Error).message}`);
          break;
        }
        const bad = check(jali, root);
        if (errors.mock.calls.length)
          bad.push(`console.error: ${String(errors.mock.calls[0]![0]).slice(0, 200)}`);
        if (bad.length) {
          failures.push(`seed ${seed}: ${done.join(" → ")}: ${bad.join("; ")}`);
          break;
        }
      }
      errors.mockClear();
      cleanup();
      jali.destroy();
    }
    errors.mockRestore();
    expect(failures).toEqual([]);
    // DOCK_RUNS and DOCK_STEPS make a longer run; give it the time.
  }, 900_000);
});
