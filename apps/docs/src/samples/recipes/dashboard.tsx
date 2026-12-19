import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { persistLayout } from "jali-layout/persist";
import { urlSync } from "jali-layout/url";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/styles.css";
import "./app.css";

const report = definePane("report", {
  params: { name: String },
  title: ({ name }) => name,
  Component: ({ params, openBeside }) =>
    params.name === "Refunds" ? (
      <p>Refunds this month</p>
    ) : (
      <button onClick={() => openBeside(report({ name: "Refunds" }))}>
        Compare {params.name} with refunds
      </button>
    ),
});

const jali = createJali({
  id: "sales-dashboard",
  panes: [report],
  layout: row(report({ name: "Orders" }), report({ name: "Revenue" })),
  features: [persistLayout(), urlSync({ sizes: "link" })],
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
