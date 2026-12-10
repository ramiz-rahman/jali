/**
 * A floating dock's header drags the dock (#100), but a control in it is the control's: a press on a select, a link or
 * anything marked `data-no-drag` among the dock's own header actions must not start a drag, as in a layout pane's
 * header (gestures/dnd.ts).
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, JaliView, PaneHeaderActions, definePane } from "../src";
import { dock, docks } from "../src/docks/feature";

afterEach(cleanup);

const work = definePane("work", {
  params: { id: Number },
  title: ({ id }) => `Work ${id}`,
  width: { min: 300, comfortable: 420 },
  Component: ({ params }) => <div>Work {params.id}</div>,
});

const tools = definePane("tools", {
  params: {},
  title: () => "Tools",
  width: { min: 240, comfortable: 320 },
  height: { min: 160, comfortable: 220 },
  Component: () => (
    <PaneHeaderActions>
      <select aria-label="Model" defaultValue="a">
        <option value="a">A</option>
        <option value="b">B</option>
      </select>
      <a href="#help">Help</a>
      <span role="slider" aria-label="Temperature" aria-valuenow={1} tabIndex={0} data-no-drag="" />
    </PaneHeaderActions>
  ),
});

function setup() {
  const size = { width: 1600, height: 800 };
  const jali = createJali({
    panes: [work, tools],
    layout: row(pane(work({ id: 1 }), { id: "w1" })),
    features: [docks([dock("tools", tools({}), { at: "float", places: ["right", "float"] })])],
    storage: memoryStorage(),
    size,
  });
  render(
    <JaliRoot jali={jali}>
      <JaliView />
    </JaliRoot>,
  );
  act(() => storeOf(jali).set({ area: size }));
  act(() => void jali.docks.open("tools"));
  return jali;
}

/** Press on `el`, move the pointer 80px right and 40px down over the window, and let go. */
function dragFrom(el: HTMLElement) {
  fireEvent.pointerDown(el, { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
  fireEvent.pointerMove(window, { clientX: 180, clientY: 140, pointerId: 1 });
  fireEvent.pointerUp(window, { clientX: 180, clientY: 140, pointerId: 1 });
}

const floatAt = (jali: ReturnType<typeof setup>) => storeOf(jali).get().docks?.byId.tools?.floatAt;

describe("a floating dock's header", () => {
  it("drags the dock from its title", () => {
    const jali = setup();
    const before = floatAt(jali);
    dragFrom(screen.getByRole("heading", { name: "Tools" }));
    expect(floatAt(jali)).not.toEqual(before);
  });

  it.each([
    ["a select", () => screen.getByRole("combobox", { name: "Model" })],
    ["a link", () => screen.getByRole("link", { name: "Help" })],
    ["a control marked data-no-drag", () => screen.getByRole("slider", { name: "Temperature" })],
  ])("leaves the dock where it is on a press of %s", (_, control) => {
    const jali = setup();
    const before = floatAt(jali);
    dragFrom(control());
    expect(floatAt(jali)).toEqual(before);
  });
});
