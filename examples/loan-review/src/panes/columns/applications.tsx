/**
 * The columns a table of applications is made of: a borrower's list, anyone else's, and an officer's pipeline all
 * read the same. A view picks the ones it needs, and spreads over one to change it (`{ ...cols.purpose, pri: 3 }`).
 * What a dropped column says is its `brief` (ui/molecules/layout.tsx: `Table`).
 */
import type { ReactNode } from "react";
import type { Application } from "../../model/book";
import { product } from "../../model/words";
import { day, usd, usdShort } from "../../ui/format";
import { recordRef } from "../../workspace/refs";
import type { Col } from "../../ui/molecules/layout";
import { RefLink } from "../parts/links";
import { StatusMark } from "../parts/status";
import { ViewingTag } from "../../ui/atoms/marks";

export const applicationCols = {
  /** The application, named by `name` (its number, or its borrower), as the link to it; tagged when it is this page's. */
  app: (head: string, name: (a: Application) => ReactNode): Col<Application> => ({
    key: "app",
    head,
    pri: 1,
    cell: (a) => (
      <>
        <RefLink to={recordRef("loan_applications", a.id)} name={`application ${a.id}`}>
          {name(a)}
        </RefLink>
        <ViewingTag id={a.id} />
      </>
    ),
  }),
  product: { key: "product", head: "Product", pri: 2, cell: product, brief: product },
  program: {
    key: "program",
    head: "Program",
    pri: 2,
    cell: (a) => a.program,
    brief: (a) => a.program,
  },
  purpose: {
    key: "purpose",
    head: "Purpose",
    pri: 2,
    cell: (a) => a.purpose,
    brief: (a) => a.purpose,
  },
  amount: { key: "amount", head: "Amount", pri: 1, num: true, cell: (a) => usd(a.amount_cents) },
  /** The amount in short, for a narrow table. */
  amountShort: {
    key: "amount",
    head: "Amount",
    pri: 1,
    num: true,
    cell: (a) => usdShort(a.amount_cents),
  },
  submitted: {
    key: "submitted",
    head: "Submitted",
    pri: 2,
    cell: (a) => <span className="rv-nowrap">{day(a.submitted_at)}</span>,
    brief: (a) => day(a.submitted_at),
  },
  status: { key: "status", head: "Status", pri: 1, cell: (a) => <StatusMark status={a.status} /> },
} satisfies Record<string, Col<Application> | ((...args: never[]) => Col<Application>)>;
