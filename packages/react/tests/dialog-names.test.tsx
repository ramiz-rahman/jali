/**
 * The dialogs' accessible names and focus (issues #19, #23, #20): the palette's combobox is named and its disabled
 * commands say why, Settings opens on the checked theme, and a tab's hidden buttons never keep a click's focus.
 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, tabs } from "@jali/core";
import { listCommands, storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

afterEach(cleanup);

const note = definePane("note", { title: () => "Note", Component: () => null });
const make = () =>
  createJali({
    panes: [note],
    layout: pane(note({}), { id: "a" }),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
  });

describe("the palette", () => {
  it("names its combobox", () => {
    const jali = make();
    const { getByRole } = render(<JaliRoot jali={jali} />);
    act(() => void jali.dialogs.openPalette());
    expect(getByRole("combobox").getAttribute("aria-label")).toBe("Commands");
  });

  it("says why a command can't run", () => {
    const jali = make();
    const why = listCommands(storeOf(jali).jali).find((c) => c.disabled && c.reason);
    expect(why).toBeDefined();
    render(<JaliRoot jali={jali} />);
    act(() => void jali.dialogs.openPalette());
    const item = document.querySelector<HTMLElement>(`[data-command-id="${why!.id ?? why!.key}"]`);
    expect(item!.getAttribute("title")).toBe(why!.reason);
  });
});

describe("Settings", () => {
  it("opens with focus on the checked theme", () => {
    const jali = make();
    const { getByLabelText } = render(<JaliRoot jali={jali} />);
    act(() => void jali.dialogs.openSettings());
    fireEvent.click(getByLabelText("Dark"));
    act(() => void jali.dialogs.closeSettings());
    act(() => void jali.dialogs.openSettings());
    expect(document.activeElement).toBe(getByLabelText("Dark"));
  });
});

describe("a tab's hidden buttons", () => {
  it("don't take focus from a mouse press (focus inside aria-hidden)", () => {
    const jali = createJali({
      panes: [note],
      layout: tabs(pane(note({}), { id: "a" }), pane(note({}), { id: "b" })),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    render(<JaliRoot jali={jali} />);
    const close = document.querySelector(".jali-tab-actions .jali-tab-close")!;
    expect(fireEvent.mouseDown(close)).toBe(false);
  });
});
