import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { persistLayout } from "jali-layout/persist";
import { urlSync } from "jali-layout/url";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/styles.css";

const report = definePane("report", {
  params: { name: String },
  title: ({ name }) => name,
  Component: ({ params, openBeside }) => (
    <>
      <Report name={params.name} />
      {params.name !== "Refunds" && (
        <button className="action" onClick={() => openBeside(report({ name: "Refunds" }))}>
          Compare with refunds
        </button>
      )}
    </>
  ),
});

const orders = report({ name: "Orders" });
const revenue = report({ name: "Revenue" });
const jali = createJali({
  id: "sales-dashboard",
  panes: [report],
  layout: row(orders, revenue),
  features: [persistLayout(), urlSync({ sizes: "link" })],
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);

function Report({ name }: { name: string }) {
  const reports: Record<string, [string, number[]]> = {
    Orders: ["1,284", [35, 42, 38, 52, 48, 61, 54, 72, 65, 82, 73, 97]],
    Revenue: ["$86,420", [22, 38, 26, 48, 62, 52, 63, 65, 59, 79, 88, 94]],
    Refunds: ["$1,260", [75, 85, 64, 54, 69, 38, 55, 33, 39, 21, 42, 24]],
  };
  const [total, trend] = reports[name]!;
  return (
    <article className="report" data-report={name}>
      <small>Year to date</small>
      <h1>{total}</h1>
      <div className="chart" aria-label={name + " by month"} role="img">
        {trend.map((value, month) => (
          <i key={month} style={{ height: value + "%" }} />
        ))}
      </div>
      <footer>
        <span>Jan</span>
        <span>Jun</span>
        <span>Dec</span>
      </footer>
    </article>
  );
}
