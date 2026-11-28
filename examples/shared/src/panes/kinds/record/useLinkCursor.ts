import { useEffect, useMemo, useRef } from "react";
import { sameRef } from "jali-layout";
import { useJaliState, type PaneProps } from "jali-layout/react";
import type { ObjectRef, RelatedList, Row, TableInfo, TableName } from "../../../data/types";
import { foreignKeyRef, relatedRef, rowId } from "../../../data/refs";

/**
 * A record is also a list: of its links, its keys (the records it points at) and the related lists that point at it.
 * The link opened from it is its selection, so the pane it opens follows the record. When the record changes (the
 * list it follows moved on), it selects the same link of the new record, and that pane moves too: the customer beside
 * an order follows the order. As the layout opens, Jali starts the selection on what its follower shows (`selects:
 * "record"`), and the cursor learns which link that is. Returns the `openBeside` to use for links: it selects the
 * link first.
 */
export function useLinkCursor({
  node,
  table,
  id,
  info,
  row,
  lists,
  select,
  openLink,
}: Pick<PaneProps, "node" | "select"> & {
  table: TableName;
  id: string;
  info: TableInfo | undefined;
  row: Row | undefined;
  lists: RelatedList[] | undefined;
  openLink: PaneProps["openBeside"];
}): PaneProps["openBeside"] {
  const selected = useJaliState((s) => s.selection[node.id]?.ref);
  // Each link of this record by what names it from one record to the next: a key by its column, a list by its label
  // (a column's name is an identifier, a label is words, so the two never clash). Only once the row loaded is this
  // record's (a row still loading names nothing yet).
  const links = useMemo(() => {
    const m = new Map<string, ObjectRef | null>();
    if (!info || !row || rowId(info, row) !== id) return m;
    for (const c of info.columns)
      if (c.linksTo) m.set(c.name, foreignKeyRef(c, row[c.name] ?? null));
    for (const list of lists ?? []) m.set(list.label, relatedRef(list));
    return m;
  }, [info, row, lists, id]);
  const on = useRef<string | null>(null);
  // Learn the link the selection names: one opened here, or the follower's object as the layout opened.
  useEffect(() => {
    if (!selected) return;
    for (const [name, ref] of links)
      if (ref && sameRef(ref, selected)) {
        on.current = name;
        return;
      }
  }, [selected, links]);
  // A new record: select its link of the same name (none, when it has no value there), once that link is known.
  const shown = useRef(`${table}:${id}`);
  useEffect(() => {
    const here = `${table}:${id}`;
    if (shown.current === here || !on.current || !links.has(on.current)) return;
    shown.current = here;
    const next = links.get(on.current) ?? null;
    if (!sameRef(next ?? undefined, selected)) select(next);
    // The selection is read, not watched: only a new record (and its links arriving) moves it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, id, links, select]);

  return (ref, options) => {
    for (const [name, link] of links)
      if (link && sameRef(link, ref)) {
        on.current = name;
        select(ref);
        break;
      }
    return openLink(ref, options);
  };
}
