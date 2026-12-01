/**
 * What an action costs, from the call to its events: the step, the commit (its questions, the policy table, the refit),
 * the model built again and every subscriber told. Timed on a workspace of 40 panes with a mix of the actions a person
 * makes all day (focus, open beside, close, maximise, a list's selection, a pane's state), and judged, like fitting
 * (src/layout/test/fit-scale.test.ts), against a reference job timed in the same run: a busy machine slows both alike.
 */
import { describe, expect, it } from "vite-plus/test";
import { column, createJali, memoryStorage, pane, row, type Jali } from "@jali/core";
import { storeOf } from "@jali/core/adapter";

const card = { kind: "card", title: "Card", params: { id: Number }, width: { min: 240 } };
const c = (id: number) => ({ kind: "card", params: { id } });

/** A workspace of `n` panes, in rows of eight, with a subscriber that reads the model, as a rendered app does. */
function workspace(n: number): Jali {
  const rows = Array.from({ length: Math.ceil(n / 8) }, (_, r) =>
    row(
      ...Array.from({ length: Math.min(8, n - r * 8) }, (_, i) =>
        pane(c(r * 8 + i), { id: `p${r * 8 + i}` }),
      ),
    ),
  );
  const jali = createJali({
    panes: [card],
    layout: column(...rows),
    storage: memoryStorage(),
    size: { width: 1920, height: 1080 },
    moveFocus: false,
  });
  jali.subscribe(() => void jali.model().panes.length);
  return jali;
}

/** One round of the mix: 8 actions. */
function round(jali: Jali, i: number) {
  const ids = jali.model().panes.map((p) => p.id);
  const at = ids[i % ids.length]!;
  const a = jali.actions;
  a.focus(at);
  a.toggleZoom(at);
  a.toggleZoom(at);
  const opened = a.openBeside(at, c(1000 + i));
  storeOf(jali).actions.setPaneState(at, "draft", `round ${i}`);
  a.focus(ids[(i * 7) % ids.length]!);
  if (opened.ok && opened.pane) a.close(opened.pane);
  a.focus(at);
}

/** The fastest of a few runs, in ms per action. */
function perAction(jali: Jali, rounds = 25, runs = 3): number {
  let best = Infinity;
  for (let r = 0; r < runs; r++) {
    const t = performance.now();
    for (let i = 0; i < rounds; i++) round(jali, i);
    best = Math.min(best, (performance.now() - t) / (rounds * 8));
  }
  return best;
}

/** The same reference job as fitting's: the machine's speed as this test finds it (about 28 ms on the laptop). */
function reference(): number {
  let best = Infinity;
  for (let i = 0; i < 5; i++) {
    const t = performance.now();
    const a = Array.from({ length: 200_000 }, (_, k) => ({
      k: (k * 7919) % 100_003,
      v: String(k),
    }));
    a.sort((x, y) => x.k - y.k);
    JSON.stringify(a.slice(0, 1000));
    best = Math.min(best, performance.now() - t);
  }
  return best;
}

/**
 * The budget, as a share of the reference job: about 0.39 of one per action on the laptop it was set on (10.6 ms, most
 * of it resolving the 40 panes' folds two or three times). The ceiling sits about half again above that, so a change
 * that makes actions slower by more fails here, while the machine's noise does not.
 */
const ACTION_BUDGET = 0.6;

describe("what an action costs", () => {
  it("stays inside its budget on a workspace of 40 panes", () => {
    const jali = workspace(40);
    perAction(jali, 5, 1); // warm up
    const before = reference();
    const cost = perAction(jali);
    // The slower the machine was at either end of the measuring, the more time the budget allows.
    const unit = Math.max(before, reference());
    expect(cost).toBeLessThan(ACTION_BUDGET * unit);
    jali.destroy();
    // Several timed runs outlast vitest's 5 s default on a loaded machine; the budget is the assertion above.
  }, 60_000);
});
