import { useState } from "react";
import { createRoot } from "react-dom/client";
import { createJali, pane, row } from "jali-layout";
import {
  definePane,
  JaliRoot,
  JaliView,
  useActivity,
  useJali,
  useJaliState,
  type PaneProps,
} from "jali-layout/react";
import { floats } from "jali-layout/floats";
import "jali-layout/floats.css";
import { palette } from "jali-layout/palette";
import { urlSync } from "jali-layout/url";
import "jali-layout/base.css";
import "jali-layout/dialogs.css";
import { sessionParams, workspaceTools } from "./agent-tools";

const diff = definePane("diff", {
  params: sessionParams,
  title: ({ session }) => session + " diff",
  Component: ({ params }) => (
    <article>
      <h2>{params.session} · changes</h2>
      <pre>{"- return rows\n+ return rows.slice(0, limit)"}</pre>
    </article>
  ),
});
const log = definePane("log", {
  params: sessionParams,
  title: ({ session }) => session + " log",
  Component: ({ params }) => (
    <article>
      <h2>{params.session} · checks</h2>
      <pre>
        $ pnpm test{"\n"}✓ Empty results{"\n"}✓ Result limits
      </pre>
    </article>
  ),
});
const kinds = [diff, log].map((ref) => {
  if (ref.params !== sessionParams) throw new Error("Expected a session kind");
  return { kind: ref.kind, params: sessionParams, ref };
});

const sessionCopy = (working: boolean) =>
  working
    ? { state: "WORKING", text: "Running the checks.", action: "Request review" }
    : {
        state: "NEEDS YOU",
        text: "I capped the list. Can you review the diff?",
        action: "Approve changes",
      };

function Session({ params, node }: PaneProps<typeof sessionParams>) {
  const jali = useJali();
  const [working, setWorking] = useState(params.session === "Tests");
  const copy = sessionCopy(working);
  useActivity(working ? "working" : "needs-you");
  const [reply, setReply] = useState("");
  const tools = workspaceTools(jali, kinds, ["openBeside", "move"]);
  function call(name: string, id = node.id) {
    const tool = tools.find((t) => t.name === name)!;
    const result = tool.execute(
      name === "move" ? { pane: id, direction: "right" } : { pane: id, params },
    );
    setReply(name + " → " + JSON.stringify(result));
  }
  return (
    <article>
      <small>{copy.state}</small>
      <h2>{params.session}</h2>
      <p>
        <b>You</b> · Check the result limit.
      </p>
      <p>
        <b>Agent</b> · {copy.text}
      </p>
      <button onClick={() => call("open_diff")}>Show diff</button>
      <button onClick={() => call("open_log")}>Show log</button>
      <button onClick={() => call("move")}>Move right</button>
      <button onClick={() => setWorking(!working)}>{copy.action}</button>
      <p role="status">{reply}</p>
      <details>
        <summary>Tool definitions</summary>
        <pre>{JSON.stringify(tools, null, 2)}</pre>
      </details>
    </article>
  );
}
const chat = definePane("chat", {
  params: sessionParams,
  title: ({ session }) => session + " agent",
  width: { min: 290 },
  Component: Session,
});
const jali = createJali({
  panes: [chat, diff, log],
  layout: row(
    ...["Search", "Billing", "Tests"].map((session) =>
      pane(chat({ session }), { id: session.toLowerCase() }),
    ),
  ),
  features: [palette(), urlSync(), floats()],
});
function Status() {
  const count = useJaliState(
    (s) => Object.values(s.activity).filter((a) => a === "needs-you" || a === "error").length,
  );
  return (
    <header className="sessions">
      <strong>Review desk</strong>
      <span>Local simulation</span>
      <button disabled={!count} onClick={() => jali.actions.focusNext({ activity: "needs-you" })}>
        Next waiting ({count})
      </button>
    </header>
  );
}
createRoot(document.getElementById("root")!).render(
  <JaliRoot jali={jali} className="desk">
    <Status />
    <JaliView />
  </JaliRoot>,
);
