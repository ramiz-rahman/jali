import { createRoot } from "react-dom/client";
import { column, createJali, memoryStorage, pane, row } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { JaliRoot, definePane } from "jali-layout/react";
import "jali-layout/styles.css";

let renders = 0;

const panel = definePane("panel", {
  params: { id: Number },
  title: ({ id }) => `Panel ${id}`,
  width: { min: 120 },
  height: { min: 90 },
  Component: ({ params }) => {
    renders++;
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          padding: 8,
          height: "100%",
          boxSizing: "border-box",
        }}
      >
        <h3 style={{ margin: 0, fontSize: 13 }}>Panel {params.id}</h3>
        <textarea
          data-panel={params.id}
          aria-label={`Panel ${params.id} notes`}
          defaultValue={`Panel ${params.id}`}
          style={{ flex: 1, minHeight: 0, resize: "none" }}
        />
      </div>
    );
  },
});

function mountGrid(cols = 8, rows = 8) {
  const root = document.getElementById("root")!;
  const columns = Array.from({ length: cols }, (_, c) =>
    column(
      ...Array.from({ length: rows }, (_, r) => {
        const id = c * rows + r + 1;
        return pane(panel({ id }), { id: `p${id}` });
      }),
    ),
  );
  const jali = createJali({
    panes: [panel],
    layout: row(...columns),
    features: defaultFeatures(),
    size: { width: root.clientWidth, height: root.clientHeight },
    settings: { paneCap: cols * rows },
    storage: memoryStorage(),
    moveFocus: false,
  });
  const app = createRoot(root);
  renders = 0;
  app.render(<JaliRoot jali={jali} />);
  return {
    renders: () => renders,
    dispose() {
      app.unmount();
      jali.destroy();
    },
  };
}

Object.assign(window, { mountGrid });
