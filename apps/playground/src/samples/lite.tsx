import { createRoot } from "react-dom/client";
import { LiteRoot, pane, row, tabs } from "jali-layout/lite";
import "jali-layout/lite.css";
import { Manuscript } from "./manuscript";

const panel = (id: string) => pane({ kind: "panel", params: {} }, { id });
const initial = row(panel("draft"), tabs(panel("review"), panel("history")));

createRoot(document.getElementById("root")!).render(
  <LiteRoot
    initial={initial}
    panels={{
      draft: { title: "Draft", content: <Manuscript title="Draft" /> },
      review: { title: "Review", content: <Manuscript title="Review" /> },
      history: { title: "History", content: <Manuscript title="History" /> },
    }}
  />,
);
