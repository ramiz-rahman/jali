import { TableIcon } from "@phosphor-icons/react/dist/csr/Table";
import { definePane, useJaliState, type PaneProps } from "jali-layout/react";
import { sameRef } from "jali-layout";
import { useEffect, useMemo, useState } from "react";
import type { ObjectRef, Row, TableName, ColumnInfo } from "../../data/types";
import { Grid, type GridColumn } from "../grid/Grid";
import { useTableInfo, isLoading } from "../../data/hooks";
import { formatCount } from "../format";
import { foreignKeyRef, recordRef, rowId, singular } from "../shared/refs";
import { Empty, Loading, Shell } from "../shared/states";
import { useWindowRows } from "../grid/useWindow";
import { nextSort, orderByString, parseFilter, type SortState } from "../grid/grid-state";
import { PaneGate } from "../shared/PaneGate";
import { useSelectionAcrossResults } from "../grid/useSelectionAcrossResults";

/** A grid over one table, optionally pre-filtered by a relation (used by RelatedPane). */
export function TableGrid({
  table,
  fixedWhere,
  node,
  paused,
  focused,
  openBeside,
  peek,
  select,
  label,
  columns: columnNames,
  orderBy,
  rowRef,
  audit = false,
}: Pick<PaneProps, "node" | "paused" | "focused" | "openBeside" | "peek" | "select"> & {
  table: TableName;
  fixedWhere?: Record<string, string | number>;
  label: string;
  columns?: string[];
  orderBy?: string | undefined;
  rowRef?: (row: Row) => ObjectRef | null;
  audit?: boolean;
}) {
  const cat = useTableInfo(table, paused);
  const info = cat.data;
  const [sort, setSort] = useState<SortState>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<number | null>(null);

  // What the person typed: a number column matches the number, a text column any value that contains the text.
  const { where, contains } = useMemo(() => {
    const where: Record<string, string | number> = { ...fixedWhere };
    const contains: Record<string, string> = {};
    for (const c of info?.columns ?? []) {
      const v = parseFilter(c, filters[c.name] ?? "");
      if (typeof v === "number") where[c.name] = v;
      else if (v !== null) contains[c.name] = v;
    }
    return { where, contains };
  }, [fixedWhere, filters, info]);
  const filtered = Object.values(filters).some((t) => t.trim());
  // Unsorted, it asks for no order: the data layer orders by the primary key itself (entities.ts), so an edit never
  // moves a row. Naming the key here, once the table's columns arrived, made the first page a second cache entry and
  // fetched it twice.
  const order = orderByString(sort) ?? orderBy;
  const w = useWindowRows(table, { where, contains, orderBy: order }, paused);
  // A filter or sort keeps the selection on the same row; a row filtered out stays in the following detail, noted.
  const rowRefFor = info
    ? (rowRef ?? ((row: Row) => recordRef(table, rowId(info.columns, row))))
    : null;
  const report = useSelectionAcrossResults(
    JSON.stringify([where, contains, order]),
    w,
    rowRefFor,
    setSelected,
    select,
  );
  // The cursor sits on what Jali has selected for this list: the row its following detail shows as the layout opens
  // (the kind `selects: "record"`), or one a link or Back gives it. A row past the loaded window isn't marked.
  const jaliSelected = useJaliState((s) => s.selection[node.id]?.ref);
  useEffect(() => {
    if (!jaliSelected || !rowRefFor) return;
    const i = w.rows.findIndex((r) => sameRef(rowRefFor(r) ?? undefined, jaliSelected));
    if (i >= 0) setSelected(w.offset + i);
    // rowRefFor is remade each render; the rows and the selection are what change what it finds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jaliSelected, w.rows, w.offset]);

  if (isLoading(cat) || cat.isError || !info || w.q.isError) {
    return <PaneGate queries={[cat, w.q]} gone={!info ? `Table "${table}"` : undefined} />;
  }

  const columns: GridColumn[] = info.columns
    .filter((c) => !columnNames || columnNames.includes(c.name))
    .map((c: ColumnInfo) => ({
      name: c.name,
      type: c.type,
      format: c.format,
      badge: c.primaryKey ? "PK" : c.references ? "FK" : undefined,
    }));
  const refFor = rowRef ?? ((row: Row) => recordRef(table, rowId(info.columns, row)));

  return (
    <Shell>
      <GridBar
        total={w.total}
        audit={audit}
        filtered={filtered}
        onClear={
          !audit && (sort || filtered)
            ? () => {
                setSort(null);
                setFilters({});
              }
            : undefined
        }
      />
      {w.q.isLoading && !w.rows.length ? (
        <Loading />
      ) : (
        <Grid
          label={label}
          columns={columns}
          total={w.total}
          rows={w.rows}
          startOffset={w.offset}
          onRange={w.onRange}
          selected={selected}
          onSelect={setSelected}
          focused={focused}
          empty={<NoRows filtered={filtered} audit={audit} />}
          rowRef={refFor}
          select={report}
          peek={peek}
          openBeside={openBeside}
          rowLabel={(ref) =>
            audit
              ? `Open ${ref.params.table} ${ref.params.id} beside`
              : `Open ${singular(table)} ${ref.params.id} beside`
          }
          sort={sort}
          onSort={audit ? undefined : (c) => setSort((s) => nextSort(s, c))}
          filters={filters}
          onFilter={audit ? undefined : (c, t) => setFilters((f) => ({ ...f, [c]: t }))}
          link={(value, row, column) => {
            if (audit && column.name === "entity_id") return rowRef?.(row) ?? null;
            const infoColumn = info.columns.find((c) => c.name === column.name);
            return infoColumn ? foreignKeyRef(infoColumn, value) : null;
          }}
          onLink={openBeside}
        />
      )}
    </Shell>
  );
}

/** The grid's bar: how many rows (or audit events) there are, and Clear once a sort or filter is on. */
function GridBar({
  total,
  audit,
  filtered,
  onClear,
}: {
  total: number;
  audit: boolean;
  filtered: boolean;
  onClear: (() => void) | undefined;
}) {
  const noun = audit ? "event" : "row";
  return (
    <div className="pk-bar">
      <span className="grow pk-meta">
        <span className="pk-fig">{formatCount(total)}</span> {noun}
        {total === 1 ? "" : "s"}
        {audit ? ", newest first" : filtered ? " (filtered)" : ""}
      </span>
      {onClear && (
        <button className="pk-btn" onClick={onClear}>
          Clear
        </button>
      )}
    </div>
  );
}

/** What the grid says when it has no rows: that the filters matched nothing, or that there are none yet. */
function NoRows({ filtered, audit }: { filtered: boolean; audit: boolean }) {
  return filtered ? (
    <Empty title="No rows match" hint="Change or clear the filters." />
  ) : (
    <Empty title={`No ${audit ? "events" : "rows"} yet`} />
  );
}

export function TablePane(p: PaneProps<{ table: string }>) {
  const table = p.params.table;
  const { node, select } = p;
  // A table that follows a catalog shows another table in the same pane. Its own selection was a row of the last
  // one: it lets go, so a detail following it holds rather than showing a row of a table no longer on screen.
  const selected = useJaliState((s) => s.selection[node.id]?.ref);
  const stale = !!selected && selected.kind === "record" && selected.params.table !== table;
  useEffect(() => {
    if (stale) select(null);
  }, [stale, select]);
  // Keyed by table: a new table starts with no sort, filter or cursor of the last one.
  return <TableGrid key={table} {...p} table={table} label={`${table} rows`} />;
}

export const tableKind = definePane("table", {
  params: { table: String },
  title: ({ table }) => table,
  icon: TableIcon,
  width: { min: 440, comfortable: 560 },
  height: { min: 240 },
  // Resized live, as the panes beside it are: the grid draws only the rows on screen and lays its columns out with
  // CSS, so a divider drag costs a frame. Held, it showed a band of nothing or cut cells until the pointer let go.
  // Its rows are records: with no selection, it starts on the record its following detail shows.
  selects: "record",
  Component: TablePane,
});
