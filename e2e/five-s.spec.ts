import { expect, test } from "@playwright/test";
import { addActivity, goToTab, gotoApp } from "./helpers";

/**
 * M8 E2E scenarios 8-9 (plan Phase 8): creating 5S tasks (free-text
 * and from a planner activity) and moving them between sections with
 * the Move-to menu (the touch/keyboard path, not drag & drop).
 */

test("8. creates 5S tasks: free-text and from a planner activity", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Fulfil order");
  await goToTab(page, "5S Management");

  await expect(page.getByRole("heading", { name: "Sort", exact: true })).toBeVisible();

  // Free-text task in Sort.
  await page.getByLabel("Add task to Sort", { exact: true }).first().fill("Clear the bench");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Clear the bench")).toBeVisible();

  // Task copied from a planner activity in Shine.
  await page.getByRole("combobox").filter({ hasText: "Choose a planner activity" }).nth(2).click();
  await page.getByRole("option", { name: "Fulfil order" }).click();
  await page.getByRole("button", { name: "Add planner activity as a task in Shine" }).click();
  await expect(page.getByText("Fulfil order").first()).toBeVisible();
  await expect(page.getByText(/From activity: Fulfil order/)).toBeVisible();

  await page.reload();
  await goToTab(page, "5S Management");
  await expect(page.getByText("Clear the bench")).toBeVisible();
});

test("9. moves a 5S task between sections with Move to", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "5S Management");

  await page.getByLabel("Add task to Sort", { exact: true }).first().fill("Label the shelves");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Label the shelves")).toBeVisible();

  const moveSelect = page.getByLabel('Move "Label the shelves" to another 5S section');
  await expect(moveSelect).toHaveValue("sort");
  await moveSelect.selectOption("sustain");
  await expect(page.getByLabel('Move "Label the shelves" to another 5S section')).toHaveValue(
    "sustain",
  );
  // Exactly one copy exists after the move (duplicate-proof, M5).
  await expect(page.getByText("Label the shelves")).toHaveCount(1);

  await page.reload();
  await goToTab(page, "5S Management");
  await expect(page.getByLabel('Move "Label the shelves" to another 5S section')).toHaveValue(
    "sustain",
  );
});
