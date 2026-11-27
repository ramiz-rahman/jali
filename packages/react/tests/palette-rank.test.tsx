/**
 * ⌘K's order for what is typed (examples/studio FINDINGS, the bug hunt): a command whose title starts with the text
 * comes first, then one with a word that starts with it, then one that has it inside a word, then one that matches
 * only by its id or group. Within each, the palette's own order. And an app command with one of Jali's ids takes
 * that command's place.
 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, type Command } from "@jali/core";
import { JaliRoot, definePane } from "@jali/react";
import { noUrl } from "./features";

afterEach(cleanup);

const note = definePane("note", { title: () => "Note", Component: () => null });

function open(commands: Command[] = []) {
  const jali = createJali({
    panes: [note],
    layout: pane(note({}), { id: "a" }),
    presets: [{ id: "edit", label: "Edit", layout: pane(note({}), { id: "a" }) }],
    commands,
    features: noUrl(),
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
  });
  const view = render(<JaliRoot jali={jali} />);
  act(() => void jali.dialogs.openPalette());
  return view;
}
const typed = (view: ReturnType<typeof render>, text: string) => {
  fireEvent.change(view.getByRole("combobox"), { target: { value: text } });
  return [...view.getByRole("listbox").querySelectorAll(".jali-palette-name")].map(
    (n) => n.textContent,
  );
};

describe("⌘K's order for what is typed", () => {
  it("puts a title that has the word before one that matches only by its id", () => {
    // "Layout: Edit" is `layout.preset.edit`, which has "reset" inside it.
    const names = typed(open(), "reset");
    expect(names[0]).toBe("Reset layout");
    expect(names.indexOf("Layout: Edit")).toBeGreaterThan(names.indexOf("Reset layout"));
  });

  it("ranks the title's start, then a word's start, then inside a word, keeping the order within each", () => {
    const app = (id: string, title: string): Command => ({
      id,
      title,
      group: "App",
      run: () => {},
    });
    const names = typed(
      open([
        app("app.a", "Unlock the vault"),
        app("app.b", "Lock the door"),
        app("app.c", "Show the lock screen"),
        app("app.d", "Locksmith"),
      ]),
      "lock",
    );
    expect(names).toEqual([
      "Lock the door",
      "Locksmith",
      "Show the lock screen",
      "Unlock the vault",
    ]);
  });

  it("lists an app command with one of Jali's ids in place of Jali's", () => {
    const names = typed(
      open([
        {
          id: "layout.reset",
          title: "Reset this layout to its design",
          group: "Studio",
          run: () => {},
        },
      ]),
      "reset",
    );
    expect(names).toContain("Reset this layout to its design");
    expect(names).not.toContain("Reset layout");
  });
});
