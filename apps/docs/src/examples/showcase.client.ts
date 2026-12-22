/**
 * The home page's showcase (ExampleShowcase in ./ExampleApp.tsx): six apps as tabs. A tab shows its app's panel; the
 * arrows, Home and End move along the tabs while one has focus, and 1 to 6 choose an app from anywhere in the
 * showcase.
 *
 * The apps also advance on their own, but never while someone reads: only while the showcase is on screen, and not
 * while the pointer or focus is in it (until 2 s after they leave) or the page is hidden. The active tab's underline
 * fills as the time runs (a CSS animation; its end moves to the next app, and pausing pauses it). Choosing a tab
 * stops it for good, the Pause button for as long as they like, and with reduced motion it never starts.
 */
import { copyText, showCopied } from "../client/clipboard";
import { all, rovingIndex } from "../client/dom";

const GRACE = 2000;

function initTabs(showcase: HTMLElement) {
  const tabs = all<HTMLButtonElement>('[role="tab"]', showcase);
  const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")!)!);
  const play = showcase.querySelector<HTMLButtonElement>("[data-showcase-play]");
  const current = () => tabs.findIndex((t) => t.getAttribute("aria-selected") === "true");

  function choose(i: number, focus = false) {
    tabs.forEach((tab, j) => {
      const on = i === j;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      panels[j]!.hidden = !on;
    });
    if (focus) tabs[i]!.focus();
    reveal(tabs[i]!);
  }
  // Where the tabs scroll (a phone), the chosen one is brought to the strip's middle, without moving the page.
  function reveal(tab: HTMLElement) {
    const strip = tab.parentElement!;
    if (strip.scrollWidth <= strip.clientWidth) return;
    const left =
      tab.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    strip.scrollTo({
      left: left - (strip.clientWidth - tab.offsetWidth) / 2,
      behavior: smooth ? "smooth" : "auto",
    });
  }

  // Why it is held still now: "offscreen", "hidden", "pointer", "focus", "paused" (the button).
  const holds = new Set(["offscreen"]);
  const timers: Record<string, number> = {};
  let auto = !!play && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sync = () => {
    if (auto) showcase.dataset.auto = holds.size ? "held" : "run";
  };
  const hold = (why: string, on: boolean, later = false) => {
    clearTimeout(timers[why]);
    if (on || !later) {
      holds[on ? "add" : "delete"](why);
      sync();
    } else timers[why] = window.setTimeout(() => hold(why, false), GRACE);
  };
  // The reader has taken over: nothing moves again.
  const stop = () => {
    if (!auto) return;
    auto = false;
    delete showcase.dataset.auto;
    play!.hidden = true;
  };

  showcase.addEventListener("click", (e) => {
    const tab = (e.target as Element).closest('[role="tab"]');
    if (tab) {
      stop();
      choose(tabs.indexOf(tab as HTMLButtonElement));
    }
  });

  showcase.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= tabs.length) {
      e.preventDefault();
      stop();
      choose(n - 1, true);
      return;
    }
    if (!(e.target as Element).closest('[role="tab"]')) return;
    const to = rovingIndex(e, current(), tabs.length);
    if (to < 0) return;
    e.preventDefault();
    stop();
    choose(to, true);
  });

  if (!auto) return;
  showcase.addEventListener("animationend", (e) => {
    if (auto && e.animationName === "showcase-fill") choose((current() + 1) % tabs.length);
  });
  play!.addEventListener("click", () => {
    const paused = !holds.has("paused");
    play!.dataset.state = paused ? "off" : "on";
    hold("paused", paused);
  });
  showcase.addEventListener("pointerenter", () => hold("pointer", true));
  showcase.addEventListener("pointerleave", () => hold("pointer", false, true));
  // Focus on the button itself doesn't hold: pressing Play should play.
  showcase.addEventListener("focusin", (e) => hold("focus", e.target !== play));
  showcase.addEventListener("focusout", (e) => {
    if (!showcase.contains(e.relatedTarget as Node)) hold("focus", false, true);
  });
  document.addEventListener("visibilitychange", () => hold("hidden", document.hidden));
  new IntersectionObserver(([entry]) => hold("offscreen", !entry!.isIntersecting), {
    rootMargin: "-25% 0px",
  }).observe(showcase);
  play!.dataset.state = "on";
  play!.hidden = false;
  sync();
}

export function initShowcase() {
  for (const button of all<HTMLButtonElement>("[data-copy-demo]")) {
    button.hidden = false;
    button.addEventListener("click", () => {
      const url = new URL(button.dataset.copyDemo!, location.href).href;
      void copyText(url).then((ok) => {
        if (ok) showCopied(button, true, { text: "Copy link" });
        else window.prompt("Copy this link", url);
      });
    });
  }
  for (const showcase of all("[data-showcase]")) initTabs(showcase);
}
