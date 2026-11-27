import { FileTextIcon } from "@phosphor-icons/react/dist/csr/FileText";
import { definePane, useActivity, useJaliState, type PaneProps } from "jali-layout/react";
import { sameRef, type ParamValue } from "jali-layout";
import { copyRaw } from "../shared/copyRaw";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ColumnInfo, ObjectRef, Relation, Row, TableInfo, TableName } from "../../data/types";
import {
  errorText,
  isLoading,
  useTableInfo,
  useRecord,
  useRelations,
  useUpdateRow,
} from "../../data/hooks";
import {
  cellKind,
  columnLabel,
  formatCell,
  formatCount,
  formatJson,
  rawText,
  isNumericType,
} from "../format";
import { foreignKeyRef, relationRef, rowId, singular, tableRef } from "../shared/refs";
import { ErrorState, Loading, NullChip, Shell } from "../shared/states";
import { PaneGate } from "../shared/PaneGate";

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
  const table = params.table as TableName;
  const id = String(params.id);
  const cat = useTableInfo(table, paused);
  const rec = useRecord(table, id, { paused });
  const info = cat.data;
  // Its relations are read here as well as in the list below (one query, cached), so the link cursor knows them.
  const rels = useRelations(table, id, rec.data ?? {}, { paused: paused || !rec.data });
  const openBeside = useLinkCursor({
    node,
    table,
    id,
    info,
    row: rec.data ?? undefined,
    rels: rels.data,
    select,
    openLink,
  });
  const update = useUpdateRow();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [saveError, setSaveError] = useState<string | null>(null);

  useActivity(
    update.isPending
      ? "working"
      : isLoading(rec)
        ? "loading"
        : rec.isError || update.error
          ? "error"
          : "idle",
  );

  if (isLoading(cat) || isLoading(rec) || cat.isError || rec.isError || !info || !rec.data) {
    const gone = !info ? `Table "${table}"` : !rec.data ? `${singular(table)} ${id}` : undefined;
    return (
      <PaneGate
        queries={[cat, rec]}
        gone={gone}
        onRetry={() => {
          void rec.refetch();
        }}
      />
    );
  }
  const row = rec.data;

  // The header says which record ("customer 1"); the body adds its name, when it has one, rather than say that again.
  const named = row.name ?? row.title ?? row.mission ?? null;
  // A record whose id is its name (a rocket, "Sputnik 8K71PS") is named by the header already.
  const name = named !== null && String(named) !== id ? named : null;
  const commit = (c: ColumnInfo) => {
    const next = draft;
    setEditing(null);
    if (next === (row[c.name] ?? "")) return;
    setSaveError(null);
    update.mutate(
      { table, id, patch: { [c.name]: next } },
      { onError: (e) => setSaveError(e instanceof Error ? e.message : String(e)) },
    );
  };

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
      {saveError && (
        <div
          role="alert"
          className="pk-meta"
          style={{ padding: "6px 14px", color: "var(--red, #B42318)" }}
        >
          Could not save: {saveError}
        </div>
      )}
      {/* Content contract: fields sit at the record's measure from the pane's start edge; two columns when wide. */}
      <div className="pk-rec rec">
        <div className="rec-body">
          <div className="rec-fields">
            {info.columns.map((c) => {
              const v = row[c.name] ?? null;
              const link = foreignKeyRef(c, v);
              const canEdit = isEditable(c);
              const num = typeof v === "number";
              const kind = cellKind(v, c);
              const raw = rawText(v);
              return (
                <div className="pk-field" key={c.name}>
                  <div className="k" title={`${c.name} (${c.type})`}>
                    {columnLabel(c.name, c.format)}
                    {c.primaryKey && (
                      <>
                        {" "}
                        <span className="pk-chip key">PK</span>
                      </>
                    )}
                  </div>
                  <div
                    className={`${num ? "num" : ""}${kind === "money" ? " money" : ""}`}
                    title={v === null || kind === "text" ? undefined : raw}
                    data-raw={v === null ? undefined : raw}
                    onCopy={(e) => copyRaw(e, true)}
                  >
                    {editing === c.name ? (
                      <input
                        className="pk-edit"
                        autoFocus
                        value={draft}
                        aria-label={c.name}
                        onChange={(e) => setDraft(e.target.value)}
                        onBlur={() => commit(c)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === "Enter") commit(c);
                          if (e.key === "Escape") {
                            e.preventDefault();
                            setEditing(null);
                          }
                        }}
                      />
                    ) : link ? (
                      <button
                        className={`pk-link${num ? " num" : ""}`}
                        onClick={() => openBeside(link)}
                        title={`Open ${link.params.table} ${link.params.id} beside`}
                      >
                        {formatCell(v, c)}
                      </button>
                    ) : canEdit ? (
                      <span
                        className="pk-val"
                        tabIndex={0}
                        role="button"
                        title="Click to edit"
                        onClick={() => {
                          setDraft(String(v ?? ""));
                          setEditing(c.name);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.altKey) {
                            setDraft(String(v ?? ""));
                            setEditing(c.name);
                            e.preventDefault();
                          }
                        }}
                      >
                        {/* Its name is "Edit status: shipped": what it does, then what it shows. */}
                        <span className="sr-only">Edit {c.name}: </span>
                        {v === null ? <NullChip /> : formatCell(v, c)}
                      </span>
                    ) : kind === "json" ? (
                      <JsonValue
                        text={String(v)}
                        open={open.has(c.name)}
                        toggle={() =>
                          setOpen((s) => {
                            const n = new Set(s);
                            if (!n.delete(c.name)) n.add(c.name);
                            return n;
                          })
                        }
                      />
                    ) : (
                      <span className="pk-val" style={{ cursor: "default" }}>
                        {v === null ? <NullChip /> : formatCell(v, c)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <Relations table={table} id={id} row={row} paused={paused} openBeside={openBeside} />
        </div>
      </div>
    </Shell>
  );
}

/**
 * A record is also a list: of its links (its keys, and the related lists that point at it). The link opened from it
 * is its selection, so the pane it opens follows the record. When the record changes (the list it follows moved on),
 * it selects the same link of the new record, and that pane moves too: the customer beside an order follows the order.
 * As the layout opens, Jali starts the selection on what its follower shows (`selects: "record"`), and the cursor
 * learns which link that is. Returns the `openBeside` to use for links: it selects the link first.
 */
function useLinkCursor({
  node,
  table,
  id,
  info,
  row,
  rels,
  select,
  openLink,
}: Pick<PaneProps, "node" | "select"> & {
  table: TableName;
  id: string;
  info: TableInfo | undefined;
  row: Row | undefined;
  rels: Relation[] | undefined;
  openLink: PaneProps["openBeside"];
}): PaneProps["openBeside"] {
  const selected = useJaliState((s) => s.selection[node.id]?.ref);
  // Each link of this record by a name that holds from one record to the next: a key's column, a list's label. Only
  // once the row loaded is this record's (a row still loading names nothing yet).
  const links = useMemo(() => {
    const m = new Map<string, ObjectRef | null>();
    if (!info || !row || rowId(info.columns, row) !== id) return m;
    for (const c of info.columns)
      if (c.references) m.set(`key:${c.name}`, foreignKeyRef(c, row[c.name] ?? null));
    for (const r of rels ?? []) m.set(`list:${r.label}`, relationRef(r));
    return m;
  }, [info, row, rels, id]);
  const on = useRef<string | null>(null);
  // Learn the link the selection names: one opened here, or the follower's object as the layout opened.
  useEffect(() => {
    if (!selected) return;
    for (const [name, ref] of links)
      if (ref && sameRef(ref, selected)) {
        on.current = name;
        return;
      }
  }, [selected, links]);
  // A new record: select its link of the same name (none, when it has no value there), once that link is known.
  const shown = useRef(`${table}:${id}`);
  useEffect(() => {
    const here = `${table}:${id}`;
    if (shown.current === here || !on.current || !links.has(on.current)) return;
    shown.current = here;
    const next = links.get(on.current) ?? null;
    if (!sameRef(next ?? undefined, selected)) select(next);
    // The selection is read, not watched: only a new record (and its links arriving) moves it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, id, links, select]);

  return (ref, options) => {
    for (const [name, link] of links)
      if (link && sameRef(link, ref)) {
        on.current = name;
        select(ref);
        break;
      }
    return openLink(ref, options);
  };
}

const JSON_CUT = 72;
/** A JSON value: compact and monospaced, cut short, with an expander that shows it indented. */
function JsonValue({ text, open, toggle }: { text: string; open: boolean; toggle(): void }) {
  const compact = formatJson(text);
  const long = compact.length > JSON_CUT || compact.includes("\n");
  return (
    <div className="pk-json">
      {open ? (
        <pre>{formatJson(text, true)}</pre>
      ) : (
        <code>{long ? `${compact.slice(0, JSON_CUT)}…` : compact}</code>
      )}
      {long && (
        <button className="pk-link" aria-expanded={open} onClick={toggle}>
          {open ? "Collapse" : "Expand"}
        </button>
      )}
    </div>
  );
}

function Relations({
  table,
  id,
  row,
  paused,
  openBeside,
}: {
  table: TableName;
  id: string;
  row: Row;
  paused: boolean;
  openBeside: PaneProps["openBeside"];
}) {
  const rels = useRelations(table, id, row, { paused });
  const list = rels.data ?? [];
  return (
    <>
      <div className="pk-sec">Related records</div>
      {isLoading(rels) ? (
        <Loading />
      ) : rels.isError ? (
        <ErrorState message={errorText(rels) ?? ""} />
      ) : list.length === 0 ? (
        <div className="pk-meta" style={{ padding: "4px 14px" }}>
          Nothing points here.
        </div>
      ) : (
        <div className="rec-related">
          {list.map((r) => (
            <RelationLink key={r.label + r.table} rel={r} openBeside={openBeside} />
          ))}
        </div>
      )}
    </>
  );
}

function RelationLink({ rel, openBeside }: { rel: Relation; openBeside: PaneProps["openBeside"] }) {
  return (
    <div className="pk-field" style={{ minHeight: 28 }}>
      <button
        className="pk-link"
        style={{ textAlign: "left" }}
        onClick={() => openBeside(relationRef(rel))}
      >
        {rel.label}
      </button>
      <span className="pk-mono pk-meta">{formatCount(rel.count)}</span>
    </div>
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

/** Which text columns can be edited inline: text-like, not keys. */
export function isEditable(c: ColumnInfo): boolean {
  return (
    !c.primaryKey &&
    !c.references &&
    !isNumericType(c.type) &&
    c.format !== "json" &&
    !c.name.endsWith("_at") &&
    c.name !== "email_verified"
  );
}
