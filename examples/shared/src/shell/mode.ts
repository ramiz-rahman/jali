/**
 * The shell's two modes, said once: a free layout of panes (Data Studio), or a curated page of views (Loan review).
 * The top bar, the status line and the toasts read what differs from here rather than each asking whether there is a
 * page.
 */
import type { CSSProperties } from "react";
import { useJaliState } from "jali-layout/react";

export const MODES = {
  page: {
    /** What the top bar holds: the page's own bar, or the presets. */
    bar: "page",
    /** What the status line counts. */
    noun: ["view", "views"],
    /** The count says the views are on screen ("2 views on screen"). */
    onScreen: true,
    /** Fetch and cache stats are for looking at the data layer, in a layout; a curated page speaks in views. */
    stats: false,
    /** Panes a page hides (no slot, no tab) are the page's business, not counted. */
    hidden: false,
    /** What Copy link copies a link to. */
    linkTo: "item",
    /** Toasts sit over the queue (bottom-left, narrow), never over a view's content. */
    toaster: {
      position: "bottom-left",
      offset: { bottom: 40, left: 10 },
      mobileOffset: { bottom: 40, left: 10 },
      style: { "--width": "250px" } as CSSProperties,
    },
  },
  layout: {
    bar: "presets",
    noun: ["pane", "panes"],
    onScreen: false,
    stats: true,
    hidden: true,
    linkTo: "layout",
    toaster: { position: "bottom-right", offset: { bottom: 40, right: 12 } },
  },
} as const;

export type ShellMode = (typeof MODES)[keyof typeof MODES];

/** The mode the shell is in: a page while Jali shows one, else a layout. */
export const useShellMode = (): ShellMode =>
  MODES[useJaliState((s) => (s.page ? "page" : "layout"))];

/**
 * The status line's count, in the mode's words: "3 panes · 1 hidden · 2 tucked · Focus: launches". In parts, as the
 * line renders them, so each stays its own run of text.
 */
export function countParts(
  mode: ShellMode,
  c: { panes: number; hidden: number; tucked: number; folded: number; focus: string | undefined },
): string[] {
  const [one, many] = mode.noun;
  return [
    `${c.panes} ${c.panes === 1 ? one : many}${mode.onScreen ? " on screen" : ""}`,
    mode.hidden && c.hidden ? ` · ${c.hidden} hidden` : "",
    c.tucked ? ` · ${c.tucked} tucked` : "",
    c.folded ? ` · ${c.folded} folded` : "",
    " · ",
    "Focus: ",
    c.focus ?? "none",
  ].filter(Boolean);
}
