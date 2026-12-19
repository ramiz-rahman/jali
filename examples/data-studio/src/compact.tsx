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
  features: [persistLayout({ key: "compact-editors" })],
});
createRoot(document.getElementById("root")!).render(
  <CompactRoot jali={jali} label="Panes">
    {(p) => {
      if (p.ref.kind === "list")
        return (
          <article>
            <h2>List</h2>
            <button onClick={() => jali.actions.openBeside(p.id, edit(3))}>Open editor 3</button>
            <button onClick={() => jali.actions.resetLayout()}>Reset layout</button>
          </article>
        );
      if (p.ref.kind === "detail")
        return (
          <article>
            <h2>Detail</h2>
            <p>
              Switch editors with the pane toolbar. This device remembers the layout. Drafts last
              until reload.
            </p>
          </article>
        );
      return (
        <article key={p.title}>
          <h2>{p.title}</h2>
          <textarea aria-label={p.title} placeholder="Write a draft" />
          <button onClick={() => jali.actions.close(p.id)}>Close {p.title}</button>
        </article>
      );
    }}
  </CompactRoot>,
);
