import { TreeViewIcon } from "@phosphor-icons/react/dist/csr/TreeView";
import { definePane, type PaneProps } from "jali-layout/react";
import { useTableInfo } from "@jali-examples/shared/data/hooks";
import type { TableInfo } from "@jali-examples/shared/data/types";
import { formatCount } from "@jali-examples/shared/panes/format";
import { tableRef } from "@jali-examples/shared/data/refs";
import { Shell } from "@jali-examples/shared/ui/atoms/states";
import { Loaded } from "@jali-examples/shared/ui/molecules/Loaded";
import { erKind } from "./er";
import "./structure.css";

function StructurePane({ params, paused, openBeside }: PaneProps<{ table: string }>) {
  const info = useTableInfo(params.table, paused);
  return (
    <Loaded queries={[info]} value={info.data} gone={`Table "${params.table}"`}>
      {(info) => <Structure info={info} openBeside={openBeside} />}
    </Loaded>
  );
}

/** A table's columns, their types and keys, and the tables that point at it. */
function Structure({ info, openBeside }: { info: TableInfo; openBeside: PaneProps["openBeside"] }) {
  const table = info.name;
  return (
    <Shell>
      {/* The header names the table; the bar says how big it is and where to go from it. Type says which columns may be
          null, so Keys holds only keys. */}
      <div className="pk-bar">
        <span className="grow pk-meta">
          <span className="pk-fig">{formatCount(info.rowCount)}</span>{" "}
          {info.rowCount === 1 ? "row" : "rows"}
        </span>
        <button className="pk-btn" onClick={() => openBeside(tableRef(table))}>
          Rows
        </button>
        <button className="pk-btn" onClick={() => openBeside(erKind({ table }))}>
          Relations
        </button>
      </div>
      <div className="pk-rec">
        <div role="table" aria-label={`${table} columns`}>
          <div
            role="row"
            className="pk-field pk-meta pk-head"
            style={{ gridTemplateColumns: "1.2fr 1fr 70px" }}
          >
            <span role="columnheader">Column</span>
            <span role="columnheader">Type</span>
            <span role="columnheader">Keys</span>
          </div>
          {info.columns.map((c) => (
            <div
              role="row"
              className="pk-field"
              key={c.name}
              style={{ gridTemplateColumns: "1.2fr 1fr 70px" }}
            >
              {/* What a key column references sits under its name, in the same cell: a row holds only its cells. */}
              <span role="cell">
                {c.name}
                {c.references && (
                  <span className="pk-meta" style={{ display: "block" }}>
                    references{" "}
                    <button
                      className="pk-link"
                      onClick={() =>
                        openBeside(structureKind({ table: c.references?.table ?? "" }))
                      }
                    >
                      {c.references.table}.{c.references.column}
                    </button>
                  </span>
                )}
              </span>
              <span role="cell" className="pk-mono pk-meta">
                {c.type.toLowerCase()}
                {c.nullable ? "" : " · not null"}
              </span>
              <span role="cell" style={{ display: "flex", gap: 4 }}>
                {c.primaryKey && <span className="pk-chip key">PK</span>}
                {c.references && <span className="pk-chip key">FK</span>}
              </span>
            </div>
          ))}
        </div>
        {info.referencedBy.length > 0 && (
          <>
            <div className="pk-sec">Referenced by</div>
            {info.referencedBy.map((r) => (
              <div className="pk-field" key={r.table + r.column}>
                <button
                  className="pk-link"
                  style={{ textAlign: "left" }}
                  onClick={() => openBeside(structureKind({ table: r.table }))}
                >
                  {r.table}
                </button>
                <span className="pk-mono pk-meta">{r.column}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </Shell>
  );
}

export const structureKind = definePane("structure", {
  params: { table: String },
  title: ({ table }) => `${table} structure`,
  icon: TreeViewIcon,
  width: { min: 380, comfortable: 440, max: 720 },
  height: { min: 240 },
  Component: StructurePane,
});
