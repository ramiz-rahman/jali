/** The table's grid as a person filters it: a filter that matches nothing says so under the header it was typed in. */
import { expect, test } from "../../shared/e2e/quality";
import { openPreset } from "./open";

test("a filter that matches nothing says so, and Clear brings the rows back", async ({ page }) => {
  await openPreset(page, "One table");
  const launches = page.getByRole("region", { name: "launches" });
  const filter = launches.getByRole("textbox", { name: "Filter mission" });
  await filter.fill("no such mission");
  await expect(launches.getByText("No rows match")).toBeVisible();
  await expect(launches.getByText("0 rows (filtered)")).toBeVisible();
  // The header stays, so the filter can be changed where it was typed.
  await expect(filter).toBeVisible();

  await launches.getByRole("button", { name: "Clear" }).click();
  await expect(launches.getByText("No rows match")).toBeHidden();
  await expect(launches.getByRole("row", { name: /1957 ALP/ })).toBeVisible();
});
