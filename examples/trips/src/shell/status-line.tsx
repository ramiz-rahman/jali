/**
 * The status line: Jali's shelf (tucked panes, as chips), a word while a pane is maximised, and a plain note that the
 * businesses and prices are made up. No row of keys: ⌘K lists every command with its key, and the top bar's search
 * shows its /.
 */
import { Shelf, useJaliState } from "jali-layout/react";
import { BuiltWithJali, Maker } from "@jali-examples/shared/maker/maker";
import "./status-line.css";

export function StatusLine() {
  const zoomed = useJaliState((s) => !!s.view.zoomed);
  return (
    <footer className="status" aria-label="Status">
      <BuiltWithJali />
      <Shelf />
      {zoomed ? <span className="status-hint">Maximised. Esc to restore.</span> : null}
      {/* The long note where there is room; a phone gets the same fact in a line that fits. */}
      <span className="status-note">
        <span className="status-note-long">
          Hotels, restaurants and every price (in US dollars) are made up
        </span>
        <span className="status-note-short">Every business and price is made up</span>
      </span>
      <Maker />
    </footer>
  );
}
