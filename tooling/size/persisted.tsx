/** A list, a detail pane and a pair of editor tabs, saved on this device (#145). */
import { createRoot } from "react-dom/client";
import { createJali, row, tabs } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import { persistLayout } from "jali-layout/persist";
import "jali-layout/base.css";

const list = definePane("list", { title: "List", Component: () => <p>List</p> });
const detail = definePane("detail", { title: "Detail", Component: () => <p>Detail</p> });
const editor = definePane("editor", {
  params: { id: Number },
  title: ({ id }) => "Editor " + id,
  Component: ({ params }) => <textarea aria-label={"Editor " + params.id} />,
});
const jali = createJali({
  panes: [list, detail, editor],
  layout: row(list({}), detail({}), tabs(editor({ id: 1 }), editor({ id: 2 }))),
  features: [persistLayout()],
});
createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
