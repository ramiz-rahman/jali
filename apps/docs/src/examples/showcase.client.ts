/**
 * The home page's showcase (ExampleShowcase in ./ExampleApp.tsx): six apps as tabs. A tab shows its app's panel; the
 * arrows, Home and End move along the tabs while one has focus, and 1 to 6 choose an app from anywhere in the
 * showcase. Nothing changes on its own: the reader chooses.
 */
import { all, rovingIndex } from "../client/dom";

function initTabs(showcase: HTMLElement) {
  const tabs = all<HTMLButtonElement>('[role="tab"]', showcase);
  const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")!)!);
  const current = () => tabs.findIndex((t) => t.getAttribute("aria-selected") === "true");

  function choose(i: number, focus = false) {
    tabs.forEach((tab, j) => {
      const on = i === j;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      panels[j]!.hidden = !on;
    });
    if (focus) tabs[i]!.focus();
  }

  showcase.addEventListener("click", (e) => {
    const tab = (e.target as Element).closest('[role="tab"]');
    if (tab) choose(tabs.indexOf(tab as HTMLButtonElement));
  });

  showcase.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= tabs.length) {
      e.preventDefault();
      choose(n - 1, true);
      return;
    }
    if (!(e.target as Element).closest('[role="tab"]')) return;
    const to = rovingIndex(e, current(), tabs.length);
    if (to < 0) return;
    e.preventDefault();
    choose(to, true);
  });
}

export function initShowcase() {
  for (const showcase of all("[data-showcase]")) initTabs(showcase);
}
