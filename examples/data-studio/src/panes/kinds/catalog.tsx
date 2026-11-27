import { DatabaseIcon } from "@phosphor-icons/react/dist/csr/Database";
import { definePane, useJaliState, type PaneProps } from "jali-layout/react";
import { useEffect } from "react";
import { PaneGate } from "@jali-examples/shared/panes/shared/PaneGate";
import { useFocusWhen } from "@jali-examples/shared/panes/shared/useFocusWhen";
import { useListKeys } from "@jali-examples/shared/panes/shared/useListKeys";
import { useCatalog, isLoading } from "@jali-examples/shared/data/hooks";
import { formatCount } from "@jali-examples/shared/panes/format";
import { tableRef } from "@jali-examples/shared/panes/shared/refs";
import { Shell, Empty } from "@jali-examples/shared/panes/shared/states";

/**
 * The tables, as a list whose selection is Jali's: the table beside it that follows it shows the one it is on, and as
 * the layout opens the list starts on the table that pane already shows (`selects: "table"`). A click or J/K moves it;
 * a double-click or ⌥↵ opens the table beside, following.
 */
export function CatalogPane({ node, paused, focused, openBeside, peek, select }: PaneProps) {
  const q = useCatalog({ paused });
  const tables = q.data ?? [];
  const selected = useJaliState((s) => s.selection[node.id]?.ref);
  const at = tables.findIndex(
    (t) => selected?.kind === "table" && selected.params.table === t.name,
  );
  const sel = Math.max(0, at);
  const setSel = (i: number) => {
    const t = tables[i];
    if (t) select(tableRef(t.name));
  };
  // Nothing selected and no table beside it to start from: the list is on its first table.
  const first = tables[0]?.name;
  useEffect(() => {
    if (first && !selected) select(tableRef(first));
  }, [first, selected, select]);
  const ref = useFocusWhen<HTMLDivElement>(focused);
  const listKeys = useListKeys(tables.length, sel, setSel);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const t = tables[sel];
    if (listKeys(e)) return;
    if (e.key === " " && t) peek(tableRef(t.name));
    else if (e.key === "Enter" && e.altKey && t) {
      setSel(sel);
      openBeside(tableRef(t.name));
    } else return;
    e.preventDefault();
  };

  if (isLoading(q) || q.isError) return <PaneGate queries={[q]} />;
  if (!tables.length)
    return (
      <Shell>
        <Empty title="No tables" />
      </Shell>
    );
  return (
    <Shell>
      <div className="pk-bar">
        <span className="pk-meta">{tables.length} tables</span>
      </div>
      <div
        className="pk-list"
        ref={ref}
        tabIndex={0}
        role="listbox"
        aria-label="Tables"
        onKeyDown={onKeyDown}
        aria-activedescendant={tables[sel] ? `cat-${tables[sel].name}` : undefined}
      >
        {tables.map((t, i) => (
          <div
            key={t.name}
            id={`cat-${t.name}`}
            role="option"
            aria-selected={i === sel}
            className="pk-item"
            onClick={() => setSel(i)}
            onDoubleClick={() => {
              setSel(i);
              openBeside(tableRef(t.name));
            }}
          >
            <span className="grow">{t.name}</span>
            <span className="pk-mono pk-meta">{formatCount(t.rowCount)}</span>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export const catalogKind = definePane("catalog", {
  title: "Tables",
  icon: DatabaseIcon,
  width: { min: 240, max: 320 },
  height: { min: 200 },
  selects: "table",
  Component: CatalogPane,
});
