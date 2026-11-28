import { useState } from "react";
import { useUpdateRow } from "../../../data/hooks";
import type { ColumnInfo, Row, TableName } from "../../../data/types";

/**
 * A record's inline edit: which field is being edited and its draft, saving it (Enter, or leaving the field), and
 * what failed. One field at a time.
 */
export function useFieldEditor(table: TableName, id: string) {
  const update = useUpdateRow();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  return {
    editing,
    draft,
    setDraft,
    saveError,
    /** Saving now. */
    pending: update.isPending,
    /** The last save failed. */
    failed: !!update.error,
    /** Edit `c`, starting from its value. */
    start(c: ColumnInfo, value: Row[string]) {
      setDraft(String(value ?? ""));
      setEditing(c.name);
    },
    cancel: () => setEditing(null),
    /** Save the draft, if it changed `row`'s value. */
    commit(c: ColumnInfo, row: Row) {
      const next = draft;
      setEditing(null);
      if (next === (row[c.name] ?? "")) return;
      setSaveError(null);
      update.mutate(
        { table, id, patch: { [c.name]: next } },
        { onError: (e) => setSaveError(e instanceof Error ? e.message : String(e)) },
      );
    },
  };
}

export type FieldEditor = ReturnType<typeof useFieldEditor>;
