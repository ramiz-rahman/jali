import { createRoot } from "react-dom/client";
import { createJali } from "jali-layout";
import { persistLayout } from "jali-layout/persist";
import { definePane, JaliRoot, usePaneState, useUnsaved } from "jali-layout/react";
import "./app.css";
import "jali-layout/styles.css";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component({ params, openBeside }) {
    const [draft, setDraft] = usePaneState("draft", "");
    useUnsaved(draft.length > 0 && "an unfinished note");
    const next = params.id + 1;
    return (
      <div className="note">
        <label>
          Draft {params.id}
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <button onClick={() => openBeside(note({ id: next }))}>Open note {next}</button>
      </div>
    );
  },
});

const jali = createJali({
  id: "local-notes",
  panes: [note],
  layout: note({ id: 1 }),
  features: [persistLayout()],
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} className="app" />);
