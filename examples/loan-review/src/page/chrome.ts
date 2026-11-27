/**
 * How much room the review gets: the queue at the left and the application's header can each be collapsed, to a slim
 * strip and to one line, so the views take the rest. The reader's own choice, like Single or Split: it stays in this
 * browser (a convenience; without storage it simply starts open) and never goes in a link.
 *
 * ⌘B collapses the queue, ⌘. both at once (focus); ⌘K has all three. Each has a button where it collapses. The keys
 * are the commands' own (`keys`), so Jali binds them, prints them in ⌘K and the tooltips, and lets the app rebind them.
 */
import type { Command } from "jali-layout";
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

/** Focus: both collapsed, or, when both already are, both open again. */
const toggleFocus = () =>
  store.set((c) => {
    const both = c.queue && c.header;
    return { queue: !both, header: !both };
  });

/** Each command's id: the buttons that collapse a part print its keys (`useJaliShortcut`). */
export const CHROME_COMMAND = {
  queue: "loan-review.queue",
  header: "loan-review.header",
  focus: "loan-review.focus",
} as const satisfies Record<ChromePart | "focus", string>;

/** The width the queue becomes a sheet below (header.css, queue.css and layout.css say the same: 767px). */
const SHEET_BELOW = 768;
const queueIsSheet = () => !matchMedia(`(min-width: ${SHEET_BELOW}px)`).matches;

/** In ⌘K, with their keys: with a modifier, so they never take a key someone is typing (WCAG 2.1.4). */
export const chromeCommands: Command[] = [
  {
    id: CHROME_COMMAND.queue,
    title: "Collapse or expand the queue",
    group: "Loan review",
    keys: "Mod+B",
    disabled: () => queueIsSheet() && "On a narrow window the queue is a sheet",
    run: () => toggle("queue"),
  },
  {
    id: CHROME_COMMAND.header,
    title: "Collapse or expand the application's header",
    group: "Loan review",
    run: () => toggle("header"),
  },
  {
    id: CHROME_COMMAND.focus,
    title: "Focus on the review: collapse the queue and header",
    group: "Loan review",
    keys: "Mod+.",
    run: toggleFocus,
  },
];
