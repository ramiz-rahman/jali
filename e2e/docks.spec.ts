/**
 * Docks (#100): edge docking, APG splitter resize (pointer + keyboard), shared-edge tabs, moving to bottom/float
 * with header dragging, maximise/restore, phone sheet, layout preset independence, and accessibility.
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect, review } from "./fixtures/app";
import { installScriptHeader, measureAfterSettle } from "./fixtures/js-header";

test("opens a dock from the toolbar, resizes by splitter, switches shared-edge tabs, moves to float, and stays open across presets", async ({
  app,
  page,
}) => {
  await app.open();

  // Open the Scratchpad dock from the topbar button.
  const toggle = page.getByRole("button", { name: "Toggle Scratchpad dock" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");

  const scratchpad = page.locator('.jali-dock[data-pane="scratchpad"]');
  await expect(scratchpad).toBeVisible();
  await expect(scratchpad).toHaveAttribute("data-dock", "right");

  // Resize via keyboard on the APG separator.
  const beforeBox = (await scratchpad.boundingBox())!;
  const sep = page.locator('.jali-dock-divider[data-dock-divider="right"]');
  await sep.focus();
  await page.keyboard.press("Shift+ArrowLeft");
  await expect
    .poll(async () => Math.round((await scratchpad.boundingBox())!.width))
    .toBeGreaterThan(Math.round(beforeBox.width) + 40);

  // Double-click resets back to default width.
  await sep.dblclick();
  await expect
    .poll(async () => Math.round((await scratchpad.boundingBox())!.width))
    .toBeCloseTo(Math.round(beforeBox.width), -1);

  // Open the second right dock ("Diagram") via ⌘K -> shared-edge tabs appear!
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Commands" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox").fill("Toggle Diagram");
  await page.keyboard.press("Enter");

  const diagram = page.locator('.jali-dock[data-pane="diagram"]');
  await expect(diagram).toBeVisible();
  const tabs = diagram.getByRole("tab");
  await expect(tabs).toHaveCount(2);
  await tabs.first().click();
  await expect(scratchpad).toBeVisible();

  // Close Diagram, then float Scratchpad from its position menu and drag its header.
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("dialog", { name: "Commands" }).getByRole("combobox").fill("Toggle Diagram");
  await page.keyboard.press("Enter");
  await expect(diagram).toHaveCount(0);

  await scratchpad.getByRole("button", { name: /Dock position/ }).click();
  await page.getByRole("menuitemradio", { name: "Float" }).click();
  await expect(scratchpad).toHaveAttribute("data-dock", "float");

  const floatBefore = (await scratchpad.boundingBox())!;
  const header = scratchpad.locator(".jali-dock-header");
  const hBox = (await header.boundingBox())!;
  await page.mouse.move(hBox.x + 60, hBox.y + hBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(hBox.x - 40, hBox.y + hBox.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.round((await scratchpad.boundingBox())!.x))
    .toBeLessThan(Math.round(floatBefore.x) - 30);

  // Switching layout presets leaves the open dock untouched.
  await page.getByRole("button", { name: "One table" }).click();
  await expect(scratchpad).toBeVisible();
  await expect(scratchpad).toHaveAttribute("data-dock", "float");

  // Maximise dock, then Escape restores it.
  await scratchpad.getByRole("button", { name: /Maximise/ }).click();
  await expect(scratchpad).toHaveAttribute("data-zoomed", "true");
  await page.keyboard.press("Escape");
  await expect(scratchpad).not.toHaveAttribute("data-zoomed", "true");

  // Clean axe pass with an open dock.
  const axe = await new AxeBuilder({ page }).include("[data-jali]").analyze();
  expect(axe.violations).toEqual([]);
});

test("shows an open dock as a phone sheet below phone width and returns it to its edge when widened", async ({
  app,
  page,
}) => {
  await app.open();
  await page.getByRole("button", { name: "Toggle Scratchpad dock" }).click();
  const scratchpad = page.locator('.jali-dock[data-pane="scratchpad"]');
  await expect(scratchpad).toHaveAttribute("data-dock", "right");

  await page.setViewportSize({ width: 420, height: 760 });
  await expect(scratchpad).toHaveAttribute("data-dock", "sheet");
  // The sheet has slid in: axe measures colours, and a moving sheet is see-through.
  await scratchpad.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const axe = await new AxeBuilder({ page }).include("[data-jali]").analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120))}`)).toEqual(
    [],
  );
  await expect(page.locator(".jali-dock-scrim")).toBeVisible();

  // Mid width (1280px) fits the 3 layout panes unfolded, so Rule 6 floats the dock instead of folding the work.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(scratchpad).toHaveAttribute("data-dock", "float");

  // Full desktop width (1600px) returns the dock to its chosen right edge.
  await page.setViewportSize({ width: 1600, height: 800 });
  await expect(scratchpad).toHaveAttribute("data-dock", "right");
});

test.describe("curated page with docks (loan-review)", () => {
  const openOverview = async (
    page: Page,
    query: string,
    size: { width: number; height: number },
  ) => {
    await page.setViewportSize(size);
    await page.goto(review(query));
    await expect(page.locator('section[data-pane="overview"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1 })).not.toBeEmpty();
  };

  for (const variant of [
    { name: "without declared chrome", query: "?page=loan-review&item=1&tab=overview" },
    {
      name: "with declared chrome floor",
      query: "?page=loan-review&item=1&tab=overview&chrome=272,300",
    },
  ]) {
    test(`keeps visible layout >= minimum, 6px dock gap, and no onePane across desktop widths (${variant.name})`, async ({
      app,
      page,
    }) => {
      await openOverview(page, variant.query, { width: 1440, height: 760 });
      await app.stable();
      await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
      const notes = page.locator('.jali-dock[data-pane="notes"]');
      const layout = page.locator(".jali-layout");
      await expect(notes).toBeVisible();
      await expect(notes).toHaveAttribute("data-dock", "right");

      // Check the part of the pane actually visible inside `.jali-layout` whatever the dock's place.
      const checkVisible = async (label: string, expectedEdge: "right" | "bottom") => {
        await expect(layout, `no onePane at ${label}`).not.toHaveClass(/is-one-pane/);
        // Dock placement can change in the resize observer. Read it and all three boxes
        // in one frame, or a right edge can be compared to a later floating window.
        const { place, oBox, lBox, nBox } = await notes.evaluate((dock) => ({
          place: dock.getAttribute("data-dock"),
          oBox: document
            .querySelector('section[data-pane="overview"]')!
            .getBoundingClientRect()
            .toJSON() as DOMRect,
          lBox: document.querySelector(".jali-layout")!.getBoundingClientRect().toJSON() as DOMRect,
          nBox: dock.getBoundingClientRect().toJSON() as DOMRect,
        }));
        expect(place).toBeTruthy();
        const visibleW =
          Math.min(oBox.x + oBox.width, lBox.x + lBox.width) - Math.max(oBox.x, lBox.x);
        const visibleH =
          Math.min(oBox.y + oBox.height, lBox.y + lBox.height) - Math.max(oBox.y, lBox.y);
        expect(visibleW, `visible overview width >= 360 at ${label}`).toBeGreaterThanOrEqual(359);
        expect(visibleH, `visible overview height >= 240 at ${label}`).toBeGreaterThanOrEqual(239);
        expect(oBox.y + oBox.height, `no bottom clipping at ${label}`).toBeLessThanOrEqual(
          lBox.y + lBox.height + 1,
        );
        if (place === expectedEdge) {
          const gap =
            expectedEdge === "right"
              ? Math.round(nBox.x - (oBox.x + oBox.width))
              : Math.round(nBox.y - (oBox.y + oBox.height));
          expect(gap, `pane-to-dock gap at ${label}`).toBeGreaterThanOrEqual(5);
          expect(gap, `pane-to-dock gap at ${label}`).toBeLessThanOrEqual(7);
        }
        return place;
      };

      // Sweep desktop widths at 760px and 700px tall (including item 1 at 1100×700, 1024×760, 1024×700 where a
      // wrapped header pushes panes off the bottom unless side-dock candidates are judged by probed header height).
      for (const [width, height] of [
        [1440, 760],
        [1200, 760],
        [1100, 700],
        [1024, 760],
        [1024, 700],
        [992, 760],
        [912, 760],
        [908, 760],
        [768, 760],
      ] as const) {
        await page.setViewportSize({ width, height });
        await app.stable();
        await checkVisible(`${width}x${height}`, "right");
      }

      // At 1024×760 on item 1, notes stays docked right and shrinks below default (near 260–310) rather than clipping.
      await page.setViewportSize({ width: 1024, height: 760 });
      await app.stable();
      expect(await checkVisible("1024x760 shrunk", "right")).toBe("right");
      const shrunkW = Math.round((await notes.boundingBox())!.width);
      expect(shrunkW, "notes shrinks from 340 at 1024x760").toBeLessThan(340);
      expect(shrunkW, "notes stays >= 260 min at 1024x760").toBeGreaterThanOrEqual(259);

      // At 1024×700 on item 1, notes floats so overview is never cut off, and stays stable (no oscillation).
      await page.setViewportSize({ width: 1024, height: 700 });
      await app.stable();
      const settledPlace = await checkVisible("1024x700 settled", "right");
      expect(settledPlace).toBe("float");
      await page.waitForTimeout(150);
      expect(await notes.getAttribute("data-dock")).toBe(settledPlace);

      // At 912×760, dock maximise still works (not refused as onePane).
      await page.setViewportSize({ width: 912, height: 760 });
      await app.stable();
      await expect(layout).not.toHaveClass(/is-one-pane/);
      await notes.getByRole("button", { name: /Maximise/ }).click();
      await expect(notes).toHaveAttribute("data-zoomed", "true");
      await page.keyboard.press("Escape");
      await expect(notes).not.toHaveAttribute("data-zoomed", "true");

      // Move notes to bottom: verify visible height >= 240 and 6px gap across heights, floating when short.
      await page.setViewportSize({ width: 1024, height: 980 });
      await app.stable();
      await notes.getByRole("button", { name: /Dock position/ }).click();
      await page.getByRole("menuitemradio", { name: "Dock bottom" }).click();
      await expect(notes).toHaveAttribute("data-dock", "bottom");

      for (const height of [980, 920, 860, 760, 680]) {
        await page.setViewportSize({ width: 1024, height });
        await app.stable();
        await checkVisible(`1024x${height}`, "bottom");
      }
      await expect(notes).toHaveAttribute("data-dock", "float");
    });
  }

  test("moving a dock to the opposite edge updates pane margins immediately without a resize, in LTR and RTL", async ({
    app,
    page,
  }) => {
    const margins = async () => {
      const o = (await page.locator('section[data-pane="overview"]').boundingBox())!;
      const l = (await page.locator(".jali-layout").boundingBox())!;
      return {
        left: Math.round(o.x - l.x),
        right: Math.round(l.x + l.width - (o.x + o.width)),
        top: Math.round(o.y - l.y),
        bottom: Math.round(l.y + l.height - (o.y + o.height)),
      };
    };
    const moveTo = async (label: string) => {
      const notes = page.locator('.jali-dock[data-pane="notes"]');
      await notes.getByRole("button", { name: /Dock position/ }).click();
      await page.getByRole("menuitemradio", { name: label }).click();
      await app.stable();
    };

    // LTR: rail on left.
    await openOverview(page, "?page=loan-review&item=4&tab=overview", { width: 1440, height: 900 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    await app.stable();
    // Right dock: pane sits flush to layout right edge (0px -> 6px gap to dock), 6px from rail on left.
    expect(await margins()).toEqual({ left: 6, right: 0, top: 6, bottom: 6 });

    // Move right -> left without resizing: pane immediately restores 6px right margin inside `.jali-layout`!
    await moveTo("Dock left");
    expect(await margins()).toEqual({ left: 6, right: 6, top: 6, bottom: 6 });

    // Move left -> right without resizing: pane immediately drops right margin back to 0 (6px gap to right dock)!
    await moveTo("Dock right");
    expect(await margins()).toEqual({ left: 6, right: 0, top: 6, bottom: 6 });

    // Move right -> bottom -> top without resizing: bottom margin updates immediately (0 -> 6)!
    await moveTo("Dock bottom");
    expect(await margins()).toEqual({ left: 6, right: 6, top: 6, bottom: 0 });
    await moveTo("Dock top");
    expect(await margins()).toEqual({ left: 6, right: 6, top: 6, bottom: 6 });

    // RTL: rail sits on the right.
    await openOverview(page, "?page=loan-review&item=4&tab=overview&dir=rtl", {
      width: 1440,
      height: 900,
    });
    await app.stable();
    // Dock starts open on top from personal storage; move to right (beside RTL rail) then left (direct dock edge).
    await moveTo("Dock right");
    expect(await margins()).toEqual({ left: 6, right: 6, top: 6, bottom: 6 });
    await moveTo("Dock left");
    expect(await margins()).toEqual({ left: 0, right: 6, top: 6, bottom: 6 });
  });

  test("directional focus (⌘K ⌘arrows) moves accurately between curated page panes and docks", async ({
    app,
    page,
  }) => {
    await openOverview(page, "?page=loan-review&item=4&tab=overview", { width: 1440, height: 900 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    const overview = page.locator('section[data-pane="overview"]');
    await expect(notes).toHaveAttribute("data-dock", "right");

    const chord = async (arrow: "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown") => {
      await page.keyboard.press("ControlOrMeta+k");
      await page.keyboard.press(`ControlOrMeta+${arrow}`);
    };

    // Right dock beside overview: ⌘K ⌘→ goes to notes, ⌘K ⌘← returns to overview.
    await overview.click({ position: { x: 40, y: 40 } });
    await expect(overview).toHaveAttribute("data-focused", "true");
    await chord("ArrowRight");
    await expect(notes).toHaveAttribute("data-focused", "true");
    await chord("ArrowLeft");
    await expect(overview).toHaveAttribute("data-focused", "true");

    // Move notes to bottom: ⌘K ⌘↓ goes to notes, ⌘K ⌘↑ returns to overview.
    await notes.getByRole("button", { name: /Dock position/ }).click();
    await page.getByRole("menuitemradio", { name: "Dock bottom" }).click();
    await expect(notes).toHaveAttribute("data-dock", "bottom");
    await overview.click({ position: { x: 40, y: 40 } });
    await expect(overview).toHaveAttribute("data-focused", "true");
    await chord("ArrowDown");
    await expect(notes).toHaveAttribute("data-focused", "true");
    await chord("ArrowUp");
    await expect(overview).toHaveAttribute("data-focused", "true");

    // Clean axe pass on loan-review with Reviewer notes dock open.
    const axe = await new AxeBuilder({ page }).include("[data-jali]").analyze();
    expect(axe.violations).toEqual([]);
  });

  test("near the height limit, dragging the splitter wider clamps smoothly without snapping to min, and no pane is cut off", async ({
    app,
    page,
  }) => {
    await openOverview(page, "?page=loan-review&item=1&tab=overview", { width: 1120, height: 740 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    const overview = page.locator('section[data-pane="overview"]');
    const layout = page.locator(".jali-layout");
    await expect(notes).toHaveAttribute("data-dock", "right");

    const sep = page.locator('.jali-dock-divider[data-dock-divider="right"]');
    const sBox = (await sep.boundingBox())!;
    let prevW = Math.round((await notes.boundingBox())!.width);
    expect(prevW).toBeCloseTo(340, -1);

    await page.mouse.move(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
    await page.mouse.down();
    for (let dx = 10; dx <= 160; dx += 10) {
      await page.mouse.move(sBox.x + sBox.width / 2 - dx, sBox.y + sBox.height / 2);
      const curW = Math.round((await notes.boundingBox())!.width);
      // Width must grow smoothly and clamp at the height threshold — never snap down to 260!
      expect(curW, `dock width never snaps down at -${dx}px`).toBeGreaterThanOrEqual(prevW - 1);
      prevW = Math.max(prevW, curW);
      const oBox = (await overview.boundingBox())!;
      const lBox = (await layout.boundingBox())!;
      const visibleH =
        Math.min(oBox.y + oBox.height, lBox.y + lBox.height) - Math.max(oBox.y, lBox.y);
      expect(visibleH, `overview visible height >= 240 at -${dx}px`).toBeGreaterThanOrEqual(239);
      expect(oBox.y + oBox.height, `no bottom clipping at -${dx}px`).toBeLessThanOrEqual(
        lBox.y + lBox.height + 1,
      );
    }
    await page.mouse.up();
    await app.stable();
    // After release, shown width stays clamped near the largest fitting size (well above 260 min).
    expect(Math.round((await notes.boundingBox())!.width)).toBeGreaterThan(360);
  });

  test("position menu marks both side edges as Floats and move announces floating when height prevents docking", async ({
    app,
    page,
  }) => {
    await openOverview(page, "?page=loan-review&item=1&tab=overview", { width: 1024, height: 700 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    await expect(notes).toHaveAttribute("data-dock", "float");

    // Open position menu: BOTH "Dock left" and "Dock right" must be marked "Floats".
    await notes.getByRole("button", { name: /Dock position/ }).click();
    await expect(page.getByRole("menuitemradio", { name: /Dock right/ })).toContainText("Floats");
    await expect(page.getByRole("menuitemradio", { name: /Dock left/ })).toContainText("Floats");

    // Choosing "Dock left" keeps it floating and announces "set to left, floating until there is room".
    await page.getByRole("menuitemradio", { name: /Dock left/ }).click();
    await expect(notes).toHaveAttribute("data-dock", "float");
    await expect(page.locator('[role="status"]').first()).toContainText(
      /set to left, floating until there is room/i,
    );

    // Floating by choice also probes min width and marks both side edges as "Floats".
    await notes.getByRole("button", { name: /Dock position/ }).click();
    await page.getByRole("menuitemradio", { name: "Float", exact: true }).click();
    await notes.getByRole("button", { name: /Dock position/ }).click();
    await expect(page.getByRole("menuitemradio", { name: /Dock right/ })).toContainText("Floats");
    await expect(page.getByRole("menuitemradio", { name: /Dock left/ })).toContainText("Floats");
  });

  test("a Header that changes height in a ResizeObserver settles cleanly with no pane cut off and warns once", async ({
    app,
    page,
  }) => {
    const warnings: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "warning" && m.text().startsWith("Jali J107:")) warnings.push(m.text());
    });

    await openOverview(page, "?page=loan-review&item=1&tab=overview", { width: 1440, height: 760 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    const overview = page.locator('section[data-pane="overview"]');
    const layout = page.locator(".jali-layout");
    await expect(notes).toHaveAttribute("data-dock", "right");

    await installScriptHeader(page, 700, 60);

    for (const width of [1300, 1200, 1104]) {
      await page.setViewportSize({ width, height: 760 });
      const stats = await measureAfterSettle(page, 10, 60);
      expect(stats.storeUpdates, `0 store updates over 60 frames at ${width}x760`).toBe(0);
      expect(stats.headerChanges, `0 header changes over 60 frames at ${width}x760`).toBe(0);
      expect(stats.roLoopErrors, `0 ResizeObserver loop errors at ${width}x760`).toBe(0);

      const oBox = (await overview.boundingBox())!;
      const lBox = (await layout.boundingBox())!;
      const visibleH =
        Math.min(oBox.y + oBox.height, lBox.y + lBox.height) - Math.max(oBox.y, lBox.y);
      expect(visibleH, `overview visible height >= 240 at ${width}x760`).toBeGreaterThanOrEqual(
        239,
      );
      expect(oBox.y + oBox.height, `no bottom clipping at ${width}x760`).toBeLessThanOrEqual(
        lBox.y + lBox.height + 1,
      );

      if (width === 1300) {
        await expect(notes).toHaveAttribute("data-dock", "right");
        const nW = Math.round((await notes.boundingBox())!.width);
        expect(nW).toBeGreaterThanOrEqual(260);
        expect(nW).toBeLessThan(340);
      } else {
        await expect(notes).toHaveAttribute("data-dock", "float");
      }
    }

    // In development, J107 warned exactly once naming Header.
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/Header/i);

    // Widening back resets the settle guard and restores the 340px right dock.
    await page.setViewportSize({ width: 1440, height: 760 });
    await app.stable();
    await expect(notes).toHaveAttribute("data-dock", "right");
    expect(Math.round((await notes.boundingBox())!.width)).toBeCloseTo(340, -1);
  });

  const notCutOff = async (page: Page, label: string) => {
    const oBox = (await page.locator('section[data-pane="overview"]').boundingBox())!;
    const lBox = (await page.locator(".jali-layout").boundingBox())!;
    expect(oBox.y + oBox.height, `overview not cut off ${label}`).toBeLessThanOrEqual(
      lBox.y + lBox.height + 1,
    );
  };
  const dockWidth = async (page: Page) =>
    Math.round((await page.locator('.jali-dock[data-pane="notes"]').boundingBox())!.width);
  const growHeader = (page: Page, px: number, transition = "") =>
    page.evaluate(
      ({ px, transition }) => {
        let el = document.getElementById("test-header-growth");
        if (!el) {
          el = document.createElement("div");
          el.id = "test-header-growth";
          el.style.cssText = `height:0px;flex:none;overflow:hidden;${transition}`;
          document.querySelector(".item-head")!.append(el);
          el.getBoundingClientRect();
        }
        el.style.height = `${px}px`;
      },
      { px, transition },
    );

  test("collapsing and expanding the Header re-fits the dock every time; content arriving after that floats it rather than cut the overview off", async ({
    app,
    page,
  }) => {
    const warnings: string[] = [];
    page.on("console", (m) => {
      if (m.text().includes("J107")) warnings.push(m.text());
    });
    await openOverview(page, "?page=loan-review&item=1&tab=overview", { width: 1024, height: 760 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    await expect(notes).toHaveAttribute("data-dock", "right");
    // At 1024 the wrapped Header leaves the panes their minimum only with the dock narrower than its 340 default.
    const docked = await dockWidth(page);
    expect(docked).toBeLessThan(340);

    const toggle = page.getByRole("button", { name: /(Collapse|Expand) the header/ });
    for (let round = 1; round <= 3; round++) {
      await toggle.click();
      await expect.poll(() => dockWidth(page), { message: `collapsed, round ${round}` }).toBe(340);
      await notCutOff(page, `collapsed, round ${round}`);
      await toggle.click();
      await expect
        .poll(() => dockWidth(page), { message: `expanded, round ${round}` })
        .toBe(docked);
      await notCutOff(page, `expanded, round ${round}`);
    }

    // 60 px of content arrives in the Header: the dock floats rather than leave the overview cut off.
    await growHeader(page, 60);
    await expect(notes).toHaveAttribute("data-dock", "float");
    await notCutOff(page, "after the Header grew");

    // A first visit to another application, whose Header settles after it renders, is the page's own change too.
    await page
      .getByRole("listbox", { name: "Loan applications" })
      .getByRole("option")
      .nth(1)
      .click();
    await app.stable();
    await notCutOff(page, "on application 2");
    expect(warnings, "J107 is for a Header sized in script, not a CSS one").toEqual([]);
  });

  test("a Header whose height animates re-fits the dock as it goes, and ends where a still Header would", async ({
    app,
    page,
  }) => {
    await openOverview(page, "?page=loan-review&item=1&tab=overview", { width: 1024, height: 760 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    await expect(notes).toHaveAttribute("data-dock", "right");
    const docked = await dockWidth(page);

    await growHeader(page, 0, "transition:height 300ms linear");
    await growHeader(page, 220);
    await expect(notes).toHaveAttribute("data-dock", "float");
    await growHeader(page, 0);
    await expect(notes).toHaveAttribute("data-dock", "right");
    await expect.poll(() => dockWidth(page)).toBeGreaterThanOrEqual(docked - 1);
    await notCutOff(page, "after the animation");
  });

  test("a dock Jali floats for lack of room sits over the panes, clear of the Header and its tabs", async ({
    app,
    page,
  }) => {
    await openOverview(page, "?page=loan-review&item=1&tab=overview", { width: 1024, height: 700 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    await expect(notes).toHaveAttribute("data-dock", "float");
    const nBox = (await notes.boundingBox())!;
    const lBox = (await page.locator(".jali-layout").boundingBox())!;
    expect(nBox.y, "the float starts below the tabs").toBeGreaterThanOrEqual(lBox.y);
    expect(nBox.y + nBox.height).toBeLessThanOrEqual(lBox.y + lBox.height + 1);

    // The Header's own controls stay in reach: collapsing it makes room, and the dock docks.
    await page.getByRole("button", { name: "Collapse the header" }).click();
    await expect(notes).toHaveAttribute("data-dock", "right");
    await notCutOff(page, "collapsed at 1024x700");
  });

  test("a Header that follows its width in a slow, debounced script settles too, and J107 names it", async ({
    app,
    page,
  }) => {
    const warnings: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "warning" && m.text().startsWith("Jali J107:")) warnings.push(m.text());
    });
    await openOverview(page, "?page=loan-review&item=1&tab=overview", { width: 1440, height: 760 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    await expect(notes).toHaveAttribute("data-dock", "right");

    await installScriptHeader(page, 700, 60, 150);
    await page.setViewportSize({ width: 1200, height: 760 });
    // Three echoes of the script, 150 ms each way, then it holds: give it well over that before counting.
    const stats = await measureAfterSettle(page, 180, 60);
    expect(stats.storeUpdates, "0 store updates over 60 frames once settled").toBe(0);
    expect(stats.headerChanges, "0 header changes over 60 frames once settled").toBe(0);
    await notCutOff(page, "at 1200x760");
    expect(warnings).toHaveLength(1);
  });

  test("a dock keeps a width for the sides and a height for the top and bottom, across moves and a reload", async ({
    app,
    page,
  }) => {
    await openOverview(page, "?page=loan-review&item=4&tab=overview", {
      width: 1440,
      height: 1100,
    });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    const divider = page.locator(".jali-dock-divider");
    const moveTo = async (label: string) => {
      await notes.getByRole("button", { name: /Dock position/ }).click();
      await page.getByRole("menuitemradio", { name: label }).click();
      await app.stable();
    };
    await expect(notes).toHaveAttribute("data-dock", "right");
    await expect(divider).toHaveAttribute("aria-valuenow", "340");

    // Shift+arrow toward the panes grows a dock 64 px.
    await divider.focus();
    await page.keyboard.press("Shift+ArrowLeft");
    await expect(divider).toHaveAttribute("aria-valuenow", "404");

    // At the bottom it has its own height, Loan review's 300, not the 404 it was given as a width.
    await moveTo("Dock bottom");
    await expect(notes).toHaveAttribute("data-dock", "bottom");
    await expect(divider).toHaveAttribute("aria-valuenow", "300");
    await divider.focus();
    await page.keyboard.press("Shift+ArrowUp");
    await expect(divider).toHaveAttribute("aria-valuenow", "364");

    // Back at the right it is 404 wide again, and a reload keeps both.
    await moveTo("Dock right");
    await expect(divider).toHaveAttribute("aria-valuenow", "404");
    await page.reload();
    await expect(notes).toHaveAttribute("data-dock", "right");
    await expect(divider).toHaveAttribute("aria-valuenow", "404");
    await moveTo("Dock bottom");
    await expect(divider).toHaveAttribute("aria-valuenow", "364");
    await notCutOff(page, "the notes at the bottom, 364 px high");
  });

  test("declared chrome floor taller than real header does not make menu and solver disagree", async ({
    app,
    page,
  }) => {
    await openOverview(page, "?page=loan-review&item=1&tab=overview&chrome=272,400", {
      width: 1440,
      height: 700,
    });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Reviewer notes dock" }).click();
    const notes = page.locator('.jali-dock[data-pane="notes"]');
    await expect(notes).toHaveAttribute("data-dock", "right");

    await notes.getByRole("button", { name: /Dock position/ }).click();
    await expect(page.getByRole("menuitemradio", { name: /Dock left/ })).not.toContainText(
      "Floats",
    );
    await page.getByRole("menuitemradio", { name: /Dock left/ }).click();
    await expect(notes).toHaveAttribute("data-dock", "left");
    await expect(page.locator('[role="status"]').first()).toContainText(/moved to left/i);
  });
});

test("the dock keeps focus after modified Enter in its position menu", async ({ app, page }) => {
  await app.open();
  await page.getByRole("button", { name: "Toggle Scratchpad dock" }).click();
  const dock = page.locator('.jali-dock[data-pane="scratchpad"]');
  await dock.getByRole("button", { name: /Dock position/ }).click();
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator('.jali-dock[data-pane="scratchpad"]:focus-within')).toBeVisible();
});
test("a palette opened over the layout returns to the new phone sheet", async ({ app, page }) => {
  await app.open();
  await page.getByRole("button", { name: "Toggle Scratchpad dock" }).click();
  await page.locator("section.jali-pane:visible").first().focus();
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Commands" });
  await expect(palette).toBeVisible();
  await page.setViewportSize({ width: 390, height: 720 });
  const sheet = page.locator('.jali-dock[data-dock="sheet"]');
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await expect(page.locator('.jali-dock[data-dock="sheet"]:focus-within')).toBeVisible();
});
test("F6 in either direction enters the only pane from the document body", async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await app.open();
  const pane = page.locator("section.jali-pane:visible");
  await expect(pane).toHaveCount(1);
  for (const key of ["F6", "Shift+F6"]) {
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.keyboard.press(key);
    await expect(page.locator("section.jali-pane:focus-within")).toBeVisible();
  }
});

test("revealing a tucked pane restores a maximised dock without transferring its zoom", async ({
  app,
  page,
}) => {
  const warnings: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("J009")) warnings.push(m.text());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await app.open({ preset: "Query + chart + inspector" });
  await app.tuck("query").click();
  const query = app.chipMains().first();
  await expect(query).toContainText("Query");
  await page.keyboard.press("ControlOrMeta+k");
  await page
    .getByRole("dialog", { name: "Commands" })
    .getByRole("combobox")
    .fill("Toggle Scratchpad");
  await page.keyboard.press("Enter");
  const dock = page.locator('.jali-dock[data-pane="scratchpad"]');
  await dock.getByRole("button", { name: /Maximise/ }).click();
  await expect(dock).toHaveAttribute("data-zoomed", "true");
  await query.click();
  await expect(dock).not.toHaveAttribute("data-zoomed", "true");
  await expect(dock).toBeVisible();
  await expect(app.pane("query")).toBeVisible();
  await expect(app.pane("inspector")).toBeVisible();
  await expect(app.isZoomed("query")).toHaveCount(0);
  await expect(page.locator('section[data-pane="query"]:focus-within')).toBeVisible();
  expect(warnings).toEqual([]);
});
