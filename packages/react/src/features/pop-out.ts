/**
 * `popOut()`: a pane's content in its own window, using Document Picture-in-Picture for the first pane where available. The window is core's
 * (`createPopOutWindow`, features/pop-out.ts there), given React's markup; this gives it
 * to the chrome as a part, which draws a popped-out pane from it.
 *
 *   createJali({ panes, layout, features: [...defaultFeatures(), popOut()] });
 */
import { createPopOutWindow, popOutFeature, type Feature } from "@jali/core/adapter";
import type { ReactParts } from "./feature-parts";

/** Pop out, for `createJali({ features })`. Off for a kind with `allow: { popOut: false }`, or an instance with
 *  `allow: { popOut: false }`. */
export function popOut(): Feature {
  const win = createPopOutWindow({
    root(doc) {
      const root = doc.createElement("div");
      root.className = "jali-popout";
      root.setAttribute("data-jali", "");
      root.setAttribute("data-jali-popout", "");
      return root;
    },
    // The element pane/content.tsx renders the pane's content into, marked for this.
    content: (frame) => frame.querySelector<HTMLElement>(".jali-pane-content > [data-jali-host]"),
    home: (frame) => frame.querySelector<HTMLElement>(".jali-pane-content"),
  });
  return {
    ...popOutFeature(win, { popOut: win } satisfies Pick<ReactParts, "popOut">),
    start: win.started,
  };
}
