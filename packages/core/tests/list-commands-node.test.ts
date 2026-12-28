// @vitest-environment node
/**
 * The command list in a plain script or on a server, where there is no `document` (#229): a script prints an app's keys
 * from it.
 */
import { expect, it } from "vite-plus/test";
import { createJali, listCommands, runCommand } from "@jali/core";
import { defaultFeatures } from "./fixtures/features";

it("lists every command with its keys, and runs one, without a document", () => {
  expect("document" in globalThis).toBe(false);
  const jali = createJali({
    panes: [{ kind: "note", title: "Note" }],
    layout: { kind: "note", params: {} },
    features: defaultFeatures(),
  });
  const list = listCommands(jali);
  expect(list.find((c) => c.id === "pane.putBack")).toMatchObject({ disabled: true });
  expect(list.find((c) => c.id === "pane.close")?.keys).not.toBe("");
  expect(runCommand(jali, "pane.putBack")).toBe(false);
});
