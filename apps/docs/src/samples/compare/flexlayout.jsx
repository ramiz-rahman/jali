import { createRoot } from "react-dom/client";
import { Layout, Model } from "flexlayout-react";
import "flexlayout-react/style/light.css";

const model = Model.fromJson({
  global: {},
  borders: [],
  layout: {
    type: "row",
    children: ["Draft", "Review"].map((name) => ({
      type: "tabset",
      children: [{ type: "tab", component: "note", name }],
    })),
  },
});
const factory = (node) => <textarea aria-label={node.getName()} />;
createRoot(document.getElementById("root")).render(<Layout model={model} factory={factory} />);
