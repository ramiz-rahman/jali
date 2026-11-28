/**
 * The application's header, as a record's header reads in a CRM: the applicant's photo (ui/atoms/portrait.tsx), their name
 * with where the application stands beside it, then where the home is, what it is and which application this is;
 * at the right, the decision (decision.tsx). Under them, four facts with their labels: how much, against what, the
 * program and when it came in. The ratios an underwriter qualifies the loan on are not here: Overview's "What to
 * check" and the Application view say each against its limit, once.
 *
 * Collapsed (chrome.ts), it is one line: the photo, who, where it stands, the amount and the decision, so the views
 * get the height. It is the same markup either way (`data-compact`); header.css lays it out as the full header or as
 * the line.
 */
import { HashIcon, HouseLineIcon, MapPinIcon } from "@phosphor-icons/react";
import { useApplication } from "../data/hooks";
import type { Application, Property } from "../model/book";
import { headlineFacts } from "../model/headline";
import { cityLine, household } from "../model/words";
import { useChrome, useRoomForSplit } from "./chrome";
import { CollapseToggle } from "./collapse-toggle";
import { StatusPill } from "../panes/parts/status";
import { Decision } from "./decision";
import { PersonaSwitch } from "./persona-switch";
import { Portrait } from "../ui/atoms/portrait";
import { QueueSheet } from "./queue/sheet";

export function ApplicationHeader({ item }: { item: number }) {
  const { app: read, borrower, property } = useApplication(item);
  const app = read.data ?? undefined;
  const collapsed = useChrome().header;
  useRoomForSplit();
  // An application the database doesn't have says so, as the views beside it do, rather than loading for ever.
  const name =
    read.data === null
      ? `Application ${item} no longer exists`
      : borrower
        ? household(borrower.name, borrower.co_borrower)
        : "…";
  const facts = app ? headlineFacts(app, property) : [];

  return (
    <section
      className="item-head"
      data-compact={collapsed ? "" : undefined}
      aria-label={`Application ${item}`}
    >
      <div className="item-id">
        <Portrait name={borrower?.name} className="item-photo" />
        <div className="item-name" key={item}>
          <div className="item-title">
            <h1>{name}</h1>
            {app ? <StatusPill key={app.status} status={app.status} /> : null}
          </div>
          <Meta item={item} app={app} property={property} />
        </div>
        {app ? (
          <div className="item-state">
            <Decision app={app} />
          </div>
        ) : null}
        <CollapseToggle part="header" collapsed={collapsed} className="item-toggle" />
      </div>
      {/* The facts; the demo's persona switch at the line's end, and on a phone the queue. */}
      <div className="item-foot">
        <dl className="item-facts" key={item}>
          {facts.map((f) => (
            <div key={f.id} data-fact={f.id}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
        <PersonaSwitch />
        <QueueSheet item={item} />
      </div>
    </section>
  );
}

/** Under the name: where the home is, what it is, and which application this is. */
function Meta({
  item,
  app,
  property,
}: {
  item: number;
  app: Application | undefined;
  property: Property | undefined;
}) {
  return (
    <ul className="item-meta">
      {property ? (
        <>
          <li className="item-where">
            <MapPinIcon size={15} aria-hidden />
            {property.address}, {cityLine(property)}
          </li>
          <li className="item-type">
            <HouseLineIcon size={15} aria-hidden />
            {property.property_type}
            {app && app.occupancy !== "Primary residence" ? `, ${app.occupancy}` : ""}
          </li>
        </>
      ) : null}
      {app ? (
        <li className="item-number">
          <HashIcon size={15} aria-hidden />
          <span>
            Application {item}
            <span className="item-purpose"> · {app.purpose}</span>
          </span>
        </li>
      ) : null}
    </ul>
  );
}
