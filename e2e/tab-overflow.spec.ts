/** Tabs: made by you vs made by the layout; the overflow menu when a strip cannot show every tab. */
import { test, expect, review } from "./fixtures/app";

const strip = (page: import("@playwright/test").Page) =>
  page
    .locator(".jali-tabbar")
    .filter({ has: page.locator(".jali-tab-more") })
    .first();

test.describe("tab overflow and marks", () => {
  test('folded panes wait behind one "N folded" chip, not as tabs; its menu says why, and a pick shows the pane there', async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Ten panes", size: { width: 1280, height: 900 } });
    // No folded tabs: the strip is yours. The chip counts the rest.
    await expect(page.locator('[role="tab"][data-folded]')).toHaveCount(0);
    const chip = page.locator(".jali-tab-folded").first();
    const n = Number((await chip.innerText()).match(/\d+/)![0]);
    expect(n).toBeGreaterThan(3);
    await expect(chip).toHaveAccessibleName(`${n} folded panes`);
    await expect(chip).toHaveAttribute("aria-description", "Folded: returns when there's room");
    // Not on the shelf: that is for panes you tucked.
    await expect(page.locator("[data-shelf]")).toHaveCount(0);

    await chip.click();
    const menu = page.getByRole("menu", { name: "Folded panes" });
    await expect(menu).toContainText("Folded for room");
    await expect(menu).toHaveAttribute("aria-description", /No room to show these side by side/);
    const items = menu.getByRole("menuitem");
    await expect(items).toHaveCount(n);
    await page.keyboard.press("Escape");
    await expect(chip).toBeFocused();

    // A pick shows it in this place, and the pane it replaces waits behind the chip instead.
    await chip.click();
    const target = await items.first().getAttribute("data-item");
    await items.first().click();
    const tab = page.locator(`[role="tab"][data-tab="${target}"]`);
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(`section[data-pane="${target}"]`)).toBeVisible();
    await expect(chip).toContainText(`${n} folded`);
  });

  test("the overflow button counts hidden tabs; the menu lists all of them, keys work, the chosen tab is shown", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Ten panes", size: { width: 1280, height: 900 } });
    // Two tabs of yours (tuck the last pane into its neighbour), in a strip too narrow for them.
    await page.evaluate(() => {
      const shown = [...document.querySelectorAll<HTMLElement>("section[data-pane]")].filter(
        (e) => e.style.display !== "none",
      );
      (
        window as unknown as { __jali: { actions: { tuck(id: string): void } } }
      ).__jali.actions.tuck(shown.at(-1)!.dataset.pane!);
    });
    await page.addStyleTag({ content: ".jali-tabs { max-width: 4rem; }" });
    const bar = strip(page);
    const more = bar.locator(".jali-tab-more");
    await expect(more).toBeVisible();
    // The menu lists every pane in the group: its tabs, and those behind the folded chip.
    const folded = Number(
      (
        (
          await bar
            .locator(".jali-tab-folded")
            .innerText()
            .catch(() => "0")
        ).match(/\d+/) ?? ["0"]
      )[0],
    );
    const total = (await bar.getByRole("tab").count()) + folded;
    const n = Number(await more.getAttribute("data-hidden-count"));
    expect(n).toBeGreaterThan(0);
    await expect(more).toHaveText(new RegExp(`\\+${n}`));
    await more.click();
    const menu = page.getByRole("menu", { name: "Tabs in this group" });
    await expect(menu).toBeVisible();
    const items = menu.getByRole("menuitem");
    await expect(items).toHaveCount(total);
    await expect(items.first()).toBeFocused(); // the active tab leads
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(items.last()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();
    // Choose the last tab: it becomes the shown one and scrolls into the strip.
    await more.click();
    await page.keyboard.press("End");
    const target = await items.last().getAttribute("data-item");
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    const tab = page.locator(`[role="tab"][data-tab="${target}"]`);
    await expect(tab).toHaveAttribute("aria-selected", "true");
    const [t, s] = await Promise.all([
      tab.boundingBox(),
      page.locator(".jali-tabs").first().boundingBox(),
    ]);
    expect(t!.x).toBeGreaterThanOrEqual(s!.x - 1);
    expect(t!.x + t!.width).toBeLessThanOrEqual(s!.x + s!.width + 1);
  });

  test("a short strip shortens its tabs' titles before any tab scrolls away, and \"+N\" waits until they still don't fit", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Ten panes", size: { width: 1280, height: 900 } });
    await page.evaluate(() => {
      const shown = [...document.querySelectorAll<HTMLElement>("section[data-pane]")].filter(
        (e) => e.style.display !== "none",
      );
      (
        window as unknown as { __jali: { actions: { tuck(id: string): void } } }
      ).__jali.actions.tuck(shown.at(-1)!.dataset.pane!);
    });
    const bar = page
      .locator(".jali-tabbar")
      .filter({ has: page.locator(".jali-tab-item + .jali-tab-item") })
      .first();
    const tabs = bar.locator(".jali-tabs");
    // Room for the two tabs with their titles cut short, not whole (Studio's Library and Markers at about 335px).
    const whole = await tabs.evaluate((s) =>
      [...s.querySelectorAll<HTMLElement>(":scope > .jali-tab-item")].reduce((sum, i) => {
        const t = i.querySelector<HTMLElement>(".jali-tab-title")!;
        return sum + i.offsetWidth + t.scrollWidth - t.clientWidth;
      }, 0),
    );
    expect(whole).toBeGreaterThan(220);
    await page.addStyleTag({ content: ".jali-tabs { max-width: 200px; }" });
    await app.stable();
    await expect(bar.locator(".jali-tab-more")).toHaveCount(0);
    expect(await tabs.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
    // Too narrow for both even at their least: then "+1".
    await page.addStyleTag({ content: ".jali-tabs { max-width: 8rem; }" });
    await expect(bar.locator(".jali-tab-more")).toHaveText(/\+1/);
  });

  test("a tab's width does not change when it is hovered or its state shows", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Ten panes", size: { width: 1440, height: 900 } });
    const tab = page.locator('[role="tab"]').first();
    const before = (await tab.boundingBox())!.width;
    await tab.hover();
    expect((await tab.boundingBox())!.width).toBe(before);
  });

  test("the loan review shows no overflow button and no folded marks for its page views", async ({
    app,
    page,
  }) => {
    await app.open({
      path: review("?page=loan-review&item=4&tab=application"),
      size: { width: 1280, height: 900 },
    });
    await expect(page.locator(".jali-tab-more")).toHaveCount(0);
    await expect(page.locator("[data-folded]")).toHaveCount(0);
  });

  test("a narrow strip shows its active tab whole, the first one included (finding 30)", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Ten panes", size: { width: 1280, height: 900 } });
    for (const width of [1280, 1100, 900, 800]) {
      await page.setViewportSize({ width, height: 900 });
      await app.stable();
      // The strip shows its active tab again from a ResizeObserver, a frame after the viewport settles.
      const cut = () =>
        page.locator(".jali-tabs").evaluateAll((strips) =>
          strips.flatMap((s) => {
            const tab = s.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
            if (!tab || !s.checkVisibility()) return [];
            const a = tab.getBoundingClientRect(),
              b = s.getBoundingClientRect();
            return a.left < b.left - 1 || a.right > b.right + 1
              ? [
                  `${tab.textContent} ${Math.round(a.left - b.left)}..${Math.round(a.right - b.right)}`,
                ]
              : [];
          }),
        );
      await expect.poll(cut, { message: `width ${width}` }).toEqual([]);
    }
    // A strip narrower than its active tab shows the tab's start ("Ord…"), never its end ("ders").
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.addStyleTag({ content: ".jali-tabs { max-width: 3rem; }" });
    const first = page.locator(".jali-tabs").first().locator('[role="tab"]').first();
    // By key: in a 3rem strip the shown tab, shortened to fit, covers where a pointer would land.
    await first.focus();
    await page.keyboard.press("Enter");
    await expect(first).toHaveAttribute("aria-selected", "true");
    // The strip shows the tab's start from its resize observer, after the narrower strip is laid out.
    await expect
      .poll(async () => {
        const [t, s] = await Promise.all([
          first.boundingBox(),
          page.locator(".jali-tabs").first().boundingBox(),
        ]);
        // Neither is drawn for a moment, while the strip moves to the pane now shown.
        return t && s ? Math.round(t.x) - Math.round(s.x) : -Infinity;
      })
      .toBeGreaterThanOrEqual(-1);
  });

  test("a strip that has room for its tabs again lets the overflow button go, though the button took that room", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Ten panes", size: { width: 1280, height: 900 } });
    await page.evaluate(() => {
      const shown = [...document.querySelectorAll<HTMLElement>("section[data-pane]")].filter(
        (e) => e.style.display !== "none",
      );
      (
        window as unknown as { __jali: { actions: { tuck(id: string): void } } }
      ).__jali.actions.tuck(shown.at(-1)!.dataset.pane!);
    });
    const bar = page
      .locator(".jali-tabbar")
      .filter({ has: page.locator(".jali-tab-item + .jali-tab-item") })
      .first();
    const tabs = bar.locator(".jali-tabs");
    // Tabs that keep their width, as they do at their least, so the bar's width alone decides whether they fit.
    await page.addStyleTag({ content: ".jali-tabs > .jali-tab-item { flex: none; }" });
    // The width the bar needs to show both tabs: theirs, and what else is in the bar beside them.
    const need = await bar.evaluate((b) => {
      const gap = parseFloat(getComputedStyle(b).columnGap) || 0;
      const others = [...b.children].filter((c) => !c.classList.contains("jali-tablist"));
      return (
        b.querySelector(".jali-tabs")!.scrollWidth +
        others.reduce((sum, c) => sum + c.getBoundingClientRect().width + gap, 0)
      );
    });
    // Too narrow for them: the overflow button comes, as it can for a frame before the fonts load.
    const narrow = await page.addStyleTag({
      content: `.jali-tabbar { max-width: ${need - 40}px; }`,
    });
    await expect(bar.locator(".jali-tab-more")).toBeVisible();
    // Room for both tabs, though not for both and the button: the button goes, and the tabs fit.
    await narrow.evaluate((e) => (e as Element).remove());
    await page.addStyleTag({ content: `.jali-tabbar { max-width: ${need + 12}px; }` });
    await expect(bar.locator(".jali-tab-more")).toHaveCount(0);
    await app.stable();
    expect(await tabs.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  });

  test("a strip squeezed past its tabs settles: the overflow button never comes and goes for ever", async ({
    app,
    page,
  }) => {
    // The loop React stops with "Maximum update depth exceeded", which its error boundary turns into a blank pane.
    const loops: string[] = [];
    page.on("console", (m) => {
      if (/Maximum update depth|ResizeObserver loop/.test(m.text())) loops.push(m.text());
    });
    page.on("pageerror", (e) => loops.push(e.message));
    // A strip that corrects its own width in a resize observer: only WebKit reports it as a page error.
    await page.addInitScript(() =>
      window.addEventListener("error", (e) => {
        if (/ResizeObserver loop/.test(e.message)) console.warn(e.message);
      }),
    );
    await app.open({ preset: "Ten panes", size: { width: 1280, height: 900 } });
    await page.evaluate(() => {
      const shown = [...document.querySelectorAll<HTMLElement>("section[data-pane]")].filter(
        (e) => e.style.display !== "none",
      );
      (
        window as unknown as { __jali: { actions: { tuck(id: string): void } } }
      ).__jali.actions.tuck(shown.at(-1)!.dataset.pane!);
    });
    await app.stable();
    const bar = page
      .locator(".jali-tabbar")
      .filter({ has: page.locator(".jali-tab-item + .jali-tab-item") })
      .first();
    await bar.evaluate((b) => b.setAttribute("data-squeezed", ""));
    const squeezed = page.locator("[data-squeezed]");
    // Narrows the bar a pixel at a time, from 240px to 60px, and returns the most times the button came or went at
    // one width. Once is a change of mind about that width; more is the loop.
    const squeeze = (tabStyle: string) =>
      squeezed.evaluate(async (b, tabStyle) => {
        const style = document.head.appendChild(document.createElement("style"));
        let flips = 0,
          worst = 0;
        const seen = new MutationObserver((records) => {
          for (const r of records)
            for (const n of [...r.addedNodes, ...r.removedNodes])
              if (n instanceof HTMLElement && n.matches(".jali-tab-more")) flips++;
        });
        seen.observe(b, { childList: true });
        for (let w = 240; w >= 60; w--) {
          style.textContent = `[data-squeezed] { max-width: ${w}px; } ${tabStyle}`;
          flips = 0;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          worst = Math.max(worst, flips);
        }
        seen.disconnect();
        // All its room back at once, as when the pane beside it closes.
        style.remove();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return worst;
      }, tabStyle);
    // Tabs drawn narrower than the button: giving the button's room back overstated the strip's, so the button went,
    // the tabs overflowed, and it came back.
    expect(
      await squeeze(
        "[data-squeezed] .jali-tabs > .jali-tab-item { width: 18px; min-width: 18px; max-width: 18px; overflow: hidden; }",
      ),
    ).toBeLessThanOrEqual(1);
    // A pinned tab beside the shown one: the strip holds the shown tab alone, shortened to fit, which hides nothing.
    await squeezed.evaluate((b) => {
      const other = b.querySelector<HTMLElement>('[role="tab"]:not([aria-selected="true"])')!;
      (
        window as unknown as { __jali: { actions: { setPinned(id: string, on: boolean): void } } }
      ).__jali.actions.setPinned(other.dataset.tab!, true);
    });
    await expect(squeezed.locator(".jali-tabs-pinned")).toBeAttached();
    expect(await squeeze("")).toBeLessThanOrEqual(1);
    expect(loops).toEqual([]);
  });

  test("a strip you scroll stays where you put it: its own overflow count does not scroll it back", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Ten panes", size: { width: 1280, height: 900 } });
    // Two tabs in a bar too narrow for both, sized by the bar (not the strip), so the overflow button's coming and
    // going, or its count's width, changes the strip's width: that resize used to scroll back to the shown tab.
    await page.evaluate(() => {
      const shown = [...document.querySelectorAll<HTMLElement>("section[data-pane]")].filter(
        (e) => e.style.display !== "none",
      );
      (
        window as unknown as { __jali: { actions: { tuck(id: string): void } } }
      ).__jali.actions.tuck(shown.at(-1)!.dataset.pane!);
    });
    // Tabs that keep their width, as they do at their least.
    await page.addStyleTag({
      content: ".jali-tabbar { max-width: 12rem; } .jali-tabs > .jali-tab-item { flex: none; }",
    });
    const bar = strip(page);
    const tabs = bar.locator(".jali-tabs");
    await expect(bar.locator(".jali-tab-more")).toBeVisible();
    await app.stable();
    const box = (await tabs.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const max = await tabs.evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(max).toBeGreaterThan(8);
    // Scroll to the far end and back, a notch at a time, as a trackpad does; the strip goes where it is sent.
    for (const dir of [1, -1]) {
      for (let i = 0; i < 40; i++) await page.mouse.wheel(dir * 20, 0);
      const want = dir > 0 ? max : 0;
      // Firefox's fractional scrollLeft can settle 1 px shy of scrollWidth - clientWidth.
      await expect
        .poll(() => tabs.evaluate((e, w) => Math.abs(Math.round(e.scrollLeft) - w), want))
        .toBeLessThanOrEqual(1);
      await page.waitForTimeout(300);
      expect(
        await tabs.evaluate((e, w) => Math.abs(Math.round(e.scrollLeft) - w), want),
      ).toBeLessThanOrEqual(1);
      await expect(bar.locator(".jali-tab-more")).toBeVisible();
    }
  });
});
