/**
 * The parts of Jali's an app can draw itself (`<JaliRoot parts>`): today, the activity mark. Jali renders the app's
 * component wherever it would draw its own; one that throws draws nothing, and the pane stays.
 */
import type { PaneActivity } from "@jali/core";
import { createContext, type ComponentType } from "react";

/** What an activity mark is given: the pane's activity, its words ("Working"), and whether it is the shelf's (a shape as
 *  well as a colour, never colour alone) or the dot after a title, in a tab or in a menu. */
export interface ActivityMarkProps {
  activity: Exclude<PaneActivity, "idle">;
  label: string;
  shape: boolean;
}

/** Parts an app draws in Jali's place, by name. */
export interface JaliParts {
  /** A pane's activity mark: after its title, in its tab, the switcher and menus, and on the shelf. */
  activity?: ComponentType<ActivityMarkProps>;
}

export const PartsContext = /* @__PURE__ */ createContext<JaliParts>({});
