import { expect, test } from "@playwright/test";
import { goToTab, gotoApp } from "./helpers";

/** M19 E2E: Unified Calendar event/task creation and views persist. */

test("creates an event and a task from the calendar", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Calendar");
  await expect(page.getByRole("heading", { name: /Unified Calendar/ })).toBeVisible();

  await page.getByRole("button", { name: "Add event" }).click();
  await page.locator("main input").first().fill("Investor meeting");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Investor meeting").first()).toBeVisible();

  await page.getByRole("button", { name: "Agenda", exact: true }).click();
  await expect(page.getByText("Investor meeting").first()).toBeVisible();

  await page.getByRole("button", { name: "Add task" }).click();
  await page.locator("main input").first().fill("Prepare pitch deck");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Prepare pitch deck").first()).toBeVisible();

  await page.reload();
  await goToTab(page, "Calendar");
  await page.getByRole("button", { name: "Agenda", exact: true }).click();
  await expect(page.getByText("Investor meeting").first()).toBeVisible();
  await expect(page.getByText("Prepare pitch deck").first()).toBeVisible();

  // The task created from the calendar is a real Tasks record.
  await goToTab(page, "Tasks");
  await expect(page.getByText("Prepare pitch deck", { exact: true })).toBeVisible();
});
