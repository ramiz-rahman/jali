/** `usePaused()`: a pane's `paused`, and false outside a pane (a hook shared by panes and an app's chrome). */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, tabs } from "@jali/core";
import { JaliRoot, JaliView, definePane, usePaused } from "@jali/react";

afterEach(cleanup);

/** What a shared read would do with it: say whether it waits. */
function Reads({ who }: { who: string }) {
  return <i data-reads={who}>{usePaused() ? "waits" : "reads"}</i>;
}

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <Reads who={`note ${params.id}`} />,
});

describe("usePaused", () => {
  it("is false outside any pane, and each pane's own paused inside it", () => {
    const jali = createJali({
      panes: [note],
      // Note 2 is behind note 1's tab: out of sight, so paused.
      layout: row(tabs(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" }))),
      storage: memoryStorage(),
      moveFocus: false,
    });
    render(
      <JaliRoot jali={jali}>
        <header>
          <Reads who="header" />
        </header>
        <JaliView />
      </JaliRoot>,
    );
    const said = (who: string) => document.querySelector(`[data-reads="${who}"]`)?.textContent;
    expect(said("header")).toBe("reads");
    expect(said("note 1")).toBe("reads");
    expect(said("note 2")).toBe("waits");
  });
});
