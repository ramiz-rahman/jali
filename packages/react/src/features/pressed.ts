/**
 * `pressed()`: `data-pressed` on Jali's controls while they are held, by pointer or key, for a theme that draws a key
 * going down. Jali's own styles don't read it. The listening is core's (`pressedFeature`); which controls carry it is
 * React's markup.
 *
 *   createJali({ panes, layout, features: [pressed()] });
 */
import { pressedFeature, type Feature } from "@jali/core/adapter";

/** The controls `pressed()` marks while held: public parts (parts.ts lists `data-pressed` on each). */
export const PRESSABLE = [
  ".jali-pane-action",
  ".jali-icon-btn",
  ".jali-tab",
  ".jali-tab-close",
  ".jali-tab-putback",
  ".jali-tab-add",
  ".jali-tab-more",
  ".jali-tab-folded",
  ".jali-shelf-chip-main",
  ".jali-shelf-chip-put",
  ".jali-shelf-more",
  ".jali-shelf-menu-item",
  ".jali-follow-toggle",
  ".jali-switch-item",
  ".jali-page-tab",
  ".jali-dialog-button",
  "[data-menu-item]",
].join(", ");

export const pressed = (): Feature =>
  pressedFeature({
    pressable: PRESSABLE,
    // A root and a surface carry [data-jali] (JaliRoot, Pop out's window); the dialogs' layer [data-jali-layer].
    instanceAt: (el) => el.closest("[data-jali], [data-jali-layer]"),
  });
