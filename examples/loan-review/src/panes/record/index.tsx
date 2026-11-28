/**
 * The review's record pane: one designed view per loan-book table, each in plain words (application, borrower,
 * property, loan officer, mortgage). A table without one is Data Studio's record.
 */
import type { ComponentType } from "react";
import { useTitle, type PaneProps } from "jali-layout/react";
import { recordParams, RecordPane } from "@jali-examples/shared/panes/kinds/record";
import { useBookRecordQuery } from "../../data/hooks";
import { BOOK, isBookTable, type BookRows, type BookTable } from "../../model/book";
import { recordTitle } from "../../workspace/refs";
import { Loaded } from "../../ui/molecules/gate";
import { ApplicationView } from "./application";
import { BorrowerView } from "./borrower";
import { MortgageView } from "./mortgage";
import { OfficerView } from "./officer";
import { PropertyView } from "./property";

/** The designed views, each given its row read as its type. */
const VIEWS: { [T in BookTable]?: ComponentType<{ row: BookRows[T] }> } = {
  loan_applications: ApplicationView,
  borrowers: BorrowerView,
  properties: PropertyView,
  loan_officers: OfficerView,
  mortgages: MortgageView,
};

export function ReviewRecordPane(p: PaneProps<typeof recordParams>) {
  const { table, id } = p.params;
  // An application's tab, squeezed beside others, says "#4" rather than "Applicat…"; its name stays whole.
  const application = table === "loan_applications";
  useTitle(application ? recordTitle(table, id) : null, { short: `#${id}` });
  return isBookTable(table) && VIEWS[table] ? (
    <Designed table={table} id={String(id)} />
  ) : (
    <RecordPane {...p} />
  );
}

/** A table's designed view (one `VIEWS` has), given its row read as its type once it loads. */
function Designed<T extends BookTable>({ table, id }: { table: T; id: string }) {
  const View: ComponentType<{ row: BookRows[T] }> = VIEWS[table]!;
  return (
    <Loaded query={useBookRecordQuery(table, id)} gone={`${BOOK[table].noun} ${id}`}>
      {(row) => <View row={row} />}
    </Loaded>
  );
}
