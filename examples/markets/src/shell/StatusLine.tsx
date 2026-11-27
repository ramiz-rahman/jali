/**
 * The status line: Jali's shelf (tucked and folded panes, as chips), what has focus, and where the prices come from.
 * Keys are in ⌘K and Settings, not printed here; only a mode says its key, the one that leaves it.
 */
import { Shelf, useJaliModel, useJaliState } from "jali-layout/react";
import { BuiltWithJali, Maker } from "@jali-examples/shared/maker/maker";
import { useFeed } from "../market/react";
import type { FeedState } from "../market/types";

export function StatusLine() {
  const focused = useJaliModel((m) => m.panes.find((p) => p.focused)?.title);
  const zoomed = useJaliState((s) => !!s.view.zoomed);
  return (
    <footer className="status" aria-label="Status">
      <BuiltWithJali />
      <Shelf />
      <span className="status-focus">{focused ?? ""}</span>
      {zoomed ? <span className="status-hint">Maximised · Esc to restore</span> : null}
      <Source />
      <Maker />
    </footer>
  );
}

const SAY: Record<FeedState, { long: string; short: string }> = {
  connecting: { long: "Connecting to Kraken for crypto prices", short: "Connecting to Kraken" },
  live: { long: "Crypto live from Kraken", short: "Crypto live" },
  down: {
    long: "Kraken can't be reached, trying again: crypto prices may be old",
    short: "Kraken offline",
  },
};

/**
 * Where the prices come from, at every width: everything but crypto is made up, and crypto is live only while the
 * feed is. A change of the feed's state is announced.
 */
function Source() {
  const feed = useFeed();
  const say = feed ? SAY[feed] : undefined;
  return (
    <span className="status-note" data-feed={feed} role="status">
      {say ? (
        <>
          <span className="live-dot" aria-hidden />
          <span className="note-long">{say.long} · every other market is simulated</span>
          <span className="note-short">{say.short} · rest simulated</span>
        </>
      ) : (
        "Simulated market: every company and price is made up"
      )}
    </span>
  );
}
