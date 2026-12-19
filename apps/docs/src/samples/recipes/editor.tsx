import { createRoot } from "react-dom/client";
import { createJali, row, column, tabs, pane } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/styles.css";
import "./app.css";

const file = definePane("file", {
  params: { name: String },
  title: ({ name }) => name,
  width: { min: 320 },
  Component: ({ params }) => <textarea aria-label={params.name} />,
});

const files = definePane("files", {
  title: "Files",
  width: { min: 160 },
  Component: ({ openBeside }) => (
    <button onClick={() => openBeside(file({ name: "styles.css" }))}>Open styles.css</button>
  ),
});

const output = definePane("output", {
  title: "Terminal",
  Component: () => <pre>Build complete</pre>,
});

const jali = createJali({
  panes: [files, file, output],
  layout: row(
    pane(files(), { px: 220 }),
    column(
      tabs(file({ name: "main.tsx" }), file({ name: "app.tsx" })),
      pane(output(), { px: 180 }),
    ),
  ),
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
