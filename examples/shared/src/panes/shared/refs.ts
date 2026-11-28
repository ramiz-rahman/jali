import type {
  ColumnInfo,
  ObjectRef,
  RelatedList,
  Row,
  TableInfo,
  TableName,
} from "../../data/types";

/** A row's id: its primary key's values, a composite key's joined with ":" in the key's order ("789:2"). A table
 *  without a primary key is named by its first column. */
export function rowId(info: TableInfo, row: Row): string {
  const pk = info.primaryKey.length ? info.primaryKey : info.columns.slice(0, 1).map((c) => c.name);
  return pk.map((c) => String(row[c] ?? "")).join(":");
}

/**
 * A record by its table and id. An id that is a whole number is kept as a number, however it was read (a grid's cell,
 * a link's text): Jali tells two refs apart by their params' values, so order 7 is one object, not "7" and 7.
 */
export const recordRef = (table: TableName, id: string | number): ObjectRef => ({
  kind: "record",
  params: { table, id: typeof id === "string" && /^-?(0|[1-9]\d*)$/.test(id) ? Number(id) : id },
});
export const tableRef = (table: TableName): ObjectRef => ({ kind: "table", params: { table } });
export const erRef = (table: TableName): ObjectRef => ({ kind: "er", params: { table } });
export const chartRef = (runId: string): ObjectRef => ({ kind: "chart", params: { runId } });

/**
 * A related list as a related pane. A one-column key is its `column` and `value`, as a link writes them; a composite
 * key's columns and values go whole, as `where` (JSON).
 */
export function relatedRef(list: RelatedList): ObjectRef {
  const entries = Object.entries(list.where);
  const [only] = entries;
  const rows =
    entries.length === 1 && only
      ? { column: only[0], value: only[1] }
      : {
          where: JSON.stringify(Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)))),
        };
  return { kind: "related", params: { table: list.table, ...rows, label: list.label } };
}

/**
 * A key cell as a link to the record its value is the id of (`ColumnInfo.linksTo`). Null cells, plain columns and a
 * column that is only part of a composite key have no link.
 */
export function foreignKeyRef(
  column: ColumnInfo,
  value: string | number | null | undefined,
): ObjectRef | null {
  if (!column.linksTo || value === null || value === undefined || value === "") return null;
  return recordRef(column.linksTo, String(value));
}

export { singular } from "../../data/names";

export function tableInfoOf(catalog: TableInfo[] | undefined, name: string): TableInfo | undefined {
  return catalog?.find((t) => t.name === name);
}
