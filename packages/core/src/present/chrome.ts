/** How a pane is presented decides its chrome. Tiled panes are islands you can drag, maximise and tuck; one pane at
 *  a time (a phone) each pane is full-bleed, chosen from the switcher. (A curated page's Single view is another thing.) */
export type Presentation = "tiled" | "onePane";

/** What a pane's frame offers, by how it is presented: an adapter asks the capability it needs, never "how am I shown?". */
export interface Chrome {
  /** The header drags the pane (grip shown). */
  draggable: boolean;
  /** Maximise button and header double-click. */
  zoomable: boolean;
  tuckable: boolean;
  /** Border, radius and focus edge. */
  island: boolean;
  /** The header's close button shows even when the header holds tabs (each tab has its own ×). */
  closeWithTabs: boolean;
  /** A Full screen button in the header. */
  fullScreenable: boolean;
  /** The only pane on screen, tiled: full-bleed and quiet (`data-alone`). */
  alone: boolean;
  /** `"hidden"`: the header is there for its title, which names the pane, but visually hidden and inert, with nothing a
   *  keyboard could land on unseen (a curated page's Single view, whose tabs name and choose the one view). */
  header: "shown" | "hidden";
  /** The pane's menu from a right-click on its header, Shift+F10 or the menu key. */
  menu: boolean;
  /** The header's Following / Kept toggle, on a linked pane. */
  follow: boolean;
  /** A double-click on the title (or a tab) renames it, with the `rename()` feature. */
  rename: boolean;
}

/** Each chrome, made once: an adapter may compare them by identity (a frame's memo). Made in one pure call, so a
 *  build that uses none of them (the layout tree alone) drops them all. */
export const CHROME = /* @__PURE__ */ (() => {
  /** What every presentation offers but a curated page's Single view: the header, its menu, follow and rename. */
  const HEADER = { header: "shown", menu: true, follow: true, rename: true } as const;

  const tiled: Chrome = {
    draggable: true,
    zoomable: true,
    tuckable: true,
    island: true,
    closeWithTabs: true,
    fullScreenable: true,
    alone: false,
    ...HEADER,
  };
  const onePane: Chrome = {
    draggable: false,
    zoomable: false,
    tuckable: false,
    island: false,
    closeWithTabs: true,
    fullScreenable: false,
    alone: false,
    ...HEADER,
  };

  /** A presentation's chrome in a curated page's Single view: its header hidden, and nothing in it to use. */
  const bare = (c: Chrome): Chrome => ({
    ...c,
    draggable: false,
    zoomable: false,
    tuckable: false,
    fullScreenable: false,
    header: "hidden",
    menu: false,
    follow: false,
    rename: false,
  });

  return {
    tiled,
    onePane,
    /**
     * A lone pane (the only one on screen, tiled): the chrome grows only when there is something to arrange. Full-bleed
     * with no focus edge (there is nothing to tell it from), no tuck, maximise or drag, and no header close when its tabs
     * carry their own ×. A second pane brings the island back. It may still want the whole screen: a chart, a document,
     * a presentation.
     */
    alone: {
      ...tiled,
      draggable: false,
      zoomable: false,
      tuckable: false,
      island: false,
      closeWithTabs: false,
      alone: true,
    },
    /** A curated page's Single view, tiled. */
    pageTiled: bare(tiled),
    /** A curated page's Single view, one pane at a time (a phone). */
    pageOnePane: bare(onePane),
  } as const satisfies Record<string, Chrome>;
})();

/** The chrome of a placement's frames (`placement()`'s presentation and alone), or in a curated page's Single view. */
export function chromeOf(p: { presentation: Presentation; alone: boolean }, pageSingle: boolean) {
  const { presentation } = p;
  if (pageSingle) return presentation === "tiled" ? CHROME.pageTiled : CHROME.pageOnePane;
  return p.alone ? CHROME.alone : CHROME[presentation];
}
