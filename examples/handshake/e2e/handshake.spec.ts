/**
 * What the layouts are for: a lesson step moves the tools beside it, the packet list moves its details, and the
 * scans and live panes show what they say. Imported from the shared quality module, so the console guard runs.
 */
import { expect, test } from "../../shared/e2e/quality";
import { openLayout } from "./open";

/** A pane by its title, as Jali's header shows it ("Packet 4 · …"), or as its tab does when it shares a place. */
const paneTitled = (page: import("@playwright/test").Page, title: RegExp) =>
  page.locator(".jali-pane-title h2, [role=tab]", { hasText: title });

test("the course: stepping a lesson moves the packet, bytes and ladder beside it", async ({
  page,
}) => {
  await openLayout(page, "Course");
  const packetTitle = page.locator(".jali-pane-title h2", { hasText: /^Packet \d+ ·/ });
  await expect(packetTitle).toHaveCount(1);
  const first = await packetTitle.textContent();
  // Step on until the lesson shows another packet; every following tool moves with it.
  const next = page.getByRole("button", { name: /^Next$/ }).last();
  for (let i = 0; i < 6 && (await packetTitle.textContent()) === first; i++) await next.click();
  await expect(packetTitle).not.toHaveText(first ?? "");
  const n = (await packetTitle.textContent())?.match(/^Packet (\d+)/)?.[1];
  await expect(paneTitled(page, new RegExp(`^Bytes · #${n}$`)).first()).toBeAttached();
});

