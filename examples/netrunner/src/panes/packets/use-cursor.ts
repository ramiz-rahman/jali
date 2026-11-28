/**
 * The packet list's cursor, which is the list's selection in Jali: what the dissection, bytes, layers and ladder
 * following the list show. It starts on the first row, and a filter that hides it says so.
 */
import { useEffect, useRef } from "react";
import { useJaliState, type PaneProps } from "jali-layout/react";
import type { Capture, Packet } from "#src/packets/types.ts";
import { packet } from "../packet";
import { packetOf, type PacketAt } from "../refs";

export function usePacketCursor({
  node,
  select,
  capture,
  rows,
}: Pick<PaneProps, "node" | "select"> & {
  capture: Capture;
  /** The packets the filter leaves, in order. */
  rows: readonly Packet[];
}) {
  const selected = useJaliState((s) => s.selection[node.id]?.ref);
  const picked = packetOf(selected);
  /** The packet the cursor is on, by number. */
  const cursorN = picked?.capture === capture.id ? picked.n : undefined;
  /** Its row: -1 when the filter hides it, or there is none. */
  const at = cursorN === undefined ? -1 : rows.findIndex((p) => p.n === cursorN);
  const current = cursorN === undefined ? undefined : capture.packets[cursorN - 1];
  // A packet of this capture by number, as the params the packet panes take.
  const of = (n: number): PacketAt => ({ capture: capture.id, n });
  const moveTo = (n: number) => select(packet(of(n)));

  // Nothing selected on this list yet (a new capture, or no following packet pane): start on the first row.
  const first = rows[0]?.n;
  useEffect(() => {
    if (cursorN === undefined && first !== undefined)
      select(packet({ capture: capture.id, n: first }));
  }, [cursorN, first, capture.id, select]);

  // A filter that hides the selected packet says so, once, as it changes: the detail keeps the packet, with Jali's
  // "not in the current results" note. The whole capture is loaded, so "not in results" is known, not guessed.
  const hidden = cursorN !== undefined && at < 0;
  const reported = useRef(hidden);
  useEffect(() => {
    if (reported.current === hidden || cursorN === undefined) return;
    reported.current = hidden;
    select(packet({ capture: capture.id, n: cursorN }), hidden ? { inResults: false } : undefined);
  }, [hidden, cursorN, capture.id, select]);

  return { cursorN, at, current, of, moveTo };
}
