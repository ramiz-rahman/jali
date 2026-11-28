import type { TableInfo } from "./types";

export const ident = (s: string) => `"${s.replaceAll('"', '""')}"`;
export const condition = (fields: Record<string, string | number | null>, start = 1) => ({
  sql:
    Object.keys(fields)
      .map((c, i) => `${ident(c)} = $${i + start}`)
      .join(" AND ") || "TRUE",
  values: Object.values(fields),
});
/** For each column, its text contains the value, ignoring case; the value's own %, _ and \ match only themselves. */
export const contains = (fields: Record<string, string>, start = 1) => {
  const columns = Object.keys(fields);
  return {
    sql: columns.map((c, i) => `${ident(c)}::text ILIKE $${i + start}`).join(" AND "),
    values: columns.map((c) => `%${(fields[c] ?? "").replace(/[\\%_]/g, (m) => `\\${m}`)}%`),
  };
};
/** A record's id as its primary key's columns and values: "789:2" is order 789's line 2. */
export const idFields = (meta: TableInfo, id: string) => {
  const parts = id.split(":");
  if (!meta.primaryKey.length || parts.length !== meta.primaryKey.length)
    throw new Error("Invalid primary key");
  return Object.fromEntries(meta.primaryKey.map((column, i) => [column, parts[i] ?? ""]));
};
