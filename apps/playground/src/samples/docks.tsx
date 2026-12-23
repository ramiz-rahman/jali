import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { dock, docks, useDock } from "jali-layout/docks";
import { definePane, JaliRoot, JaliView } from "jali-layout/react";
import "jali-layout/base.css";
import "jali-layout/docks.css";
import { Manuscript } from "./manuscript";

const note = definePane("note", {
  params: { id: String },
  title: ({ id }) => id,
  width: { min: 260 },
  Component: ({ params }) => <Manuscript title={params.id} />,
});

const comments = definePane("comments", {
  title: "Comments",
  width: { min: 220 },
  Component: () => <Manuscript title="Comments" />,
});

const draft = note({ id: "Draft" });
const jali = createJali({
  panes: [note, comments],
  layout: row(draft),
  features: [
    docks([
      dock("comments", comments(), { at: "right", open: true, size: { width: { default: 260 } } }),
    ]),
  ],
});

// Rearranging the notes leaves the dock where it is.
function Bar() {
  const open = useDock("comments")?.open ?? false;
  return (
    <header>
      <button onClick={() => jali.actions.openBeside(draft, note({ id: "Review" }))}>
        Open review
      </button>
      <button aria-pressed={open} onClick={() => jali.docks.toggle("comments")}>
        Comments
      </button>
    </header>
  );
}

createRoot(document.getElementById("root")!).render(
  <JaliRoot jali={jali}>
    <Bar />
    <JaliView />
  </JaliRoot>,
);
