import { createJali, pane, row } from "jali-layout";
import { urlSync } from "jali-layout/url";
import { defineWorkspaceElement, type JaliWorkspaceElement } from "jali-layout/vanilla";

defineWorkspaceElement();

const note = {
  kind: "note",
  params: { id: Number },
  title: ({ id }: { id: number }) => "Note " + id,
  width: { min: 280 },
};
const ref = (id: number) => ({ kind: "note", params: { id } });
const jali = createJali({
  panes: [note],
  layout: row(...[1, 2, 3].map((id) => pane(ref(id), { id: "note-" + id }))),
  inset: 0,
  features: [urlSync()],
});
const workspace = document.querySelector<JaliWorkspaceElement>("jali-workspace")!;
workspace.jali = jali;
workspace.renderPane = (p) => {
  const article = document.createElement("article");
  const title = document.createElement("h2");
  title.textContent = p.title;
  const editor = document.createElement("textarea");
  editor.setAttribute("aria-label", p.title);
  editor.placeholder = "Write a note…";
  const next = document.createElement("button");
  next.textContent = "Open the next note beside";
  next.onclick = () => {
    jali.actions.openBeside(p.id, ref(Number(p.ref.params.id) + 1));
  };
  article.append(title, editor, next);
  return article;
};
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    workspace.jali = null;
    workspace.renderPane = null;
    jali.destroy();
  });
