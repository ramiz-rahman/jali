import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { EditorView } from "@codemirror/view";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { oneDark } from "@codemirror/theme-one-dark";

export function Editor({
  text,
  name,
  edit,
}: {
  text: string;
  name: string;
  edit: (value: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const initial = useRef(text);
  const change = useRef(edit);
  change.current = edit;
  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: initial.current,
      extensions: [
        basicSetup,
        oneDark,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": name, tabindex: "0" }),
        name.endsWith(".css") ? css() : javascript({ jsx: true, typescript: true }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) change.current(update.state.doc.toString());
        }),
      ],
    });
    return () => view.destroy();
  }, [name]);
  return <div className="editor" ref={host} />;
}
