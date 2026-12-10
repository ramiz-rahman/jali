/**
 * Docks under React StrictMode: effects mount, unmount and mount again, so each dock must still render once, keep its
 * content's state across moves, announce once, and leave no listener behind when the root unmounts.
 */
import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, JaliView, definePane } from "../src";
import { dock, docks } from "../src/docks/feature";

afterEach(cleanup);

const work = definePane("work", {
  params: { id: Number },
  title: ({ id }) => `Work ${id}`,
  width: { min: 300, comfortable: 420 },
  Component: ({ params }) => <div>Work {params.id}</div>,
});

const counter = definePane("counter", {
  params: {},
  title: () => "Counter",
  width: { min: 240, comfortable: 320 },
  height: { min: 160, comfortable: 220 },
  Component: () => {
    const [n, setN] = useState(0);
    return (
      <button type="button" onClick={() => setN((c) => c + 1)}>
        Count {n}
      </button>
    );
  },
});

describe("docks in StrictMode", () => {
  it("renders each dock once, keeps its state across places and cleans up its drag listeners", () => {
    const errors = vi.spyOn(console, "error");
    const size = { width: 1600, height: 800 };
    const jali = createJali({
      panes: [work, counter],
      layout: row(pane(work({ id: 1 }), { id: "w1" }), pane(work({ id: 2 }), { id: "w2" })),
      features: [
        docks([
          dock("counter", counter({}), { at: "right", places: ["right", "bottom", "float"] }),
        ]),
      ],
      storage: memoryStorage(),
      size,
    });
    const announced: string[] = [];
    jali.on("dock", (e) => announced.push(`${e.id}:${e.open}`));
    const view = render(
      <StrictMode>
        <JaliRoot jali={jali}>
          <JaliView />
        </JaliRoot>
      </StrictMode>,
    );
    act(() => storeOf(jali).set({ area: size }));
    act(() => void jali.docks.open("counter"));
    expect(view.container.querySelectorAll('.jali-dock[data-pane="counter"]')).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Count 0" }));
    act(() => void jali.docks.move("counter", "bottom"));
    act(() => void jali.docks.move("counter", "float"));
    expect(screen.getByRole("button", { name: "Count 1" })).toBeTruthy();
    // One event per action, however many times StrictMode ran the effects.
    expect(announced).toEqual(["counter:true", "counter:true", "counter:true"]);

    // A drag of the floating dock's header that the root's unmount cuts short leaves no window listener behind.
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const header = view.container.querySelector<HTMLElement>(
      '.jali-dock[data-pane="counter"] .jali-dock-header',
    )!;
    fireEvent.pointerDown(header, { button: 0, clientX: 10, clientY: 10 });
    view.unmount();
    jali.destroy();
    const added = add.mock.calls.filter(([t]) => String(t).startsWith("pointer"));
    const removed = remove.mock.calls.filter(([t]) => String(t).startsWith("pointer"));
    expect(added.length).toBeGreaterThan(0);
    expect(removed.map(([t, f]) => [t, f])).toEqual(
      expect.arrayContaining(added.map(([t, f]) => [t, f])),
    );
    expect(errors).not.toHaveBeenCalled();
  });
});
