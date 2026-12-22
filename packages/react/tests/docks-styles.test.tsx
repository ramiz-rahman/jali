/** Docks without their stylesheet: the frame has no height, so development says which import is missing (J108). */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage } from "@jali/core";
import { JaliRoot, definePane } from "../src";
import { dock, docks } from "../src/docks/feature";

const note = definePane("note", { params: {}, title: "Note", Component: () => <p>Note</p> });
const make = () =>
  createJali({
    panes: [note],
    layout: note({}),
    features: [docks([dock("tools", note({}), { at: "right", open: true })])],
    storage: memoryStorage(),
    size: { width: 1200, height: 600 },
  });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  // The browser lays the frame out: jsdom gives every element no size.
  for (const prop of ["clientWidth", "clientHeight"] as const)
    vi.spyOn(HTMLElement.prototype, prop, "get").mockReturnValue(600);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const said = () => warn.mock.calls.map((c: unknown[]) => String(c[0]));

it("names the stylesheet to import", () => {
  render(<JaliRoot jali={make()} />);
  expect(said()).toHaveLength(1);
  expect(said()[0]).toMatch(/^Jali J108: docks have no styles.*import "jali-layout\/docks\.css"/);
});

it("says nothing once the stylesheet is there", () => {
  const style = document.head.appendChild(document.createElement("style"));
  style.textContent = ".jali-dock-frame { position: relative }";
  render(<JaliRoot jali={make()} />);
  style.remove();
  expect(said()).toEqual([]);
});
