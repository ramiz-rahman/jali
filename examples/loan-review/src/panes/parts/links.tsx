/**
 * Links to related records and lists. They open with the pane's own link action (`usePane().openBeside`): a peek in
 * Single, beside in Split view. `data-ref` names what a link opens, for tests and tools.
 */
import type { ReactNode } from "react";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import type { ObjectRef } from "jali-layout";
import { useJaliState, usePane } from "jali-layout/react";
import { useBookRecord, useListCount } from "../../data/hooks";
import { BOOK, nameOf, type BookRows, type BookTable, type Named } from "../../model/book";
import { counted, pluralOf } from "../../ui/format";
import { ICONS, recordRef, refKey, type ListRef } from "../../workspace/refs";
import { PERSONA } from "../../workspace/persona";
import { Portrait } from "../../ui/atoms/portrait";

/** How a link is followed here: a peek in Single view and for a processor (workspace/persona.ts), beside in Split view. */
function useLinkVerb() {
  const peeks = PERSONA === "processor";
  return useJaliState((s) => (s.page && (s.page.mode === "single" || peeks) ? "peek" : "beside"));
}

/** A link to `to`, named `name` in its tooltip ("Peek at …", "Open … beside"). */
export function RefLink({
  to,
  children,
  className = "rv-link",
  name,
}: {
  to: ObjectRef;
  children: ReactNode;
  className?: string | undefined;
  name: string;
}) {
  const { openBeside } = usePane();
  const verb = useLinkVerb();
  return (
    <button
      type="button"
      className={className}
      data-ref={refKey(to)}
      onClick={() => openBeside(to)}
      title={verb === "peek" ? `Peek at ${name}` : `Open ${name} beside`}
    >
      {children}
    </button>
  );
}

/** A list of related things (RecordLink, CountLink). */
export const RelatedList = ({ children }: { children: ReactNode }) => (
  <ul className="rv-rels">{children}</ul>
);

/** One line in a list of related things: what it is, a note, and the way to open it. No `to`: plain text. */
function Related({
  to,
  label,
  note,
  icon,
  name,
}: {
  to?: ObjectRef | undefined;
  label: ReactNode;
  note?: ReactNode;
  icon: ReactNode;
  name: string;
}) {
  const body = (
    <>
      <span className="rv-rel-icon" aria-hidden>
        {icon}
      </span>
      <span className="rv-rel-text">
        <span className="rv-rel-label">{label}</span>
        {note ? <span className="rv-rel-note">{note}</span> : null}
      </span>
      {to ? <ArrowUpRightIcon className="rv-rel-go" size={14} aria-hidden /> : null}
    </>
  );
  return (
    <li>
      {to ? (
        <RefLink to={to} className="rv-rel" name={name}>
          {body}
        </RefLink>
      ) : (
        <div className="rv-rel is-static">{body}</div>
      )}
    </li>
  );
}

/**
 * A link to a borrower, property or officer by id: it reads the record itself, and names it once it loads (until
 * then, the table's word for it). `note` says what it is to this view; `avatar` shows initials instead of the icon.
 */
export function RecordLink<T extends Named>({
  table,
  id,
  note,
  avatar,
}: {
  table: T;
  id: number;
  note?: (row: BookRows[T] | undefined) => ReactNode;
  avatar?: boolean;
}) {
  const row = useBookRecord(table, id);
  const Icon = ICONS[table as BookTable];
  const { noun } = BOOK[table];
  const name = row && nameOf(table, row);
  return (
    <Related
      to={recordRef(table, id)}
      name={name ?? `the ${noun.toLowerCase()}`}
      icon={avatar ? <Portrait name={name} className="rv-avatar" /> : <Icon size={15} />}
      label={name ?? noun}
      note={note?.(row)}
    />
  );
}

/**
 * A link to a list (`to`: listRef) as a count in words: "Three applications". It links only when there is something
 * to see. It counts the list itself, unless it is given `count`: the rows it lists, when the view has read them, or a
 * count in other terms ("other applications"). Until the count loads it reads the noun's plural: "Applications".
 */
export function CountLink(props: {
  to: ListRef;
  /** How many, when the view knows (undefined while that loads); without it, the link counts `to`. */
  count?: number | undefined;
  /** What one row is: "mortgage", "other application". */
  noun: string;
  /** Says it in other words than the count. */
  label?: ReactNode;
  note?: ReactNode;
}) {
  const { to, noun, label, note } = props;
  const own = useListCount("count" in props ? undefined : to);
  const count = "count" in props ? props.count : own;
  const Icon = ICONS[to.params.table];
  return (
    <Related
      to={count ? to : undefined}
      name={pluralOf(noun)}
      icon={<Icon size={15} />}
      label={label ?? counted(count, noun)}
      note={note}
    />
  );
}
