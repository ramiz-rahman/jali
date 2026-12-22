/** The workspace of e2e/csp.spec.ts, which server.tsx renders to HTML in Node and client.tsx hydrates. */
import { column, createJali, memoryStorage, pane, row, tabs } from "jali-layout";
import { dock, docks } from "jali-layout/docks";
import { popOut } from "jali-layout/pop-out";
import { JaliRoot, definePane, useTitle } from "jali-layout/react";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  width: { min: 180 },
  Component({ params }) {
    useTitle(`The whole title of note ${params.id}`, { short: `N${params.id}` });
    return (
      <button type="button" onClick={(e) => (e.currentTarget.dataset.pressed = "")}>
        Press note {params.id}
      </button>
    );
  },
});

/** Its instance is made once per call: the server's, then the browser's. */
export const makeApp = () => {
  const jali = createJali({
    panes: [note],
    layout: row(
      pane(note({ id: 1 }), { id: "one" }),
      column(pane(note({ id: 2 }), { id: "two" }), pane(note({ id: 3 }), { id: "three" })),
      tabs(pane(note({ id: 4 }), { id: "four" }), pane(note({ id: 5 }), { id: "five" })),
    ),
    features: [popOut(), docks([dock("side", note({ id: 6 }), { open: true })])],
    storage: memoryStorage(),
    size: { width: 1280, height: 720 },
  });
  return () => <JaliRoot jali={jali} className="workspace" />;
};
