/**
 * The views of one instrument, in one table: ⌘K's "Open … for…" commands and the launcher's buttons are both made
 * from it, so they offer the same views, and neither offers a book or a tape for what doesn't trade.
 */
import type { ObjectRef } from "jali-layout";
import { facts } from "../market/classes";
import type { Instrument } from "../market/types";
import { book } from "./book";
import { chart } from "./chart";
import { news } from "./news";
import { quote } from "./quote";
import { tape } from "./tape";

export interface InstrumentView {
  /** Its ⌘K command's id. */
  id: string;
  /** On the launcher's button: "Order book". */
  label: string;
  /** In ⌘K's "Open … for…": "order book". */
  phrase: string;
  make: (p: { symbol: string }) => ObjectRef;
  /** A book and a tape are only for what trades. */
  tradableOnly?: true;
}

export const INSTRUMENT_VIEWS: readonly InstrumentView[] = [
  { id: "markets.chart", label: "Chart", phrase: "chart", make: chart },
  { id: "markets.quote", label: "Quote", phrase: "quote", make: quote },
  {
    id: "markets.book",
    label: "Order book",
    phrase: "order book",
    make: book,
    tradableOnly: true,
  },
  { id: "markets.tape", label: "Trades", phrase: "time and sales", make: tape, tradableOnly: true },
  { id: "markets.news", label: "News", phrase: "news", make: news },
];

/** Whether `view` has something to show for `inst`. */
export const shows = (view: InstrumentView, inst: Instrument) =>
  !view.tradableOnly || facts(inst).tradable;
