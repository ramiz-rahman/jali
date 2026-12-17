import { createRoot } from "react-dom/client";
import { createJali, memoryStorage, row, pane, tabs } from "jali-layout";
import { JaliRoot, definePane } from "jali-layout/react";
import "jali-layout/base.css";

let renders = 0;
const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => "Note " + id,
  width: { min: 140 },
  Component: ({ params }) => {
    renders++;
    return <input data-note={params.id} defaultValue={String(params.id)} />;
  },
});
function mount(count: number, fold: boolean) {
  const root = document.getElementById("root")!;
  const items = Array.from({ length: count }, (_, id) => pane(note({ id }), { id: "p" + id }));
  const j = createJali({
    panes: [note],
    layout: fold ? row(...items) : row(items[0], tabs(...items.slice(1))),
    size: { width: root.clientWidth, height: root.clientHeight },
    storage: memoryStorage(),
    moveFocus: false,
  });
  const app = createRoot(root);
  renders = 0;
  app.render(<JaliRoot jali={j} />);
  return {
    renders: () => renders,
    dispose() {
      app.unmount();
      j.destroy();
    },
  };
}
Object.assign(window, { mount });
