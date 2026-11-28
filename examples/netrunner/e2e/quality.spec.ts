/** The standard's checks on every layout, in both themes: axe and the width sweep; the console guard runs in each. */
import type { Page } from "@playwright/test";
import { qualitySuite } from "../../shared/e2e/quality";
import { openLayout } from "./open";

const LAYOUTS = ["Course", "Packet lab", "Connection", "Home network"];

/**
 * A course step with the lab on one of its tabs: states the layouts' opening screens don't reach, where the lab steps
 * back what isn't the point (the layers above the one a step is about, the bytes outside its field). Stepping back
 * must still leave every word readable, so axe checks them too.
 */
const courseStep = (lesson: RegExp, step: number, tab: RegExp) => async (page: Page) => {
  await openLayout(page, "Course");
  await page.getByRole("option", { name: lesson }).click();
  await page.getByRole("button", { name: new RegExp(`^Step ${step}:`) }).click();
  await page.getByRole("tab", { name: tab }).click();
};

qualitySuite({
  // createNetrunnerJali's storage, still under the app's first name.
  storage: "handshake",
  layouts: [
    ...LAYOUTS.map((name) => ({ name, open: (page: Page) => openLayout(page, name) })),
    { name: "Course, a TCP step's layers", open: courseStep(/^TCP: handshake/, 2, /^Layers/) },
    { name: "Course, a TCP step's bytes", open: courseStep(/^TCP: handshake/, 2, /^Bytes/) },
  ],
  axeKnown: [
    {
      rule: "label-content-name-mismatch",
      target: '.pk-dx [role="treeitem"][aria-expanded="true"]',
      reason:
        "an open branch of the dissection (the SDK's tree): the ARIA tree pattern puts a branch's children inside " +
        "its treeitem, and axe counts their text as the branch's label. Recorded in FINDINGS.md (Packets).",
    },
  ],
});
