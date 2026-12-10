/**
 * A maximised dock (#100) still says where it sits: its `data-dock` and its position menu's checked place are the
 * person's chosen place, not the place the app declared it at.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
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
const notes = definePane("notes", {
  params: {},
  title: () => "Notes",
  width: { min: 240, comfortable: 320 },
  height: { min: 160, comfortable: 220 },
  Component: () => <div>Notes body</div>,
});

describe("a maximised dock", () => {
  it("keeps the place the person moved it to, in its data-dock and its position menu", () => {
    const size = { width: 1600, height: 900 };
    const jali = createJali({
      panes: [work, notes],
      layout: row(pane(work({ id: 1 }), { id: "w1" })),
      features: [
        docks([dock("notes", notes({}), { at: "right", places: ["right", "bottom", "float"] })]),
      ],
      storage: memoryStorage(),
      size,
    });
    const { container } = render(
      <JaliRoot jali={jali}>
        <JaliView />
      </JaliRoot>,
    );
    act(() => storeOf(jali).set({ area: size }));
    act(() => void jali.docks.open("notes"));
    act(() => void jali.docks.move("notes", "bottom"));
    const aside = container.querySelector<HTMLElement>('.jali-dock[data-pane="notes"]')!;
    expect(aside.dataset.dock).toBe("bottom");

    fireEvent.click(screen.getByRole("button", { name: "Maximise Notes" }));
    expect(aside.dataset.zoomed).toBe("true");
    expect(aside.dataset.dock).toBe("bottom");
    fireEvent.click(screen.getByRole("button", { name: "Dock position for Notes" }));
    const checked = screen
      .getAllByRole("menuitemradio")
      .filter((i) => i.getAttribute("aria-checked") === "true")
      .map((i) => i.getAttribute("data-menu-item"));
    expect(checked).toEqual(["dock.bottom"]);
  });
});