test("the packet lab: J in the list moves the dissection, the bytes and the layers", async ({
  page,
}) => {
  await openLayout(page, "Packet lab");
  const list = page.getByRole("listbox").first();
  await list.focus();
  await page.keyboard.press("j");
  await expect(page.locator(".jali-pane-title h2", { hasText: /^Packet 2 ·/ })).toHaveCount(1);
  await expect(paneTitled(page, /^Bytes · #2$/).first()).toBeAttached();
  await expect(paneTitled(page, /^Layers · #2$/).first()).toBeAttached();
});

test("the packet lab: picking an arrow in the ladder moves the list, and everything following it", async ({
  page,
}) => {
  await openLayout(page, "Packet lab");
  const ladder = page.getByRole("listbox", { name: /^Sequence diagram of / });
  await ladder.getByRole("option").nth(2).click();
  const list = page.getByRole("listbox", { name: /^Packets in / });
  const chosen = await list
    .getByRole("option", { selected: true })
    .locator(".pk-c-no")
    .textContent();
  expect(chosen).not.toBe("1");
  await expect(paneTitled(page, new RegExp(`^Bytes · #${chosen}$`)).first()).toBeAttached();
});

test("home network: picking a scan in Scans selects it, ready to open in its pane", async ({
  page,
}) => {
  await openLayout(page, "Home network");
  await page
    .getByRole("listbox", { name: "Scans" })
    .getByRole("option", { name: /^Path to / })
    .click();
  await expect(page.getByRole("button", { name: "Open in Path" })).toBeVisible();
});

test("home network: the sample scans load, marked made up", async ({ page }) => {
  await openLayout(page, "Home network");
  await expect(
    page.locator(".scan-head-title", { hasText: /^Wi-Fi · \d+ networks$/ }),
  ).toBeVisible();
  await expect(page.getByText(/SAMPLE · MADE UP/i).first()).toBeVisible();
  // Devices shares Wi-Fi's place, as its tab.
  await page.getByRole("tab", { name: /^Devices/ }).click();
  await expect(
    page.locator(".scan-head-title", { hasText: /^Devices · \d+ entries$/ }),
  ).toBeVisible();
});

test("the course: a word in a lesson opens the glossary over the lab, and the layout stays as it was", async ({
  page,
}) => {
  await openLayout(page, "Course");
  const panes = page.locator(".jali-layout .jali-pane:visible");
  const before = await panes.count();
  await page
    .locator(".lesson-page")
    .getByRole("button", { name: /^OSI model/ })
    .click();
  const peek = page.locator(".jali-peek");
  // The sheet's own title and the entry's both name the term.
  await expect(peek.getByRole("heading", { name: "OSI model", exact: true }).first()).toBeVisible();
  await expect(panes).toHaveCount(before);
  // A related term moves the sheet; the sheet has no pane to show it in.
  await peek
    .locator(".glossary-related")
    .getByRole("button", { name: /^TCP\/IP model$/i })
    .click();
  await expect(
    peek.getByRole("heading", { name: "TCP/IP model", exact: true }).first(),
  ).toBeVisible();
});

test("connection: the trace is read on open, and nothing heavier runs until asked", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (r) => {
    if (/__down|__up|dns-query|resolve\?/.test(r.url())) asked.push(r.url());
  });
  await openLayout(page, "Connection");
  await expect(page.getByText("X25519MLKEM768").first()).toBeVisible();
  expect(asked).toEqual([]);
});

test("the course: ← and → in a code block that scrolls sideways scroll it, and the step stays", async ({
  page,
}) => {
  await openLayout(page, "Course");
  const count = page.locator(".lesson-count");
  const next = page.getByRole("button", { name: /^Next$/ }).last();
  // Step 6 works out the MSS in a code block; a narrow block scrolls sideways, as on a phone.
  for (let i = 0; i < 5; i++) await next.click();
  await expect(count).toHaveText("Step 06 of 08");
  await page.addStyleTag({ content: ".lesson-page pre { max-width: 8rem; }" });
  const code = page.locator(".lesson-page pre").first();
  await code.focus();
  await page.keyboard.press("ArrowRight");
  await expect(count).toHaveText("Step 06 of 08");
  // Off the block, the arrows are the lesson's again.
  await page.locator(".lesson-page h3").click();
  await page.keyboard.press("ArrowRight");
  await expect(count).toHaveText("Step 07 of 08");
});

test("the packet lab: a filter that matches nothing says so, and one button brings the list back", async ({
  page,
}) => {
  await openLayout(page, "Packet lab");
  await page.getByRole("textbox", { name: /Display filter/ }).fill("quic");
  await expect(page.getByText("No packet matches the filter")).toBeVisible();
  // No list while there is nothing in it: the note and its button stand on their own.
  await expect(page.getByRole("listbox", { name: /^Packets in / })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear the filter" }).click();
  const list = page.getByRole("listbox", { name: /^Packets in / });
  await expect(list).toBeFocused();
  await expect(list.getByRole("option")).not.toHaveCount(0);
});

test("⌘K: the effects level and the interface sounds", async ({ page }) => {
  await openLayout(page, "Course");
  const skin = page.locator('[data-skin="cyber"]').first();
  await page.getByRole("button", { name: /^Commands/ }).click();
  await page.keyboard.type("Effects: off");
  await page.keyboard.press("Enter");
  await expect(skin).toHaveAttribute("data-fx", "off");
  await page.getByRole("button", { name: /^Commands/ }).click();
  await page.keyboard.type("Turn interface sounds on");
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("cyberspec:sound"))).toBe("on");
});

test("the course: a step about another tool shows it in the packet's place, and a packet step puts the packet back", async ({
  page,
}) => {
  await openLayout(page, "Course");
  const shownPanes = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll(".jali-pane")].filter((e) => e.getBoundingClientRect().width)
          .length,
    );
  const place = page.locator('section[data-pane="packet"] .jali-pane-title h2');
  const lab = page.locator(".lesson-lab");
  const before = await shownPanes();
  await page.getByRole("option", { name: /^Wi-Fi: channels/ }).click();
  await lab.getByRole("button", { name: "Show in the lab" }).click();
  // Wi-Fi takes the packet's place: no fourth column, and the lesson says the lab shows its step.
  await expect(place).toHaveText(/^Wi-Fi/);
  await expect(lab).toHaveAttribute("data-on", "");
  expect(await shownPanes()).toBe(before);
  // Back on a step about a packet, the lab offers the packet, and it comes back to its place.
  await page.getByRole("option", { name: /^Encapsulation/ }).click();
  await lab.getByRole("button", { name: "Show in the lab" }).click();
  await expect(place).toHaveText(/^Packet \d+ ·/);
  await expect(lab).toHaveAttribute("data-on", "");
  expect(await shownPanes()).toBe(before);
});
