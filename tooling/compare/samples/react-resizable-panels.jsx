import { createRoot } from "react-dom/client";
import { Group, Panel, Separator } from "react-resizable-panels";

createRoot(document.getElementById("root")).render(
  <Group orientation="horizontal">
    <Panel id="draft">
      <textarea aria-label="Draft" />
    </Panel>
    <Separator style={{ flexBasis: 4, background: "silver" }} />
    <Panel id="review">
      <textarea aria-label="Review" />
    </Panel>
  </Group>,
);
