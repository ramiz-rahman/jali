/** The tabbed Workspace from react-resizable-panels, measured separately from Group. */
import { createRoot } from "react-dom/client";
import {
  normalizeWorkspaceModel,
  Workspace,
  type WorkspaceModelInput,
} from "react-resizable-panels";

const tab = (id: string) => ({ id, title: id, data: id });
const model: WorkspaceModelInput<string> = {
  version: 1,
  root: {
    type: "split",
    orientation: "horizontal",
    children: [
      { type: "tabset", tabs: [tab("List")] },
      { type: "tabset", tabs: [tab("Detail")] },
      { type: "tabset", tabs: [tab("Editor 1"), tab("Editor 2")] },
    ],
  },
};
const key = "size-workspace";
function initial() {
  try {
    return (
      normalizeWorkspaceModel<string>(JSON.parse(localStorage.getItem(key) ?? "null")) ?? model
    );
  } catch {
    return model;
  }
}

createRoot(document.getElementById("root")!).render(
  <Workspace
    defaultModel={initial()}
    style={{ height: "100vh" }}
    renderTabContent={({ data }) =>
      String(data).startsWith("Editor") ? <textarea aria-label={data} /> : <p>{data}</p>
    }
    onModelChanged={(next) => localStorage.setItem(key, JSON.stringify(next))}
  />,
);
