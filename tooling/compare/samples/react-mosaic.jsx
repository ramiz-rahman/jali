import { createRoot } from "react-dom/client";
import { Mosaic, MosaicWindow } from "react-mosaic-component";
import "react-mosaic-component/react-mosaic-component.css";

createRoot(document.getElementById("root")).render(
  <Mosaic
    initialValue={{ type: "split", direction: "row", children: ["Draft", "Review"] }}
    renderTile={(id, path) => (
      <MosaicWindow path={path} title={id}>
        <textarea aria-label={id} />
      </MosaicWindow>
    )}
  />,
);
