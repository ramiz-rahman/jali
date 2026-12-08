/**
 * The page while Kraken sends its first prices (main.tsx waits for them, a few seconds at most): the top bar's place
 * with the brand where the desk will have it, and what the page waits for. It appears only past a moment (styles in
 * shell.css), so a quick answer opens the desk with nothing in between. main.tsx puts the person's theme on the page
 * first.
 */
import type { CSSProperties } from "react";
import { JaliMark } from "../ui/atoms/JaliMark";

/** `waitMs`: the longest the page waits, which the bar fills over. */
export function Loading({ waitMs }: { waitMs: number }) {
  return (
    <div className="app loading">
      <header className="topbar">
        <span className="brand">
          <JaliMark />
          <span>Markets</span>
        </span>
      </header>
      <main className="loading-main">
        <div className="loading-wait" role="status">
          <h1 className="loading-what">Waiting for Kraken’s first crypto prices</h1>
          <p className="loading-then">The desk opens in a few seconds, with them or without.</p>
          <div
            className="loading-bar"
            style={{ "--wait": `${waitMs}ms` } as CSSProperties}
            aria-hidden
          />
        </div>
      </main>
    </div>
  );
}
