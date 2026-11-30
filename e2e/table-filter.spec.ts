import { test, expect } from "./fixtures/app";

test.describe("A table's filter", () => {
  test("keeps the text field and its focus while a new filter loads", async ({ app }) => {
    await app.open();
    const filter = app.pane("launches").getByRole("textbox", { name: "Filter mission" });
    await filter.click();
    // Past the field's 250ms wait, so the first part runs as a filter of its own before the rest is typed.
    await filter.pressSequentially("Ap");
    await app.page.waitForTimeout(600);
    await filter.pressSequentially("ol");
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue("Apol");
  });
});

test.describe("A table's cursor", () => {
  test("End goes to the last row, past the rows loaded so far, and selects it", async ({ app }) => {
    await app.open();
    const grid = app.grid("launches").first();
    const total = Number(await grid.getAttribute("aria-rowcount")) - 1;
    expect(total).toBeGreaterThan(200);
    await grid.getByRole("row").nth(1).click();
    await app.page.keyboard.press("End");
    await expect(grid.locator(`[role="row"][aria-rowindex="${total + 1}"]`)).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
