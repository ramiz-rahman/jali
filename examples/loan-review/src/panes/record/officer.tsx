/**
 * A loan officer: where they work and how to reach them (the head says it once), the book of loans they originated,
 * and their pipeline in underwriting.
 */
import { EnvelopeSimpleIcon, PhoneIcon } from "@phosphor-icons/react";
import { useBorrowerName, useOfficerBook } from "../../data/hooks";
import type { Officer } from "../../model/book";
import { nmls } from "../../model/words";
import { counted } from "../../ui/format";
import { applicationsFrom, clientsOf, loansBy } from "../../workspace/refs";
import { applicationCols as cols } from "../columns/applications";
import { BookStats } from "../../ui/molecules/figures";
import { Columns, Pending, Section, Table, View, ViewHead } from "../../ui/molecules/layout";
import { CountLink, RelatedList } from "../parts/links";

export function OfficerView({ row: o }: { row: Officer }) {
  const { mortgages, book, pipeline } = useOfficerBook(o);
  const name = useBorrowerName();
  return (
    <View label="Loan officer">
      <ViewHead kicker={`Loan officer · ${o.branch} · ${nmls(o)}`} title={o.name}>
        <span className="rv-contact">
          <a className="rv-tel" href={`tel:${o.phone.replace(/\D/g, "")}`}>
            <PhoneIcon size={12} aria-hidden /> {o.phone}
          </a>
          <a className="rv-tel" href={`mailto:${o.email}`}>
            <EnvelopeSimpleIcon size={12} aria-hidden /> {o.email}
          </a>
        </span>
      </ViewHead>
      <Columns
        main={
          <>
            <Section title="Book">
              {book ? <BookStats book={book} pipeline={pipeline?.length} /> : <Pending />}
            </Section>
            <Section title="Pipeline">
              {pipeline ? (
                <Table
                  label="Applications in underwriting"
                  rows={pipeline}
                  cols={[
                    cols.app("Borrower", (a) => name(a.borrower_id)),
                    cols.program,
                    { ...cols.purpose, pri: 3 },
                    cols.amountShort,
                    { ...cols.submitted, pri: 3 },
                    cols.status,
                  ]}
                />
              ) : (
                <Pending />
              )}
            </Section>
          </>
        }
        side={
          <Section title="On file">
            <RelatedList>
              {/* The lists by name only: the Book already says how many. */}
              <CountLink
                to={loansBy(o.id, o.name)}
                count={mortgages?.length}
                noun="loan"
                label={counted(undefined, "loan")}
              />
              <CountLink
                to={applicationsFrom(o.id, o.name)}
                count={pipeline?.length}
                noun="application"
                label={counted(undefined, "application")}
              />
              <CountLink
                to={clientsOf(o.id, o.name)}
                noun="borrower"
                label={counted(undefined, "borrower")}
              />
            </RelatedList>
          </Section>
        }
      />
    </View>
  );
}
