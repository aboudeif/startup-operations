import { expect, test } from "@playwright/test";
import { addActivity, goToTab, gotoApp, openActivity, saveActivity } from "./helpers";

/**
 * M13 E2E: organized activity documentation (sections, objective,
 * SOP link, activity flow map, fixed save bar), central role
 * documentation with generated description + sources, manual edit
 * preserved, and bidirectional activity <-> role navigation that
 * keeps the unsaved editor draft.
 */

test("activity editor sections, SOP, flow step, and fixed save bar", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Pack orders");
  await openActivity(page, "Pack orders");

  // Save/Cancel are reachable without scrolling (fixed bottom bar).
  await expect(page.getByRole("button", { name: "Save Changes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();

  await page.getByLabel("Objective").fill("Dispatch every order the same day");

  // Section navigation jumps to the SOPs section.
  await page.getByRole("button", { name: "SOPs", exact: true }).click();
  await page.getByLabel("New SOP title").fill("Packing SOP");
  await page.getByRole("button", { name: "Create & link SOP" }).click();
  await expect(page.getByLabel("Link SOP Packing SOP to this activity")).toBeChecked();

  await page.getByRole("button", { name: "Flow map", exact: true }).click();
  await page.getByRole("button", { name: "Add flow step" }).click();
  await page.getByLabel("Step title").fill("Orders ready");
  await expect(page.getByLabel("Step kind")).toHaveValue("start");

  await saveActivity(page);
  await openActivity(page, "Pack orders");
  await expect(page.getByLabel("Objective")).toHaveValue("Dispatch every order the same day");
  await page.getByRole("button", { name: "SOPs", exact: true }).click();
  await expect(page.getByLabel("Link SOP Packing SOP to this activity")).toBeChecked();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("role documentation: generated with sources, manual preserved, bidirectional nav", async ({
  page,
}) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Pack orders");
  await openActivity(page, "Pack orders");
  await page.getByLabel("Objective").fill("Unsaved objective draft");

  // Activity -> role (Founder is auto-assigned Accountable).
  await page.getByRole("button", { name: "Roles", exact: true }).click();
  await page.getByRole("button", { name: "Open Founder role documentation" }).click();
  await expect(page.getByRole("heading", { name: "Role Documentation" })).toBeVisible();
  await expect(page.getByText(/Accountable for Pack orders/)).toBeVisible();
  await expect(page.getByText(/Source: RACI assignment on Pack orders/)).toBeVisible();

  // Manual description is preserved while generation updates.
  await page.getByLabel("Manual role description").fill("My own wording.");
  await page.getByLabel("Responsibilities (one per line)").fill("Approve pricing");
  await expect(
    page.getByRole("region", { name: "Generated role description" }).getByText("Approve pricing"),
  ).toBeVisible();
  await expect(page.getByLabel("Manual role description")).toHaveValue("My own wording.");

  // Role -> activity returns to the same unsaved draft.
  await page.getByRole("button", { name: "Open activity Pack orders" }).click();
  await expect(page.getByRole("heading", { name: "Edit Activity" })).toBeVisible();
  await expect(page.getByLabel("Objective")).toHaveValue("Unsaved objective draft");
  await saveActivity(page);

  await goToTab(page, "Roles");
  await expect(page.getByLabel("Manual role description")).toHaveValue("My own wording.");
});
