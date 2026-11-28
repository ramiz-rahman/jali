/**
 * Overview: the designed page. It answers "can we make this loan?" the way an underwriter reads a file: what to check
 * (credit, capacity, collateral and the loan itself, each ratio as a gauge against the program's limit), what the new
 * payment is made of, who and what stands behind the loan, and the borrower's mortgages with us when they have any.
 * Each card leads to its view. What it reads is the application assessed (data/hooks.ts: `useAssessment`, as the
 * Application view reads it), gated as every view is (`Loaded`), and the officer's book beside it. Once the
 * application is there, each card fills in as its part loads, and the payment once the application qualifies.
 */
import type { PaneProps } from "jali-layout/react";
import { useAssessment, useOfficerBook, type Assessed } from "../../data/hooks";
import type { Application, Borrower, Mortgage, Officer, Payment, Property } from "../../model/book";
import { inFloodZone, type Book, type Paid, type Qualifying } from "../../model/underwriting";
import { cityLine, historyLine, household, nmls, owed, product, tenure } from "../../model/words";
import { rate, usd } from "../../ui/format";
import { mortgageCols as cols } from "../columns/mortgages";
import { BookStats, PaymentBreakdown } from "../../ui/molecules/figures";
import { Loaded } from "../../ui/molecules/gate";
import { Facts, Table, View } from "../../ui/molecules/layout";
import { OverviewCard as Card } from "./card";
import { Checks } from "./checks";

export function OverviewPane({ params: { item } }: PaneProps<{ item: number }>) {
  return (
    <Loaded query={useAssessment(item)} gone={`Application ${item}`}>
      {(read) => <Overview read={read} />}
    </Loaded>
  );
}

function Overview({ read }: { read: Assessed }) {
  const { app, borrower, property, officer, mortgages, byMortgage, assessment } = read;
  const { book } = assessment;

  return (
    <View label="Overview">
      <div className="ov">
        <Checks signals={assessment.signals} tally={assessment.tally} />
        <PaymentCard
          app={app}
          qualifying={read.stage === "qualified" ? read.qualifying : undefined}
        />
        <BorrowerCard app={app} borrower={borrower} book={book} />
        <PropertyCard app={app} property={property} />
        <OfficerCard officer={officer} />
        {/* A new customer has no card here: "What to check" and Borrower already say so. */}
        {book?.loans ? (
          <HistoryCard
            book={book}
            paid={assessment.paid}
            mortgages={mortgages}
            byMortgage={byMortgage}
          />
        ) : null}
      </div>
    </View>
  );
}

/** What the new payment is made of. */
function PaymentCard({
  app,
  qualifying,
}: {
  app: Application;
  qualifying?: Qualifying | undefined;
}) {
  return (
    <Card
      title="Monthly payment"
      view="application"
      area="payment"
      lead={qualifying ? usd(qualifying.housing.total) : "…"}
      note={`${product(app)} at ${rate(app.note_rate)}`}
    >
      {qualifying ? <PaymentBreakdown housing={qualifying.housing} /> : null}
    </Card>
  );
}

/** Who is borrowing: their income, debts and assets, and how long they have been with us. */
function BorrowerCard({
  app,
  borrower,
  book,
}: {
  app: Application;
  borrower?: Borrower | undefined;
  book?: Book | undefined;
}) {
  return (
    <Card
      title="Borrower"
      view="borrower"
      area="borrower"
      lead={borrower ? household(borrower.name, borrower.co_borrower) : "…"}
      note={borrower && `${borrower.job_title}, ${borrower.employer}`}
    >
      {borrower ? (
        <Facts
          cols={1}
          rows={[
            ["Income", `${usd(borrower.annual_income_cents)} a year`],
            ["Other debts", `${usd(borrower.monthly_debts_cents)} a month`],
            ["Assets", usd(borrower.liquid_assets_cents)],
            ["With us", withUs(app, borrower, book)],
          ]}
        />
      ) : null}
    </Card>
  );
}

/** How long a borrower has been with us, or that they are new. */
const withUs = (app: Application, borrower: Borrower, book: Book | undefined) =>
  book?.loans
    ? tenure(borrower.customer_since, app.submitted_at)
    : borrower.first_time_buyer
      ? "First-time buyer"
      : "New customer";

/** The home: its value against the price, what it is, its taxes and its flood zone. */
function PropertyCard({ app, property }: { app: Application; property?: Property | undefined }) {
  return (
    <Card
      title="Property"
      view="property"
      area="property"
      lead={property ? property.address : "…"}
      note={property && cityLine(property)}
    >
      {property ? (
        <Facts
          cols={1}
          rows={[
            [
              app.purchase_price_cents ? "Appraised" : "Value",
              usd(property.value_cents),
              app.purchase_price_cents ? `price ${usd(app.purchase_price_cents)}` : undefined,
            ],
            ["Type", `${property.property_type}, built ${property.year_built}`],
            ["Taxes", `${usd(property.annual_tax_cents)} a year`],
            [
              "Flood zone",
              `Zone ${property.flood_zone}`,
              inFloodZone(property) ? (
                <span className="rv-warn">insurance required</span>
              ) : (
                "minimal risk"
              ),
            ],
          ]}
        />
      ) : null}
    </Card>
  );
}

/** The loan officer, with their book and pipeline. */
function OfficerCard({ officer }: { officer?: Officer | undefined }) {
  const { book, pipeline } = useOfficerBook(officer);
  return (
    <Card
      title="Loan officer"
      view="officer"
      area="officer"
      lead={officer ? officer.name : "…"}
      note={officer && `${nmls(officer)} · ${officer.branch}`}
    >
      {book ? <BookStats book={book} pipeline={pipeline?.length} /> : null}
    </Card>
  );
}

/** The borrower's mortgages with us, and how they have paid them. */
function HistoryCard({
  book,
  paid,
  mortgages,
  byMortgage,
}: {
  book: Book;
  paid?: Paid | undefined;
  mortgages?: Mortgage[] | undefined;
  byMortgage: Map<number, Payment[]>;
}) {
  return (
    <Card
      title="Mortgages with us"
      view="mortgages"
      area="history"
      warn={!!book.delinquent}
      lead={owed(book)}
      note={historyLine(book, paid)}
    >
      {mortgages?.length ? (
        <Table
          label="Mortgages, newest first"
          rows={mortgages}
          cols={[
            cols.loanText,
            cols.program,
            cols.rate,
            cols.balance,
            cols.status,
            cols.payments(byMortgage),
          ]}
        />
      ) : null}
    </Card>
  );
}
