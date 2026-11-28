/** The app's own moves on the workspace, shared by panes and ⌘K commands. */
import type { Jali, NodeId } from "jali-layout";
import type { TicketInbox, TicketRequest } from "../model/ticket";
import { BLOTTER, NEWS, WATCHLIST } from "../panes/kinds";
import { show } from "@jali-examples/shared/kit/workspace";

/** The blotter: on a desk without one, it opens as a tab of the news, so the desk keeps its shape. */
export function showBlotter(jali: Jali, from?: NodeId) {
  const beside = jali.model().panes.find((p) => p.ref.kind === NEWS);
  return show(jali, { kind: BLOTTER, params: {} }, { from, tabWith: beside?.id });
}

/** Fill the order ticket with a side and an instrument, and bring the blotter that holds it. */
export function prepareTicket(
  jali: Jali,
  ticket: TicketInbox,
  request: TicketRequest,
  from?: NodeId,
) {
  ticket.send(request);
  showBlotter(jali, from);
}

/** The list "Add to watchlist" adds to: the focused watchlist's, else the first on the desk's, else Core. */
export function watchlistFor(jali: Jali): string {
  const lists = jali.model().panes.filter((p) => p.ref.kind === WATCHLIST);
  const pane = lists.find((p) => p.focused) ?? lists[0];
  return pane ? String(pane.ref.params.list) : "core";
}
