import { createRoot } from "react-dom/client";
import { createJali, row, column, tabs, pane } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/styles.css";

const source: Record<string, string> = {
  "main.tsx":
    'import { App } from "./app";\nimport { createRoot } from "react-dom/client";\n\ncreateRoot(document.getElementById("root")!).render(<App />);',
  "app.tsx": "export function App() {\n  return <h1>Hello, Jali</h1>;\n}",
  "styles.css": "body {\n  margin: 0;\n  font-family: system-ui;\n}",
};

const file = definePane("file", {
  params: { name: String },
  title: ({ name }) => name,
  width: { min: 320 },
  Component: ({ params }) => (
    <textarea
      className="source"
      spellCheck={false}
      defaultValue={source[params.name]}
      aria-label={params.name}
    />
  ),
});

const files = definePane("files", {
  title: "Files",
  width: { min: 160 },
  Component: ({ openBeside }) => (
    <nav aria-label="Project files">
      <strong>src</strong>
      {Object.keys(source).map((name) => (
        <button key={name} onClick={() => openBeside(file({ name }))}>
          <span>{name.endsWith(".css") ? "#" : "‹›"}</span>
          {name}
        </button>
      ))}
    </nav>
  ),
});

const output = definePane("output", {
  title: "Terminal",
  Component: () => <pre className="terminal">{"$ npm run build\n✓ Build complete"}</pre>,
});

const editors = tabs(file({ name: "main.tsx" }), file({ name: "app.tsx" }));
const jali = createJali({
  panes: [files, file, output],
  layout: row(pane(files(), { px: 220 }), column(editors, pane(output(), { px: 180 }))),
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
