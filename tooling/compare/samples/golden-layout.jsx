import { createRoot } from "react-dom/client";
import { GoldenLayout } from "golden-layout";
import "golden-layout/dist/css/goldenlayout-base.css";
import "golden-layout/dist/css/themes/goldenlayout-light-theme.css";

const layout = new GoldenLayout(document.getElementById("root"));
function start() {
  layout.registerComponentFactoryFunction("note", (container, state) => {
    const root = createRoot(container.element);
    root.render(<textarea aria-label={state.name} />);
    container.on("destroy", () => root.unmount());
  });
  layout.loadLayout({
    root: {
      type: "row",
      content: ["Draft", "Review"].map((name) => ({
        type: "component",
        componentType: "note",
        title: name,
        componentState: { name },
      })),
    },
  });
}
if (layout.isInitialised) start();
else layout.on("initialised", start);
window.addEventListener("resize", () => layout.setSize(innerWidth, innerHeight));
