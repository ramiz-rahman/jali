import { LinkSimpleHorizontalIcon } from "@phosphor-icons/react/dist/csr/LinkSimpleHorizontal";
import type { Params } from "jali-layout";
import { definePane, type PaneProps } from "jali-layout/react";
import { useMemo } from "react";
import { TableGrid } from "./table";

/**
 * The rows a related pane lists: its one key column and value, or a composite key's `where` (relatedRef, refs.ts). A
 * `where` that isn't columns and values (a link edited by hand) is read as no `where`.
 */
function whereOf({ column, value, where }: Params): Record<string, string | number> {
  const whole = typeof where === "string" ? parseWhere(where) : undefined;
  return whole ?? { [String(column)]: typeof value === "number" ? value : String(value) };
}
function parseWhere(text: string): Record<string, string | number> | undefined {
  try {
    const v: unknown = JSON.parse(text);
    if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
    const entries = Object.entries(v);
    return entries.length &&
      entries.every(([, x]) => typeof x === "string" || typeof x === "number")
      ? (v as Record<string, string | number>)
      : undefined;
  } catch {
    return undefined;
  }
}

export function RelatedPane(p: PaneProps) {
  const { table, label } = p.params;
  const key = JSON.stringify(whereOf(p.params));
  const where = useMemo(() => JSON.parse(key) as Record<string, string | number>, [key]);
  return (
    <TableGrid
      {...p}
      table={String(table)}
      fixedWhere={where}
      label={String(label ?? "Related rows")}
    />
  );
}

/**
 * Which rows a related list is: its table and where clause. Its `label` is only what it is called ("Orders by this
 * customer", Loan review's "Loan history"), so a link that names the same rows another way goes to the pane already
 * showing them. Every kind that `shows: "related"` uses this, so they still match across kinds.
 */
export const relatedIdentity = (params: Params) => [
  String(params.table),
  ...Object.entries(whereOf(params))
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([column, value]) => [column, String(value)]),
];

export const relatedKind = definePane("related", {
  title: ({ label }) => String(label ?? "Related"),
  identity: relatedIdentity,
  icon: LinkSimpleHorizontalIcon,
  width: { min: 360, comfortable: 480 },
  height: { min: 240 },
  // Its rows are records, as a table's are.
  selects: "record",
  Component: RelatedPane,
});
