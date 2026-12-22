// @vitest-environment jsdom
import { afterEach, expect, it } from "vite-plus/test";
import { ownStyles } from "../src/dom/own-styles";

afterEach(() => void (document.body.innerHTML = ""));

it("touches only Jali's elements that a server gave a style, where the browser dropped it", () => {
  document.body.innerHTML = `
    <div data-jali style="--jali-gap: 6px"></div>
    <div id="plain" class="jali-pane-header"></div>
    <p id="app" style="color: red"></p>`;
  const [root] = document.querySelectorAll<HTMLElement>("[data-jali]");
  const app = document.getElementById("app")!;
  // What a strict `style-src` leaves: the attribute, and an empty declaration.
  const dropped = { length: 0, cssText: "" };
  for (const el of [root!, app]) Object.defineProperty(el, "style", { value: { ...dropped } });
  ownStyles();
  expect(root!.style.cssText).toBe("--jali-gap: 6px");
  expect(app.style.cssText).toBe("");
  expect(document.getElementById("plain")!.hasAttribute("style")).toBe(false);
});
