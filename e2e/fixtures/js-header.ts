/**
 * Test-only script-driven Header behaviour for e2e tests: adds a 60 px overflow row through a ResizeObserver whenever
 * the curated page's Header narrows below `threshold` px, and removes it when wide again, like an app Header
 * toolbar that reflows in script instead of CSS. Also records store updates, header mutations and ResizeObserver loop
 * errors over a window of animation frames so tests can assert the page settles cleanly.
 */
import type { Page } from "@playwright/test";

export interface SettleWindowStats {
  storeUpdates: number;
  headerChanges: number;
  roLoopErrors: number;
}

declare global {
  interface Window {
    __jali?: {
      actions?: unknown;
      subscribe?: (fn: () => void) => () => void;
    };
    __jsHeaderStats?: SettleWindowStats;
  }
}

/** Attach the ResizeObserver-driven 60 px row to the curated page's Header and start tracking loop stats. With
 *  `delay`, the row follows the width that many ms late, as a debounced script does. */
export async function installScriptHeader(page: Page, threshold = 700, rowHeight = 60, delay = 0) {
  await page.evaluate(
    ({ threshold, rowHeight, delay }) => {
      const stats: SettleWindowStats = { storeUpdates: 0, headerChanges: 0, roLoopErrors: 0 };
      window.__jsHeaderStats = stats;

      window.addEventListener("error", (e) => {
        if (/ResizeObserver loop/i.test(e.message ?? "")) stats.roLoopErrors += 1;
      });
      window.__jali?.subscribe?.(() => {
        stats.storeUpdates += 1;
      });

      const head = document.querySelector<HTMLElement>(
        ".jali-dock-content .jali-page-main > :first-child",
      );
      if (!head) throw new Error("curated page Header not found");
      const row = document.createElement("div");
      row.setAttribute("data-test-overflow-row", "true");
      row.style.cssText = `height:${rowHeight}px;flex:none`;

      const follow = () => {
        const narrow = head.getBoundingClientRect().width < threshold;
        if (narrow && !row.isConnected) {
          head.append(row);
          stats.headerChanges += 1;
        } else if (!narrow && row.isConnected) {
          row.remove();
          stats.headerChanges += 1;
        }
      };
      let timer = 0;
      new ResizeObserver(() => {
        if (!delay) return follow();
        clearTimeout(timer);
        timer = window.setTimeout(follow, delay);
      }).observe(head);
    },
    { threshold, rowHeight, delay },
  );
}

/** Wait `settleFrames` animation frames, zero the counters, then count activity over the next `measureFrames`. */
export async function measureAfterSettle(
  page: Page,
  settleFrames = 10,
  measureFrames = 60,
): Promise<SettleWindowStats> {
  return page.evaluate(
    async ({ settleFrames, measureFrames }) => {
      const nextFrames = (n: number) =>
        new Promise<void>((resolve) => {
          let left = n;
          const step = () => {
            if (--left <= 0) resolve();
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });

      await nextFrames(settleFrames);
      const stats = window.__jsHeaderStats!;
      stats.storeUpdates = 0;
      stats.headerChanges = 0;
      stats.roLoopErrors = 0;
      await nextFrames(measureFrames);
      return { ...stats };
    },
    { settleFrames, measureFrames },
  );
}
