/** Fixed launch notes without the database or full instance. Also the Lite size fixture. */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { LiteRoot, row, pane, tabs, type LitePanel } from "jali-layout/lite";
import "jali-layout/lite.css";

const slot = (id: string) => pane({ kind: "panel", params: {} }, { id });
const initial = row(slot("list"), slot("detail"), tabs(slot("one"), slot("two")));
const launches = ["Sputnik 1", "Vostok 1", "Apollo 11"];
const notes = (title: string): LitePanel => ({
  title,
  content: <textarea aria-label={title} placeholder="Write a note for this session" />,
});

function LaunchNotes() {
  const [selected, select] = useState(0);
  return (
    <LiteRoot
      initial={initial}
      storageKey="launch-notes-layout"
      dir={document.documentElement.dir === "rtl" ? "rtl" : "ltr"}
      panels={{
        list: {
          title: "Launches",
          content: (
            <nav aria-label="Launches">
              {launches.map((name, i) => (
                <button key={name} aria-pressed={selected === i} onClick={() => select(i)}>
                  {name}
                </button>
              ))}
            </nav>
          ),
        },
        detail: {
          title: "Detail",
          content: (
            <article>
              <h2>{launches[selected]}</h2>
              <p>
                {
                  [
                    "First artificial satellite",
                    "First human spaceflight",
                    "First crewed Moon landing",
                  ][selected]
                }
              </p>
            </article>
          ),
        },
        one: notes("Notes"),
        two: notes("Questions"),
      }}
    />
  );
}
createRoot(document.getElementById("root")!).render(<LaunchNotes />);
