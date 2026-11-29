import { test, expect } from "./fixtures/app";

test.describe("Move: drag by the grip", () => {
  test("edge zone places beside", async ({ app }) => {
    await app.open();
    await app.drag("rocket", "launches", "left");
    await expect.poll(async () => (await app.visibleIds())[0]).toBe("rocket");
    expect(await app.visibleIds()).toHaveLength(3);
    await app.shot("03-drop-edge");
  });

  test("centre drop swaps (swap mode) and the drag chip says so", async ({ app, page }) => {
    await app.open();
    await app.setting(/Swap the two panes/);
    await app.drag("rocket", "launches", "centre", { release: false });
    await expect(page.getByText("Swap with launches")).toBeVisible();
    await app.shot("04-drop-centre-swap");
    await page.mouse.up();
    await expect.poll(() => app.visibleIds()).toEqual(["rocket", "launch", "launches"]);
  });

  test("a drag the browser cancels drops nothing, even on the next release", async ({
    app,
    page,
  }) => {
    // Architecture review 22 Nov 2026: a cancelled pointer (a touch that became a scroll, the system taking the
    // gesture) left the drag live, and the next release dropped the pane where the pointer last was.
    await app.open();
    const before = await app.visibleIds();
    // The cancel is for the pointer that started the drag: a drag ignores every other pointer (#18).
    await page.evaluate(() =>
      window.addEventListener(
        "pointerdown",
        (e) => ((window as unknown as { pid: number }).pid = e.pointerId),
        true,
      ),
    );
    await app.drag("rocket", "launches", "left", { release: false });
    await expect(app.dragChip()).toBeVisible();
    await page.evaluate(() =>
      window.dispatchEvent(
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId: (window as unknown as { pid: number }).pid,
        }),
      ),
    );
    await expect(app.dragChip()).toHaveCount(0);
    await page.mouse.up();
    expect(await app.visibleIds()).toEqual(before);
  });

  test("a drag selects no text in the panes it crosses", async ({ app, page }) => {
    await app.open();
    await app.drag("rocket", "launches", "centre", { release: false });
    await expect(app.dragChip()).toBeVisible();
    expect(await page.evaluate(() => window.getSelection()?.toString() ?? "")).toBe("");
    await page.mouse.up();
    expect(await page.evaluate(() => window.getSelection()?.toString() ?? "")).toBe("");
  });

  test("the drag chip never covers the drop label, and only the drop is ringed", async ({
    app,
    page,
  }) => {
    await app.open();
    await app.drag("rocket", "launches", "centre", { release: false });
    // The label is drawn once the pointer reaches the drop, and its zone may be redrawn a frame later (a new node in
    // the same tick): measure both in one read, retried until the label is there, so a read never falls between.
    await expect(app.dragChip()).toBeVisible();
    let overlaps: boolean | undefined;
    await expect
      .poll(
        async () =>
          (overlaps = await page.evaluate(() => {
            const l = document.querySelector(".jali-drop-label")?.getBoundingClientRect();
            const c = document.querySelector(".jali-drag-chip")?.getBoundingClientRect();
            if (!l || !c || !l.width) return undefined;
            return c.x < l.right && c.right > l.x && c.y < l.bottom && c.bottom > l.y;
          })),
      )
      .not.toBeUndefined();
    expect(overlaps).toBe(false);
    const dragged = app.pane("rocket");
    expect(await dragged.evaluate((e) => getComputedStyle(e).boxShadow)).toBe("none");
    await page.mouse.up();
  });

  test("centre drop adds a tab (tab mode)", async ({ app, page }) => {
    await app.open();
    await app.setting(/Add as a tab/);
    await app.drag("rocket", "launches", "centre", { release: false });
    await expect(page.getByText("Add as tab to launches")).toBeVisible();
    await page.mouse.up();
    await expect(page.getByRole("tablist")).toBeVisible();
    await expect(app.tabs()).toHaveCount(2);
    expect(await app.visibleIds()).toHaveLength(2);
    await app.shot("05-drop-centre-tab");
  });

  test("Esc cancels a drag; a drag under 4px does nothing", async ({ app, page }) => {
    await app.open();
    const before = await app.visibleIds();
    await app.drag("rocket", "launches", "left", { release: false });
    await expect(app.dragChip()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(app.dragChip()).toBeHidden();
    await page.mouse.up();
    expect(await app.visibleIds()).toEqual(before);

    const h = (await app.header("rocket").boundingBox())!;
    await page.mouse.move(h.x + 200, h.y + 20);
    await page.mouse.down();
    await page.mouse.move(h.x + 202, h.y + 21);
    await expect(app.dragChip()).toBeHidden();
    await page.mouse.up();
  });

  test("keyboard move: ⌘K ⇧⌘Arrow", async ({ app, page }) => {
    await app.open();
    await app.pane("rocket").click({ position: { x: 100, y: 200 } });
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.press("ControlOrMeta+Shift+ArrowLeft");
    await expect.poll(() => app.visibleIds()).toEqual(["launches", "rocket", "launch"]);
  });
});
