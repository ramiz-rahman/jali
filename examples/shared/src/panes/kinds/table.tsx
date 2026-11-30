import { TableIcon } from "@phosphor-icons/react/dist/csr/Table";
import { definePane, useJaliState, type PaneProps } from "jali-layout/react";
import { sameRef } from "jali-layout";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ObjectRef, Row, TableName, ColumnInfo } from "../../data/types";
import { Grid, type GridColumn } from "../grid/Grid";
import { useTableInfo, isLoading } from "../../data/hooks";
import { formatCount } from "../format";
import { foreignKeyRef, recordRef, rowId, singular } from "../../data/refs";
import { Empty, Loading, Shell } from "../../ui/atoms/states";
import { useWindowRows } from "../grid/useWindow";
import { nextSort, orderByString, parseFilter, type SortState } from "../grid/grid-state";
import { PaneGate } from "../../ui/molecules/PaneGate";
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
}: Pick<PaneProps, "node" | "paused" | "focused" | "openBeside" | "peek" | "select"> & {
  table: TableName;
  fixedWhere?: Record<string, string | number>;
  label: string;
}) {
  const cat = useTableInfo(table, paused);
  const info = cat.data;
  const [sort, setSort] = useState<SortState>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});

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
  const order = orderByString(sort);
  const w = useWindowRows(table, { where, contains, orderBy: order }, paused);
  // A filter or sort keeps the selection on the same row; a row filtered out stays in the following detail, noted.
  const refOf = (row: Row) => (info ? recordRef(table, rowId(info, row)) : null);
  const results = JSON.stringify([where, contains, order]);
  const report = useSelectionAcrossResults(results, w, info ? refOf : null, select);
  const at = useCursorAt(node.id, results, w, refOf);
  // A move to a row past the loaded rows (End, Page Down): the cursor goes there now, the grid scrolls to it and asks
  // for its rows, and the row is selected once they are in.
  const [pending, setPending] = useState<{ results: string; at: number } | null>(null);
  const waiting = pending?.results === results ? pending.at : null;
  const waitingRow = waiting === null ? undefined : w.rows[waiting - w.offset];
  useEffect(() => {
    if (!waitingRow) return;
    setPending(null);
    report(refOf(waitingRow));
    // refOf is made each render from `info`; the row itself is what changes.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [waitingRow, report]);
  const selected = waiting ?? at;
  const loaded = (i: number) => i >= w.offset && i < w.offset + w.rows.length;

  if (isLoading(cat) || cat.isError || !info || w.q.isError) {
    return <PaneGate queries={[cat, w.q]} gone={!info ? `Table "${table}"` : undefined} />;
  }

  const columns: GridColumn[] = info.columns.map((c: ColumnInfo) => ({
    name: c.name,
    type: c.type,
    format: c.format,
    badge: c.primaryKey ? "PK" : c.references ? "FK" : undefined,
  }));

  return (
    <Shell>
      <GridBar
        total={w.total}
        filtered={filtered}
        onClear={
          sort || filtered
            ? () => {
                setSort(null);
                setFilters({});
              }
            : undefined
        }
      />
      {/* Only the table's first read replaces the grid. Under a sort or filter the grid stays, so the filter being
          typed in keeps its focus, and says it is loading where its rows go. */}
      {w.q.isLoading && !w.rows.length && !sort && !filtered ? (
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
          onSelect={(i) => setPending(loaded(i) ? null : { results, at: i })}
          focused={focused}
          empty={w.q.isLoading ? <Loading /> : <NoRows filtered={filtered} />}
          rowRef={refOf}
          select={report}
          peek={peek}
          openBeside={openBeside}
          rowLabel={(ref) => `Open ${singular(table)} ${ref.params.id} beside`}
          sort={sort}
          onSort={(c) => setSort((s) => nextSort(s, c))}
          filters={filters}
          onFilter={(c, t) => setFilters((f) => ({ ...f, [c]: t }))}
          link={(value, _row, column) => {
            const infoColumn = info.columns.find((c) => c.name === column.name);
            return infoColumn ? foreignKeyRef(infoColumn, value) : null;
          }}
          onLink={openBeside}
        />
      )}
    </Shell>
  );
}

/**
 * Where the cursor is: the row of what Jali has selected for this list (the row its following detail shows as the
 * layout opens, the kind being `selects: "record"`; one a click, J/K, a link or Back gives it). Derived, never stored.
 * A row scrolled past the loaded window keeps its place while the same results are shown; one Jali selects that isn't
 * loaded isn't marked.
 */
function useCursorAt(
  list: string,
  results: string,
  w: { rows: Row[]; offset: number },
  refOf: (row: Row) => ObjectRef | null,
): number | null {
  const selectedRef = useJaliState((s) => s.selection[list]?.ref);
  const kept = useRef<{ results: string; ref: ObjectRef; at: number } | null>(null);
  const found = selectedRef
    ? w.rows.findIndex((r) => sameRef(refOf(r) ?? undefined, selectedRef))
    : -1;
  const was = kept.current;
  const at =
    found >= 0
      ? w.offset + found
      : was && was.results === results && sameRef(was.ref, selectedRef)
        ? was.at
        : null;
  kept.current = at === null || !selectedRef ? null : { results, ref: selectedRef, at };
  return at;
}

/** The grid's bar: how many rows there are, and Clear once a sort or filter is on. */
function GridBar({
  total,
  filtered,
  onClear,
}: {
  total: number;
  filtered: boolean;
  onClear: (() => void) | undefined;
}) {
  return (
    <div className="pk-bar">
      <span className="grow pk-meta">
        <span className="pk-fig">{formatCount(total)}</span> row
        {total === 1 ? "" : "s"}
        {filtered ? " (filtered)" : ""}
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
function NoRows({ filtered }: { filtered: boolean }) {
  return filtered ? (
    <Empty title="No rows match" hint="Change or clear the filters." />
  ) : (
    <Empty title="No rows yet" />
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
