import { createRoot } from "react-dom/client";
import { DockviewReact, themeLight } from "dockview-react";
import "dockview-react/dist/styles/dockview.css";

const components = {
  note: ({ api }) => <textarea aria-label={api.id} />,
};
function onReady({ api }) {
  api.addPanel({ id: "Draft", component: "note" });
  api.addPanel({
    id: "Review",
    component: "note",
    position: { referencePanel: "Draft", direction: "right" },
  });
}
createRoot(document.getElementById("root")).render(
  <DockviewReact components={components} onReady={onReady} theme={themeLight} />,
);
