import { createRoot } from "react-dom/client";
import { pane } from "jali-layout";
import { definePane } from "jali-layout/react";
import { createTestJali } from "jali-layout/testing";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: () => null,
});

const { jali } = createTestJali({
  panes: [note],
  layout: pane(note({ id: 1 }), { id: "first" }),
  size: { width: 1200, height: 800 },
});

const result = jali.actions.openBeside("first", note({ id: 2 }));
const focused = jali.get().view.focused;
if (!result.ok || focused !== "first") throw new Error("Expected focus to stay in the first pane.");

createRoot(document.getElementById("root")!).render(
  <main>
    <h2>Passed</h2>
    <p>Focus stayed in the first pane.</p>
    {jali.model().panes.map((p) => (
      <p key={p.id}>
        {p.title} · {p.where}
      </p>
    ))}
  </main>,
);
