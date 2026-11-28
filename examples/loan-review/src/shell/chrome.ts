/**
 * How much room the review gets: the queue at the left and the application's header can each be collapsed, to a slim
 * strip and to one line, so the views take the rest. The reader's own choice, like Single or Split: it stays in this
 * browser (a convenience; without storage it simply starts open) and never goes in a link.
 *
 * ⌘B collapses the queue, ⌘. both at once (focus); ⌘K has all three (workspace/commands.ts). Each has a button where
 * it collapses (collapse-toggle.tsx).
 */
import { useEffect } from "react";
import { useJaliState } from "jali-layout/react";
import { createKeptStore, isRecord, useStore, type Kept } from "@jali-examples/shared/store";

/** What is collapsed: the queue to a slim strip, the header to one line. */
export interface Chrome {
  queue: boolean;
  header: boolean;
}

/** A part of the chrome that collapses. */
export type ChromePart = keyof Chrome;

const KEPT: Kept<Chrome> = {
  key: "loan-review:collapsed",
  version: 1,
  fallback: { queue: false, header: false },
  parse: (v) => (isRecord(v) ? { queue: v.queue === true, header: v.header === true } : undefined),
};

const store = createKeptStore(KEPT);

export const useChrome = () => useStore(store, (c) => c);

/** Collapses `part`, or expands it again. */
export const toggle = (part: ChromePart) => store.set((c) => ({ ...c, [part]: !c[part] }));

/** A window shorter than this has too little height for the full header above Split view's panes. */
const SHORT_BELOW = 800;

/**
 * In Split view on a short window, the header starts collapsed, as its button would leave it. It is decided once, as
 * the page opens in Split view or the reader switches to it, and never again until then: a resize doesn't collapse
 * it, and a header the reader expands stays expanded.
 */
export function useRoomForSplit() {
  const split = useJaliState((s) => s.page?.mode === "split");
  useEffect(() => {
    if (split && window.innerHeight < SHORT_BELOW)
      store.set((c) => (c.header ? c : { ...c, header: true }));
  }, [split]);
}

/** Focus: both collapsed, or, when both already are, both open again. */
export const toggleFocus = () =>
  store.set((c) => {
    const both = c.queue && c.header;
    return { queue: !both, header: !both };
  });
