import { expect, test } from "@playwright/test";
import { addActivity, goToTab, gotoApp, activityCard, openActivity } from "./helpers";

/**
 * M8 mobile viewport smoke (Pixel 7 project in playwright.config.ts):
 * navigation, adding an activity, and every tab render without
 * horizontal overflow.
 */

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
}

test("mobile smoke: navigate all tabs and add an activity without overflow", async ({ page }) => {
  await gotoApp(page);
  await expectNoHorizontalOverflow(page);

  await addActivity(page, "Operations", "Mobile activity");
  await expectNoHorizontalOverflow(page);

  for (const tab of ["Roles", "Reports", "5S Management", "Setup", "Planner"] as const) {
    await goToTab(page, tab);
    await expectNoHorizontalOverflow(page);
  }
  await expect(activityCard(page, "Mobile activity")).toBeVisible();

  // M13: editor fixed bottom bar reachable on mobile, no overflow.
  await openActivity(page, "Mobile activity");
  await expect(page.getByRole("button", { name: "Save Changes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
