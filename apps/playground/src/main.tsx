import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LiteRoot, pane, row, tabs } from "jali-layout/lite";
import "jali-layout/lite.css";
import "./style.css";
import { Editor } from "./Editor";
import { examples, type Files } from "./samples";
import { Preview } from "./PreviewPane";
import { Toolbar, StatusBar } from "./Toolbar";
import { download, readLink, share } from "./project";
import runtime from "virtual:preview";

const slot = (id: string) => pane({ kind: "panel", params: {} }, { id });
const editors = tabs(slot("code"), slot("css"));
// On a phone everything folds into one group, which shows its first pane: the running example, then its code.
const phone = window.matchMedia("(max-width: 640px)").matches;
const layout = phone ? row(slot("preview"), editors) : row(editors, slot("preview"));

// Only the constant runtime is executable markup. Source is escaped JSON, compiled
// inside a fresh sandbox with no access to the site's cookies, storage or DOM.
function frame(files: Files) {
  const data = JSON.stringify({ code: files.code, css: files.css }).replaceAll("<", "\\u003c");
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<style>body{font:15px system-ui}#error{position:fixed;inset:auto 0 0;margin:0;padding:16px;background:#fff0eb;color:#8c281c;white-space:pre-wrap;overflow-wrap:anywhere;max-height:60%;overflow:auto;z-index:9999}</style>
</head><body><div id="root"></div><pre id="error" role="alert" hidden></pre>
<script type="application/json" id="files">${data}</script>
<script>${runtime.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
}

const requested = new URLSearchParams(location.search).get("example");
const sample = examples.find((e) => e.id === requested) ?? examples[0]!;
const original = { code: sample.code, css: sample.css };
function initialise() {
  if (!location.hash) return { files: original, message: "", shared: false };
  try {
    return {
      files: readLink(location.hash),
      message: "Review both files before running shared code.",
      shared: true,
    };
  } catch {
    return {
      files: original,
      message: "Invalid link. Showing the original example.",
      shared: false,
    };
  }
}
const start = initialise();

function statusMessage(message: string, paused: boolean) {
  return message || (paused ? "Review shared code before running." : "");
}

function App() {
  const [files, setFiles] = useState(start.files);
  const [revision, bump] = useState(0);
  const [preview, setPreview] = useState(() => (start.shared ? "" : frame(start.files)));
  const [message, notify] = useState(start.message);
  const [manual, setManual] = useState("");
  const [paused, setPaused] = useState(start.shared);
  const timer = useRef<number | undefined>(undefined);
  const dirty = files.code !== original.code || files.css !== original.css;
  useEffect(() => {
    const loadHash = () => location.reload();
    window.addEventListener("hashchange", loadHash);
    return () => window.removeEventListener("hashchange", loadHash);
  }, []);
  function run(next: Files) {
    clearTimeout(timer.current);
    setPreview(frame(next));
    setPaused(false);
    notify("");
  }
  function edit(key: keyof Files, value: string) {
    const next = { ...files, [key]: value };
    setFiles(next);
    setManual("");
    if (paused) return;
    notify("Updating…");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => run(next), 500);
  }
  function reset() {
    if (dirty && !window.confirm("Discard edits and restore the original example?")) return;
    history.replaceState(null, "", location.pathname + location.search);
    setFiles(original);
    bump((n) => n + 1);
    setManual("");
    run(original);
  }
  async function copy() {
    let url: string;
    try {
      url = share(files);
    } catch (error) {
      notify(String(error));
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      notify("Link copied. It includes both files.");
    } catch {
      setManual(url);
      notify("Copy the selected link.");
    }
  }
  return (
    <>
      <Toolbar
        example={sample.id}
        dirty={dirty}
        reset={reset}
        share={() => void copy()}
        download={() => download(files)}
        run={paused ? () => run(files) : undefined}
      />
      {manual && (
        <input aria-label="Share link" value={manual} readOnly ref={(el) => el?.select()} />
      )}
      <main>
        <LiteRoot
          initial={layout}
          minWidth={310}
          panels={{
            code: {
              title: "main.tsx",
              content: (
                <Editor
                  key={"ts" + revision}
                  name="main.tsx"
                  text={files.code}
                  edit={(v) => edit("code", v)}
                />
              ),
            },
            css: {
              title: "app.css",
              content: (
                <Editor
                  key={"css" + revision}
                  name="app.css"
                  text={files.css}
                  edit={(v) => edit("css", v)}
                />
              ),
            },
            preview: {
              title: "Preview",
              content: <Preview html={preview} revision={revision} />,
            },
          }}
        />
      </main>
      <StatusBar guide={sample.guide} message={statusMessage(message, paused)} />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
