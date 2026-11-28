/**
 * Where ⌘K's cursor starts: on the first command that can run now. A focused pane's commands come first, and one that
 * can't run (Save, with nothing to save) used to take the cursor, so Enter only said why it couldn't.
 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane } from "@jali/core";
import { JaliRoot, definePane, useCommands } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

const note = definePane("note", {
  title: () => "Note",
  Component: () => {
    useCommands([
      { id: "save", title: "Save the note", disabled: "Nothing to save", run: () => {} },
      { id: "read", title: "Read the note aloud", run: () => {} },
    ]);
    return <p>Note</p>;
  },
});

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

const selected = () => document.querySelector('[role="option"][aria-selected="true"]');

describe("⌘K's cursor", () => {
  it("starts on the first command that can run, and again after each search", () => {
    const jali = createJali({
      panes: [note],
      layout: pane(note({}), { id: "a" }),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    const { getByRole } = render(<JaliRoot jali={jali} />);
    act(() => void jali.actions.focus("a"));
    act(() => void jali.dialogs.openPalette());
    const first = document.querySelector('[role="option"]');
    expect(first?.textContent).toContain("Save the note");
    expect(first?.getAttribute("aria-disabled")).toBe("true");
    expect(selected()?.textContent).toContain("Read the note aloud");
    const input = getByRole("combobox");
    fireEvent.change(input, { target: { value: "note" } });
    expect(selected()?.textContent).toContain("Read the note aloud");
    // The arrows still reach it: the cursor can rest on a command that can't run, to read why.
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(selected()?.textContent).toContain("Save the note");
  });
});
