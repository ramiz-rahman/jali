import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";
import { definePane, type PaneProps } from "jali-layout/react";
import type { Row } from "@jali-examples/shared/data/types";
import { entityTable } from "@jali-examples/shared/data/tables";
import { recordRef } from "@jali-examples/shared/panes/shared/refs";
import { TableGrid } from "@jali-examples/shared/panes/kinds/table";

const COLUMNS = ["id", "entity_type", "entity_id", "action", "changed_at"];
function target(row: Row) {
  const table = entityTable(String(row.entity_type));
  return table && row.entity_id != null ? recordRef(table, String(row.entity_id)) : null;
}
export function AuditPane(props: PaneProps) {
  return (
    <TableGrid
      {...props}
      table="audit_log"
      label="Audit log"
      columns={COLUMNS}
      orderBy="id DESC"
      rowRef={target}
      audit
    />
  );
}

export const auditKind = definePane("audit", {
  title: "Audit log",
  icon: ClockCounterClockwiseIcon,
  width: { min: 360, comfortable: 480 },
  height: { min: 240 },
  // Its rows name records (what each event changed): with no selection, it starts on the one its detail shows.
  selects: "record",
  Component: AuditPane,
});
