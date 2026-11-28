import type { Pane } from "jali-layout/react";
import { catalogKind } from "../panes/kinds/catalog";
import { tableKind } from "@jali-examples/shared/panes/kinds/table";
import { recordKind } from "@jali-examples/shared/panes/kinds/record";
import { relatedKind } from "@jali-examples/shared/panes/kinds/related";
import { queryKind } from "../panes/kinds/query";
import { chartKind } from "../panes/kinds/chart";
import { structureKind } from "../panes/kinds/structure";
import { erKind } from "../panes/kinds/er";
import { launcherKind } from "../panes/kinds/launcher";

/** Data Studio's pane kinds. */
export const dataStudioKinds: readonly Pane[] = [
  catalogKind,
  tableKind,
  recordKind,
  relatedKind,
  queryKind,
  chartKind,
  structureKind,
  erKind,
];
/** What Split and "New tab here" open in Data Studio. */
export { launcherKind as dataStudioLauncher };
export { dataStudioPresets, DEFAULT_PRESET } from "./presets";
