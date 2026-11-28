/** Data Studio's layouts to start from (the bar's presets and ⌘K "Layout: …"). */
import { column, pane, row, type PresetOptions } from "jali-layout";
import { catalogKind } from "../panes/kinds/catalog";
import { chartKind } from "../panes/kinds/chart";
import { erKind } from "../panes/kinds/er";
import { LAUNCHES_BY_DECADE_SQL, queryKind } from "../panes/kinds/query";
import { recordKind } from "@jali-examples/shared/panes/kinds/record";
import { relatedKind } from "@jali-examples/shared/panes/kinds/related";
import { structureKind } from "../panes/kinds/structure";
import { tableKind } from "@jali-examples/shared/panes/kinds/table";

const table = (name: string) => tableKind({ table: name });
const record = (name: string, id: string) => recordKind({ table: name, id });

// Where the chains start: the first orbital launch, Sputnik 1, its rocket, and the bureau that built both.
const SPUTNIK_LAUNCH = "1957 ALP";
const SPUTNIK = "S00002";
const SPUTNIK_ROCKET = "Sputnik 8K71PS";
const KOROLEV_BUREAU = "OKB1";

// Ids are spelled out: links and saved layouts name panes by id.
export const dataStudioPresets: PresetOptions[] = [
  {
    id: "one-table",
    label: "One table",
    layout: () =>
      row(
        { id: "r" },
        pane(catalogKind(), { id: "catalog", px: 280 }),
        pane(table("launches"), { id: "launches", linkedTo: "catalog", follows: true }),
      ),
  },
  {
    id: "launch-chain",
    label: "Launch → rocket chain",
    layout: () =>
      row(
        { id: "r" },
        pane(table("launches"), { id: "launches", weight: 1.4 }),
        pane(record("launches", SPUTNIK_LAUNCH), {
          id: "launch",
          linkedTo: "launches",
          follows: true,
        }),
        pane(record("rockets", SPUTNIK_ROCKET), {
          id: "rocket",
          linkedTo: "launch",
          follows: true,
        }),
      ),
  },
  {
    id: "query-chart",
    label: "Query + chart + inspector",
    layout: () =>
      row(
        { id: "r" },
        column(
          { id: "c", weight: 1.6 },
          pane(queryKind({ sql: LAUNCHES_BY_DECADE_SQL, autorun: true }), { id: "query" }),
          pane(chartKind({ runId: "" }), { id: "chart", linkedTo: "query", follows: true }),
        ),
        pane(structureKind({ table: "launches" }), { id: "inspector" }),
      ),
  },
  {
    id: "stress-10",
    label: "Ten panes",
    layout: () =>
      row(
        { id: "r" },
        pane(table("launches"), { id: "s1" }),
        pane(record("launches", SPUTNIK_LAUNCH), { id: "s2", linkedTo: "s1", follows: true }),
        pane(record("rockets", SPUTNIK_ROCKET), { id: "s3", linkedTo: "s2" }),
        column(
          { id: "c1" },
          pane(
            relatedKind({
              table: "satellites",
              column: "launch_id",
              value: SPUTNIK_LAUNCH,
              label: "Satellites it carried",
            }),
            { id: "s4", linkedTo: "s2" },
          ),
          pane(record("satellites", SPUTNIK), { id: "s5" }),
        ),
        pane(record("organisations", KOROLEV_BUREAU), { id: "s6", linkedTo: "s5" }),
        column(
          { id: "c2" },
          pane(
            relatedKind({
              table: "launches",
              column: "rocket_id",
              value: SPUTNIK_ROCKET,
              label: "Launches of this rocket",
            }),
            { id: "s7" },
          ),
          pane(table("organisations"), { id: "s8" }),
        ),
        pane(structureKind({ table: "satellites" }), { id: "s9" }),
        pane(erKind({ table: "launches" }), { id: "s10" }),
      ),
  },
];

/** The layout Data Studio opens on. */
export const DEFAULT_PRESET = "launch-chain";
