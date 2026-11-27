/**
 * F6 regions (commands/regions.ts): a host region of plain controls, with no tabindex of its own, is entered at its
 * first control, and F6 wraps on from it; a region focus can't enter is passed over, never a trap.
 */
import { afterEach, beforeEach, expect, it } from "vite-plus/test";
import { installKeyboard } from "../src/commands/keyboard";
import { createTestStore } from "./fixtures/workspace";
import type { JaliStore } from "../src/state/store";

let store: JaliStore;
let off: () => void;
let region: HTMLElement;

const f6 = () =>
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent("keydown", { key: "F6", code: "F6", bubbles: true, cancelable: true }),
  );
/** A host region, drawn (jsdom draws nothing, so it says it has a box). */
const hostRegion = (html: string) => {
  const el = document.createElement("nav");
  el.setAttribute("data-pane-region", "");
  el.innerHTML = html;
  el.getClientRects = () => [{}] as unknown as DOMRectList;
  document.body.append(el);
  return el;
};

beforeEach(() => {
  store = createTestStore({ initial: { area: { width: 1600, height: 900 } } });
  store.actions.preset("order-chain");
  off = installKeyboard(store);
});
afterEach(() => {
  off();
  region.remove();
});

it("a toolbar of plain buttons is entered at its first, and the next F6 wraps to the first pane", () => {
  region = hostRegion('<button type="button">Save</button>');
  const visible = store.model().visible;
  store.actions.focusPane(visible.at(-1)!);
  f6();
  expect(document.activeElement).toBe(region.querySelector("button"));
  f6();
  expect(store.get().view.focused).toBe(visible[0]);
});

it("a region with nothing to focus is passed over: F6 goes on to the first pane", () => {
  region = hostRegion("<p>Nothing to press</p>");
  const visible = store.model().visible;
  store.actions.focusPane(visible.at(-1)!);
  f6();
  expect(store.get().view.focused).toBe(visible[0]);
});
