/** A link to an application the database doesn't have (a stale link): the header and Overview say so, and stop loading. */
import { expect, test } from "@playwright/test";

test("the header and Overview say an application that isn't in the database no longer exists", async ({
  page,
}) => {
  await page.goto("/?page=loan-review&item=9999&tab=overview");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Application 9999 no longer exists",
  );
  const overview = page.locator("section[data-pane]:visible").first();
  await expect(overview.getByText("Application 9999 no longer exists")).toBeVisible();
  await expect(page.locator('[role="status"][aria-label="Loading"]')).toHaveCount(0);
});
