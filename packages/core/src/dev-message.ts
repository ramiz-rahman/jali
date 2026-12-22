/**
 * Jali's development messages, each with a stable code that the troubleshooting page explains under the same name:
 * `Jali J103: the panes measure 0 pixels high, … (https://…/guides/troubleshooting#j103)`. A production build drops
 * the checks that say them, and with them this module.
 *
 * Codes never change meaning and are never reused; a message that goes away retires its code.
 */
export type DevCode =
  /** An option, or a component's prop, the function doesn't know. */
  | "J001"
  /** A message key that moved. */
  | "J002"
  /** A kind's size that contradicts another (a `min` above its `max`). */
  | "J003"
  /** A kind named twice in `panes`. */
  | "J004"
  /** `keyboard.scope` that is neither "page" nor "local". */
  | "J005"
  /** Two presets with one id. */
  | "J006"
  /** `preset` naming no preset. */
  | "J007"
  /** A pane's component threw (the default `onPaneError`). */
  | "J008"
  /** A change that should move nothing moved panes: a bug in Jali. */
  | "J009"
  /** A starting layout that can't be shown. */
  | "J010"
  /** A starting layout no link can reopen: the address is left as it was. */
  | "J011"
  /** The browser refused a history write. */
  | "J012"
  /** A key binding that was ignored. */
  | "J013"
  /** An invalid value in `createJali({ settings })`. */
  | "J014"
  /** A pane in a layout linked to no pane there. */
  | "J015"
  /** A curated page made without `definePage`'s parts. */
  | "J101"
  /** `usePane(kind)` in a pane of another kind. */
  | "J102"
  /** Panes that measure 0 pixels high. */
  | "J103"
  /** Two roots with one id. */
  | "J104"
  /** A `useDerived` that reads a drag's pointer. */
  | "J105"
  /** Two instances with one name. */
  | "J106"
  /** A curated page's Header got shorter right after docks gave it room, as a Header sized in script does. */
  | "J107"
  /** Docks without `docks.css`. */
  | "J108";

/** Where each code is explained. */
const TROUBLESHOOTING = "https://jali.ramizrahman.com/guides/troubleshooting";

/** A development message: its code, what happened and what to do, and where the code is explained. */
export const devMessage = (code: DevCode, text: string): string =>
  `Jali ${code}: ${text} (${TROUBLESHOOTING}#${code.toLowerCase()})`;
