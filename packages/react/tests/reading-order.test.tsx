/**
 * A pane that moves leaves the others where they are in the page: an element taken out and put back loses its scroll,
 * reloads its iframes and plays the entrance of a new pane. The elements still follow the reading order.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type Jali } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: () => null,
});

const order = () =>
  [...document.querySelectorAll<HTMLElement>(".jali-pane")].map((p) => p.dataset.pane);

let jali: Jali;

/** Four panes in a row; `drop` drops one on another and says which panes were taken out of the page. */
function four() {
  jali = createJali({
    panes: [note],
    layout: row(...[1, 2, 3, 4].map((id) => pane(note({ id }), { id: `n${id}` }))),
    storage: memoryStorage(),
    size: { width: 1600, height: 800 },
    moveFocus: false,
  });
  render(<JaliRoot jali={jali} />);
  return (dragged: string, target: string, zone: "left" | "right" | "centre") => {
    const seen = new MutationObserver(() => {});
    seen.observe(document.body, { subtree: true, childList: true });
    act(() => void storeOf(jali).actions.drop(dragged, target, zone));
    const out = seen.takeRecords().flatMap((r) => [...r.removedNodes]);
    seen.disconnect();
    return [...new Set(out.flatMap((n) => (n as HTMLElement).dataset?.pane ?? []))];
  };
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(Element.prototype, "moveBefore");
});

describe("the panes' order in the page", () => {
  it("follows a pane moved to the front, and takes out no other", () => {
    const drop = four();
    expect(drop("n4", "n1", "left")).toEqual(["n4"]);
    expect(order()).toEqual(["n4", "n1", "n2", "n3"]);
  });

  it("follows a pane moved to the end, and takes out no other", () => {
    const drop = four();
    expect(drop("n1", "n4", "right")).toEqual(["n1"]);
    expect(order()).toEqual(["n2", "n3", "n4", "n1"]);
  });

  it("takes out the pane that moved, not its neighbour, when the two trade places", () => {
    const drop = four();
    expect(drop("n3", "n2", "left")).toEqual(["n3"]);
    expect(order()).toEqual(["n1", "n3", "n2", "n4"]);
    expect(drop("n3", "n2", "right")).toEqual(["n3"]);
    expect(order()).toEqual(["n1", "n2", "n3", "n4"]);
  });

  it("moves only the pane that moved, with moveBefore where the browser has it", () => {
    // jsdom has none. What it keeps (scroll, iframes, no entrance) is tested in a browser: e2e/move.spec.ts.
    const moved: unknown[] = [];
    Object.assign(Element.prototype, {
      moveBefore(this: Element, el: HTMLElement, before: Element | null) {
        moved.push(el.dataset.pane);
        this.insertBefore(el, before);
      },
    });
    const drop = four();
    drop("n4", "n1", "left");
    expect(moved).toEqual(["n4"]);
    expect(order()).toEqual(["n4", "n1", "n2", "n3"]);
  });

  it("follows two panes that trade places, and a pane closed and one opened since", () => {
    const drop = four();
    drop("n1", "n4", "centre");
    expect(order()).toEqual(["n4", "n2", "n3", "n1"]);
    act(() => void jali.actions.close("n2"));
    act(() => void jali.actions.openBeside("n4", note({ id: 5 })));
    const reading = jali.model().panes.map((p) => p.id);
    expect(order()).toEqual(reading);
    expect(reading).toHaveLength(4);
  });
});
