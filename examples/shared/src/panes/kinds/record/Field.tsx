import { useEffect, useRef } from "react";
import type { PaneProps } from "jali-layout/react";
import type { ColumnInfo, ObjectRef, Row } from "../../../data/types";
import { foreignKeyRef } from "../../../data/refs";
import { cellKind, columnLabel, formatCell, isNumericType, rawText } from "../../format";
import { copyRaw } from "../../../ui/lib/copyRaw";
import { NullChip } from "../../../ui/atoms/states";
import { JsonValue } from "./JsonValue";
import type { FieldEditor } from "./useFieldEditor";

/** Which text columns can be edited inline: text-like, not keys. */
export function isEditable(c: ColumnInfo): boolean {
  return (
    !c.primaryKey &&
    !c.references &&
    !isNumericType(c.type) &&
    c.format !== "json" &&
    !c.name.endsWith("_at")
  );
}

/** How a field shows its value: being edited, a link to the record its key names, editable text, JSON, or as it is. */
type FieldKind =
  | { kind: "editing" }
  | { kind: "link"; ref: ObjectRef }
  | { kind: "editable" }
  | { kind: "json" }
  | { kind: "plain" };

function fieldKind(c: ColumnInfo, v: Row[string], editing: boolean): FieldKind {
  if (editing) return { kind: "editing" };
  const ref = foreignKeyRef(c, v);
  if (ref) return { kind: "link", ref };
  if (isEditable(c)) return { kind: "editable" };
  return cellKind(v, c) === "json" ? { kind: "json" } : { kind: "plain" };
}

/** One field of a record: its label (with PK), and its value as `fieldKind` says to show it. */
export function Field({
  c,
  row,
  editor,
  open,
  toggle,
  openBeside,
}: {
  c: ColumnInfo;
  row: Row;
  editor: FieldEditor;
  /** Whether a JSON value is shown whole, and how to change that. */
  open: boolean;
  toggle(): void;
  openBeside: PaneProps["openBeside"];
}) {
  const v = row[c.name] ?? null;
  const num = typeof v === "number";
  const kind = cellKind(v, c);
  const raw = rawText(v);
  return (
    <div className="pk-field">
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
        <FieldValue
          c={c}
          v={v}
          shown={fieldKind(c, v, editor.editing === c.name)}
          editor={editor}
          row={row}
          open={open}
          toggle={toggle}
          openBeside={openBeside}
        />
      </div>
    </div>
  );
}

function FieldValue({
  c,
  v,
  shown,
  editor,
  row,
  open,
  toggle,
  openBeside,
}: {
  c: ColumnInfo;
  v: Row[string];
  shown: FieldKind;
  editor: FieldEditor;
  row: Row;
  open: boolean;
  toggle(): void;
  openBeside: PaneProps["openBeside"];
}) {
  const num = typeof v === "number";
  const triggerRef = useRef<HTMLSpanElement>(null);
  const returnFocus = useRef(false);
  useEffect(() => {
    if (shown.kind === "editable" && returnFocus.current) {
      returnFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [shown.kind]);
  switch (shown.kind) {
    case "editing":
      return (
        <input
          className="pk-edit"
          autoFocus
          value={editor.draft}
          aria-label={c.name}
          onChange={(e) => editor.setDraft(e.target.value)}
          onBlur={() => editor.commit(c, row)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              returnFocus.current = true;
              editor.commit(c, row);
            }
            if (e.key === "Escape") {
              e.preventDefault();
              returnFocus.current = true;
              editor.cancel();
            }
          }}
        />
      );
    case "link":
      return (
        <button
          className={`pk-link${num ? " num" : ""}`}
          onClick={() => openBeside(shown.ref)}
          title={`Open ${shown.ref.params.table} ${shown.ref.params.id} beside`}
        >
          {formatCell(v, c)}
        </button>
      );
    case "editable":
      return (
        <span
          ref={triggerRef}
          className="pk-val"
          tabIndex={0}
          role="button"
          title="Click to edit"
          onClick={() => editor.start(c, v)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.altKey) {
              editor.start(c, v);
              e.preventDefault();
            }
          }}
        >
          {/* Its name is "Edit status: shipped": what it does, then what it shows. */}
          <span className="sr-only">Edit {c.name}: </span>
          {v === null ? <NullChip /> : formatCell(v, c)}
        </span>
      );
    case "json":
      return <JsonValue text={String(v)} open={open} toggle={toggle} />;
    case "plain":
      return (
        <span className="pk-val" style={{ cursor: "default" }}>
          {v === null ? <NullChip /> : formatCell(v, c)}
        </span>
      );
  }
}
