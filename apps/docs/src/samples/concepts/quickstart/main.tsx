import { createRoot } from "react-dom/client";
import { JaliRoot } from "jali-layout/react";
import "./app.css"; // first: it names the cascade layers
import "jali-layout/styles.css";
import { jali } from "./jali";

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} className="app" />);
