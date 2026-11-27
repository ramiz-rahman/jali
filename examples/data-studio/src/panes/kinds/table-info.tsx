import type { ReactElement } from "react";
import { useCatalog } from "@jali-examples/shared/data/hooks";
import type { TableInfo } from "@jali-examples/shared/data/types";
import { tableInfoOf } from "@jali-examples/shared/panes/shared/refs";
import { PaneGate } from "@jali-examples/shared/panes/shared/PaneGate";

type Catalog = ReturnType<typeof useCatalog>;

/** What a pane about one table reads: the catalog and the table's entry in it; or, while the catalog loads, fails or
 *  has no such table, the gate the pane shows instead. */
export function useTableInfo(
  table: string,
  paused: boolean,
): { cat: Catalog; info: TableInfo; gate?: undefined } | { gate: ReactElement } {
  const cat = useCatalog({ paused });
  const info = tableInfoOf(cat.data, table);
  if (!info || cat.isError)
    return { gate: <PaneGate queries={[cat]} gone={!info ? `Table "${table}"` : undefined} /> };
  return { cat, info };
}
