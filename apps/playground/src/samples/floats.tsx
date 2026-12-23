import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { floats } from "jali-layout/floats";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/base.css";
import "jali-layout/floats.css";
import { Manuscript } from "./manuscript";

const draft = definePane("draft", {
  title: "Draft",
  width: { min: 260 },
  Component: () => <Manuscript title="Draft" />,
});
const review = definePane("review", {
  title: "Review",
  Component: () => <Manuscript title="Review" />,
});

// Choose Float in a pane's header, then drag the pane by its header.
const jali = createJali({
  panes: [draft, review],
  layout: row(draft(), review()),
  features: [floats()],
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
