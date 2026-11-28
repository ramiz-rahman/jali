/**
 * Loan review's commands in ⌘K, each with its keys: ⌘B collapses the queue, ⌘. both the queue and the header at once
 * (focus), and the header has a command without a key. The keys are the commands' own (`keys`), so Jali binds them,
 * prints them in ⌘K and the tooltips, and lets the app rebind them. What they collapse is the shell's (shell/chrome.ts).
 */
import type { Command } from "jali-layout";
import { toggle, toggleFocus, type ChromePart } from "../shell/chrome";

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
