/**
 * The application's header, as a record's header reads in a CRM: who is asking (their initials, their name), for what
 * and on which home, how much, and the decision at the right (decision.tsx). The ratios an underwriter qualifies the loan on are not here: Overview's "What to check" and the
 * Application view say each against its limit, once.
 *
 * Collapsed (chrome.ts), it is one line: who, the program, the amount and the decision, so the views get the height.
 * It is the same markup either way (`data-compact`); header.css lays it out as the full header or as the line.
 */
import { useAssessment } from "../data";
import { amountLabel, cityLine, day, household, initials, product, usd } from "../model/words";
import { useChrome } from "./chrome";
import { CollapseToggle } from "./collapse-toggle";
import { Decision } from "./decision";
import { PersonaSwitch } from "./persona-switch";
import { QueueSheet } from "./queue/sheet";

export function ApplicationHeader({ item }: { item: number }) {
  const { app, borrower, property } = useAssessment(item);
  const collapsed = useChrome().header;
  const name = borrower ? household(borrower.name, borrower.co_borrower) : "…";

  return (
    <section
      className="item-head"
      data-compact={collapsed ? "" : undefined}
      aria-label={`Application ${item}`}
    >
      <div className="item-id">
        <span className="item-avatar" aria-hidden>
          {borrower ? initials(borrower.name) : ""}
        </span>
        <div className="item-name" key={item}>
          <div className="item-kicker">
            <span className="pk-mono">#{item}</span>
            {app ? (
              <>
                <span className="item-purpose"> · {app.purpose}</span> · {product(app)}
              </>
            ) : null}
          </div>
          <h1>{name}</h1>
          <div className="item-where">
            {property ? (
              <>
                {property.address}, {cityLine(property)}
                <span className="item-type">
                  <span className="item-dot" aria-hidden>
                    ·
                  </span>
                  {property.property_type}
                  {app && app.occupancy !== "Primary residence" ? ` · ${app.occupancy}` : ""}
                </span>
              </>
            ) : (
              " "
            )}
          </div>
        </div>
        {app ? (
          <div className="item-state">
            <Decision app={app} />
            <span className="item-submitted">
              Submitted {day(app.submitted_at)}
              <PersonaSwitch />
            </span>
          </div>
        ) : null}
        <CollapseToggle part="header" collapsed={collapsed} className="item-toggle" />
      </div>
      {/* How much, and on a phone the queue at the line's end. */}
      <div className="item-foot">
        {app ? (
          <p className="item-loan" key={item}>
            <span className="item-label">{amountLabel(app)}</span>
            <b>{usd(app.amount_cents)}</b>
            {/* A purchase's price; a refinance's or a line's term is in the kicker already. */}
            {app.purchase_price_cents ? (
              <span className="item-against">on a {usd(app.purchase_price_cents)} purchase</span>
            ) : null}
          </p>
        ) : null}
        <QueueSheet item={item} />
      </div>
    </section>
  );
}
