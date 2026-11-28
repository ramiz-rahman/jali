/**
 * The review's list pane: the rows of a loan-book table where one column has one value, as a reviewer's table (the
 * columns a decision needs first, the rest as the view widens). Which list shows depends on what is listed and by
 * what (workspace/refs.ts: `mortgagesOf`, `liensOn`, `loansBy`…): a borrower's mortgages read as their history, an
 * officer's or a property's as a book. A list without a design is Data Studio's grid.
 */
import type { ComponentType } from "react";
import type { PaneProps } from "jali-layout/react";
import { RelatedPane } from "@jali-examples/shared/panes/kinds/related";
import { MOST, useBookQuery } from "../../data/hooks";
import {
  BOOK,
  isBookTable,
  type BookRows,
  type BookTable,
  type ListColumn,
} from "../../model/book";
import type { listParams } from "../../workspace/refs";
import { Loaded } from "../../ui/molecules/gate";
import { Applications, BorrowerApplications } from "./applications";
import { BorrowerList } from "./borrowers";
import { BookMortgages, BorrowerMortgages } from "./mortgages";

/** What a list gets: its rows, read as their type, and its title. */
export interface ListProps<T extends BookTable> {
  rows: BookRows[T][];
  label: string;
}

type List<T extends BookTable> = ComponentType<ListProps<T>>;

/** A table's lists: one for some columns, and the one for any other. Their rows read in the table's order. */
interface Design<T extends BookTable> {
  byColumn?: Partial<Record<ListColumn, List<T>>>;
  otherwise: List<T>;
}

const LISTS: { [T in BookTable]?: Design<T> } = {
  mortgages: { byColumn: { borrower_id: BorrowerMortgages }, otherwise: BookMortgages },
  borrowers: { otherwise: BorrowerList },
  loan_applications: {
    byColumn: { borrower_id: BorrowerApplications },
    otherwise: Applications,
  },
};

export function ReviewListPane(p: PaneProps<typeof listParams>) {
  const { table } = p.params;
  return isBookTable(table) && LISTS[table] ? (
    <Designed {...p.params} table={table} />
  ) : (
    <RelatedPane {...p} />
  );
}

/** A table's designed list (one `LISTS` has), given its rows read as their type once they load. */
function Designed<T extends BookTable>({
  table,
  column,
  value,
  label = "",
}: {
  table: T;
  column: string;
  value: string | number;
  label?: string;
}) {
  const design = LISTS[table]!;
  const List = design.byColumn?.[column as ListColumn] ?? design.otherwise;
  const query = useBookQuery(table, {
    where: { [column]: value },
    orderBy: BOOK[table].order,
    limit: MOST.list,
  });
  return <Loaded query={query}>{(rows) => <List rows={rows} label={label} />}</Loaded>;
}
