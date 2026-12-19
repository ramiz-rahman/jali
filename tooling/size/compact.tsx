/** Same saved layout as persisted.tsx, with the compact React renderer and app-provided controls. */
import { createJali, row, tabs } from "jali-layout";
import { persistLayout } from "jali-layout/persist";
import { CompactRoot } from "jali-layout/compact";
import { createRoot } from "react-dom/client";
import "jali-layout/compact.css";
const list = { kind: "list", title: "List" };
const detail = { kind: "detail", title: "Detail" };
const editor = {
  kind: "editor",
  params: { id: Number },
  title: ({ id }: { id: number }) => "Editor " + id,
};
const edit = (id: number) => ({ kind: "editor", params: { id } });
const jali = createJali({
  panes: [list, detail, editor],
  layout: row({ kind: "list", params: {} }, { kind: "detail", params: {} }, tabs(edit(1), edit(2))),
  features: [persistLayout()],
});
createRoot(document.getElementById("root")!).render(
  <CompactRoot jali={jali} label="Panes">
    {(p) => (p.ref.kind === "editor" ? <textarea aria-label={p.title} /> : <p>{p.title}</p>)}
  </CompactRoot>,
);
