import { expect, test } from "@playwright/test";
import { goToTab, gotoApp } from "./helpers";

/**
 * M14 E2E: general operational tasks (independent of 5S) with views,
 * recurrence, execution recording, and routines.
 */

test("creates a task, sees it across views, completes it", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Tasks");
  await expect(page.getByRole("heading", { name: "Operational Tasks & Execution" })).toBeVisible();

  await page.getByRole("button", { name: "Add task" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Send March invoices");
  await page.getByLabel("Priority").selectOption("high");
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByText("Send March invoices", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Board" }).click();
  await expect(page.getByText("Send March invoices", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Calendar" }).click();
  await expect(page.getByText("Tasks without a date")).toBeVisible();
  await page.getByRole("button", { name: "List" }).click();

  await page.getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByLabel('Move "Send March invoices" to status')).toHaveValue("done");

  await page.reload();
  await goToTab(page, "Tasks");
  await expect(page.getByText("Send March invoices", { exact: true })).toBeVisible();
});

test("records an execution and a routine", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Tasks");

  await page.getByRole("button", { name: "Record execution" }).click();
  await page.getByLabel("Executing person").fill("Abdullah");
  await page.getByLabel(/Actual duration/).fill("90");
  await page.getByRole("button", { name: "Save execution" }).click();
  await expect(page.getByText("90 min actual")).toBeVisible();

  await page.getByRole("button", { name: "Add routine" }).click();
  await page.getByLabel("Routine title").fill("Morning operations check");
  await page.getByRole("button", { name: "Save routine" }).click();
  await expect(page.getByText("Morning operations check", { exact: true })).toBeVisible();
  await expect(page.getByText("Due today", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mark done today" }).click();
  await expect(page.getByRole("button", { name: "Mark done today" })).toBeDisabled();
});
