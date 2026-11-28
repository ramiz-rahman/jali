/** What the status line counts, in each mode's words (mode.ts). */
import { describe, expect, it } from "vite-plus/test";
import { MODES, countParts } from "./mode";

const none = { hidden: 0, tucked: 0, folded: 0, focus: undefined };
const text = (...args: Parameters<typeof countParts>) => countParts(...args).join("");

describe("the status line's count", () => {
  it("counts panes in a layout, with what is hidden, tucked and folded", () => {
    expect(text(MODES.layout, { ...none, panes: 1 })).toBe("1 pane · Focus: none");
    expect(
      text(MODES.layout, { panes: 3, hidden: 1, tucked: 2, folded: 1, focus: "launches" }),
    ).toBe("3 panes · 1 hidden · 2 tucked · 1 folded · Focus: launches");
  });

  it("counts views on screen on a page, and not the panes the page hides", () => {
    expect(text(MODES.page, { ...none, panes: 1, hidden: 2, focus: "Overview" })).toBe(
      "1 view on screen · Focus: Overview",
    );
    expect(text(MODES.page, { ...none, panes: 2 })).toBe("2 views on screen · Focus: none");
  });
});
