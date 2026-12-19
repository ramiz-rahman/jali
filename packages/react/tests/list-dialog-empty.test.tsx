/**
 * The palette with nothing found (react-opus REACT-8): the listbox holds options only, so the empty state is a status
 * beside it, and the combobox says it filters a list.
 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane } from "@jali/core";
import { JaliRoot, definePane } from "@jali/react";
import { ListDialog } from "../src/dialogs/ListDialog";
import { defaultFeatures, urlSync } from "./features";

afterEach(cleanup);

const note = definePane("note", { title: () => "Note", Component: () => null });

describe("an empty ⌘K list", () => {
  it("has no list item in the listbox, and says so in a status", () => {
    const jali = createJali({
      panes: [note],
      layout: pane(note({}), { id: "a" }),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    const { getByRole } = render(<JaliRoot jali={jali} />);
    act(() => void jali.dialogs.openPalette());
    const input = getByRole("combobox");
    expect(input.getAttribute("aria-autocomplete")).toBe("list");
    fireEvent.change(input, { target: { value: "zzzz nothing" } });
    const list = getByRole("listbox");
    expect(list.children.length).toBe(0);
    const status = [...document.querySelectorAll('[role="status"]')].find((s) =>
      s.textContent?.includes("zzzz"),
    );
    expect(status).toBeDefined();
    expect(list.contains(status!)).toBe(false);
  });

  it("updates filtered and ranked items when matches or rank callbacks change", () => {
    const jali = createJali({
      panes: [note],
      layout: pane(note({}), { id: "a" }),
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    const listItems = [
      { id: "1", label: "Alpha", tag: "a" },
      { id: "2", label: "Beta", tag: "b" },
    ];
    type Row = (typeof listItems)[number];
    const ui = (matches: (it: Row, q: string) => boolean, rank: (it: Row, q: string) => number) => (
      <JaliRoot jali={jali}>
        <ListDialog<Row>
          className=""
          dialog="chooser"
          label="Pick"
          placeholder="Search"
          idPrefix="p-"
          listId="l"
          listLabel="Items"
          items={listItems}
          keyOf={(it) => it.id}
          matches={matches}
          rank={rank}
          itemClass="item"
          render={(it) => it.label}
          onChoose={() => {}}
          onClose={() => {}}
          empty={() => "None"}
        />
      </JaliRoot>
    );
    const r = render(
      ui(
        () => true,
        (it) => (it.id === "1" ? 0 : 1),
      ),
    );
    fireEvent.change(r.getByRole("combobox"), { target: { value: "x" } });
    expect(r.getAllByRole("option").map((el) => el.textContent)).toEqual(["Alpha", "Beta"]);
    // Same items & query, new rank comparator: order updates immediately.
    r.rerender(
      ui(
        () => true,
        (it) => (it.id === "2" ? 0 : 1),
      ),
    );
    expect(r.getAllByRole("option").map((el) => el.textContent)).toEqual(["Beta", "Alpha"]);
    // Same items & query, new matches predicate: list re-filters immediately.
    r.rerender(
      ui(
        (it) => it.tag === "b",
        () => 0,
      ),
    );
    expect(r.getAllByRole("option").map((el) => el.textContent)).toEqual(["Beta"]);
  });
});
