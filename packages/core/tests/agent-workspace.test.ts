import { expect, test } from "vite-plus/test";
import { sessionParams, workspaceTools } from "../../../examples/data-studio/src/agent-tools";
import { createJali, memoryStorage, pane, row } from "@jali/core";

test("generated tools refuse unknown sessions and respect the host's movement rules", () => {
  const ref = (p: { session: string }) => ({ kind: "log", params: p });
  const kind = { kind: "log", params: sessionParams, ref, title: "Logs" };
  const jali = createJali({
    panes: [kind],
    layout: row(
      pane(ref({ session: "Search" }), { id: "first" }),
      pane(ref({ session: "Tests" }), { id: "second" }),
    ),
    storage: memoryStorage(),
    allow: { move: false },
  });
  const tools = workspaceTools(jali, [kind], ["openBeside", "move"]);
  expect(tools[0]!.inputSchema.properties.params).toEqual(
    sessionParams["~standard"].jsonSchema.input({ target: "draft-07" }),
  );
  expect(tools[0]!.execute({ pane: "first", params: { session: "unknown" } })).toMatchObject({
    ok: false,
    reason: "invalid",
  });
  expect(tools[1]!.execute({ pane: "first", direction: "right" })).toMatchObject({
    ok: false,
    reason: "not-allowed",
  });
  expect(workspaceTools(jali, [kind], [])).toEqual([]);
});
