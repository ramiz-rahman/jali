import { FileTextIcon } from "@phosphor-icons/react/dist/csr/FileText";
import { definePane, useActivity, type PaneProps } from "jali-layout/react";
import type { PaneActivity, ParamValue } from "jali-layout";
import { useState } from "react";
import type { TableInfo, Row } from "../../../data/types";
import { useNameOf, useTableInfo, useRecord, useRelated } from "../../../data/hooks";
import { singular, tableRef } from "../../../data/refs";
import { isLoading, type Gateable } from "../../../ui/lib/gate";
import { Shell } from "../../../ui/atoms/states";
import { Loaded } from "../../../ui/molecules/Loaded";
import { Field } from "./Field";
import { Related } from "./Related";
import { useFieldEditor, type FieldEditor } from "./useFieldEditor";
import { useLinkCursor } from "./useLinkCursor";

export { isEditable } from "./Field";

/** A record's id: a number, or text (a composite key is joined with ":"). Links keep whichever it was. */
const rowKey = (v: ParamValue): string | number => (typeof v === "number" ? v : String(v));

/** A record: its table and its id. */
export const recordParams = { table: String, id: rowKey };

export function RecordPane({
  params,
  node,
  paused,
  openBeside: openLink,
  select,
}: PaneProps<typeof recordParams>) {
  const table = params.table;
  const id = String(params.id);
  const cat = useTableInfo(table, paused);
  const rec = useRecord(table, id, { paused });
  const info = cat.data;
  const row = rec.data ?? undefined;
  // The lists that point here: Related records shows them, and the link cursor knows them.
  const related = useRelated(table, id, row ?? {}, { paused: paused || !row });
  const openBeside = useLinkCursor({
    node,
    table,
    id,
    info,
    row,
    lists: related.data,
    select,
    openLink,
  });
  const editor = useFieldEditor(table, id);
  // Which JSON values are shown whole, by column: kept as the record changes (J/K down a list).
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const toggle = (column: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (!n.delete(column)) n.add(column);
      return n;
    });

  useActivity(activityOf(rec, editor));

  return (
    <Loaded
      queries={[cat, rec]}
      value={info && row ? { info, row } : undefined}
      gone={goneOf(table, id, info)}
      onRetry={() => {
        void rec.refetch();
      }}
    >
      {({ info, row }) => (
        <RecordBody
          table={table}
          id={id}
          info={info}
          row={row}
          editor={editor}
          open={open}
          toggle={toggle}
          related={related}
          openBeside={openBeside}
        />
      )}
    </Loaded>
  );
}

/** What the record pane is doing: saving, reading its record, or failed at either. */
function activityOf(rec: Gateable, editor: FieldEditor): PaneActivity {
  if (editor.pending) return "working";
  if (isLoading(rec)) return "loading";
  return rec.isError || editor.failed ? "error" : "idle";
}

/** What isn't there: the table, else the record. */
const goneOf = (table: string, id: string, info: TableInfo | undefined) =>
  info ? `${singular(table)} ${id}` : `Table "${table}"`;

function RecordBody({
  table,
  id,
  info,
  row,
  editor,
  open,
  toggle,
  related,
  openBeside,
}: {
  table: string;
  id: string;
  info: TableInfo;
  row: Row;
  editor: FieldEditor;
  open: Set<string>;
  toggle(column: string): void;
  related: ReturnType<typeof useRelated>;
  openBeside: PaneProps["openBeside"];
}) {
  const nameOf = useNameOf();
  // The header says which record ("customer 1"); the body adds its name, when it has one, rather than say that again.
  const named = nameOf(table, row);
  // A record whose id is its name (a rocket, "Sputnik 8K71PS") is named by the header already.
  const name = named !== null && String(named) !== id ? named : null;
  return (
    <Shell>
      <div className="pk-bar">
        <div className="grow">
          {name !== null && <div className="pk-name pk-ellipsis">{String(name)}</div>}
          <div className="pk-meta">
            In{" "}
            <button className="pk-link" onClick={() => openBeside(tableRef(table))}>
              {table}
            </button>
          </div>
        </div>
      </div>
      {editor.saveError && (
        <div
          role="alert"
          className="pk-meta"
          style={{ padding: "6px 14px", color: "var(--red, #B42318)" }}
        >
          Could not save: {editor.saveError}
        </div>
      )}
      {/* Content contract: fields sit at the record's measure from the pane's start edge; two columns when wide. */}
      <div className="pk-rec rec">
        <div className="rec-body">
          <div className="rec-fields">
            {info.columns.map((c) => (
              <Field
                key={c.name}
                c={c}
                row={row}
                editor={editor}
                open={open.has(c.name)}
                toggle={() => toggle(c.name)}
                openBeside={openBeside}
              />
            ))}
          </div>
          <Related related={related} openBeside={openBeside} />
        </div>
      </div>
    </Shell>
  );
}

export const recordKind = definePane("record", {
  params: recordParams,
  title: ({ table, id }) => `${singular(table)} ${id}`,
  icon: FileTextIcon,
  width: { min: 360, comfortable: 440, max: 600 },
  height: { min: 240 },
  // A record is a list of its links (useLinkCursor): with no selection, it starts on the record its follower shows.
  selects: "record",
  Component: RecordPane,
});
