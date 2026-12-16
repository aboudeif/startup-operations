import { expect, test } from "@playwright/test";
import { goToTab, gotoApp } from "./helpers";

/** M18 E2E: Live Roadmap initiatives/milestones persist across reload. */

test("creates an initiative and milestone on the roadmap", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Roadmap");
  await expect(page.getByRole("heading", { name: "Live Roadmap", level: 2 })).toBeVisible();

  await page.getByRole("button", { name: "Add initiative" }).first().click();
  await page.locator("main input").first().fill("Grow activation");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Grow activation").first()).toBeVisible();

  await page.getByRole("button", { name: "Add milestone" }).first().click();
  await page.locator("main input").first().fill("Public launch");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Public launch").first()).toBeVisible();
  await expect(page.getByText("Timeline", { exact: true })).toBeVisible();

  await page.reload();
  await goToTab(page, "Roadmap");
  await expect(page.getByText("Grow activation").first()).toBeVisible();
  await expect(page.getByText("Public launch").first()).toBeVisible();
});
