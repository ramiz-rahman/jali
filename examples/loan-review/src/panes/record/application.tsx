/**
 * An application: its terms, how it qualifies, what the payment is made of, and who and what it is for. Its head
 * (number, purpose, amount, product and status) goes when it is the page's own application, whose header above says
 * all of it; a pane showing another application keeps it.
 */
import { useJaliState } from "jali-layout/react";
import { useAssessment, useListCount } from "../../data/hooks";
import { guidelines } from "../../model/programs";
import type { Application } from "../../model/book";
import {
  AS_OF_YEAR,
  CONFORMING_LIMIT_CENTS,
  downPayment,
  financedFee,
} from "../../model/underwriting";
import { amountLabel, cityState, loanTerm, nmls, owed, product, rateKind } from "../../model/words";
import { pct, rate, usd, when } from "../../ui/format";
import { applicationsBy, mortgagesOf } from "../../workspace/refs";
import { PaymentBreakdown, Qualifiers } from "../../ui/molecules/figures";
import {
  Columns,
  Facts,
  Pending,
  Section,
  View,
  ViewHead,
  type Fact,
} from "../../ui/molecules/layout";
import { CountLink, RecordLink, RelatedList } from "../parts/links";
import { StatusMark } from "../parts/status";

export function ApplicationView({ row: app }: { row: Application }) {
  const read = useAssessment(app.id).data;
  const apps = useListCount(applicationsBy(app.borrower_id));
  // The ratios and the payment once the application qualifies (data/hooks.ts: `Assessed`).
  const qualified = read?.stage === "qualified" ? read : undefined;
  const qualifying = qualified?.qualifying;
  const book = read?.assessment.book;
  const isPageItem = useJaliState((s) => s.page?.item === app.id);
  return (
    <View label="Application">
      {isPageItem ? (
        // Still a heading for a screen reader, so the sections' headings sit under one.
        <h3 className="sr-only">Application {app.id}</h3>
      ) : (
        <ViewHead
          kicker={
            <>
              Application <span className="rv-num">#{app.id}</span> · {app.purpose}
            </>
          }
          title={`${usd(app.amount_cents)} ${product(app)}`}
          status={<StatusMark status={app.status} />}
        />
      )}
      <Columns
        main={
          <>
            <Section title="Terms">
              <Facts rows={terms(app)} />
            </Section>
            <Section title="Qualifying">
              {qualified ? <Qualifiers ratios={qualified.assessment.ratios} /> : <Pending />}
            </Section>
            <Section
              title="Monthly payment"
              aside={
                qualifying ? (
                  <b className="rv-sec-lead">
                    {usd(qualifying.housing.total)}
                    <small>a month</small>
                  </b>
                ) : null
              }
            >
              {qualifying ? <PaymentBreakdown housing={qualifying.housing} /> : <Pending />}
            </Section>
          </>
        }
        side={
          <>
            <Section title="Parties">
              <RelatedList>
                <RecordLink
                  table="borrowers"
                  id={app.borrower_id}
                  avatar
                  note={(b) => (b ? `Borrower · ${b.job_title}` : "Borrower")}
                />
                <RecordLink
                  table="properties"
                  id={app.property_id}
                  note={(p) => (p ? `${cityState(p)} · ${p.property_type}` : "Property")}
                />
                <RecordLink
                  table="loan_officers"
                  id={app.loan_officer_id}
                  avatar
                  note={(o) => (o ? `Loan officer · ${nmls(o)}` : "Loan officer")}
                />
              </RelatedList>
            </Section>
            <Section title="Also on file">
              <RelatedList>
                <CountLink
                  to={mortgagesOf(app.borrower_id)}
                  count={read?.mortgages?.length}
                  noun="mortgage"
                  note={book?.loans ? (book.open ? owed(book) : "all paid off") : undefined}
                />
                <CountLink
                  to={applicationsBy(app.borrower_id, read?.borrower?.name)}
                  count={apps === undefined ? undefined : apps - 1}
                  noun="other application"
                />
              </RelatedList>
            </Section>
          </>
        }
      />
    </View>
  );
}

/** The loan's terms: amount (and the fee financed into it), price and down payment, rate, term, limit. */
function terms(app: Application): Fact[] {
  const fee = financedFee(app);
  const price = app.purchase_price_cents;
  const down = downPayment(app);
  return [
    [
      amountLabel(app),
      usd(app.amount_cents),
      fee > 0
        ? `includes ${usd(fee)} financed ${guidelines(app.program).financedFee?.label}`
        : undefined,
    ],
    ...(price
      ? ([
          ["Purchase price", usd(price)],
          ["Down payment", usd(down), pct(down / price)],
        ] satisfies Fact[])
      : []),
    ["Note rate", rate(app.note_rate), rateKind(app)],
    ["Term", loanTerm(app)],
    ["Occupancy", app.occupancy],
    [
      "Loan limit",
      app.amount_cents > CONFORMING_LIMIT_CENTS ? "Jumbo" : "Conforming",
      `${AS_OF_YEAR} limit ${usd(CONFORMING_LIMIT_CENTS)}`,
    ],
    ["Submitted", when(app.submitted_at)],
  ];
}
