import { expect, test } from "@playwright/test";
import {
  STORAGE_KEYS,
  addActivity,
  envelope,
  goToTab,
  gotoApp,
  seedStorage,
  activityCard,
} from "./helpers";

/**
 * M8 E2E scenario 10 + corrupted-storage recovery UI (plan Phase 8):
 * export a full-workspace backup, wipe the workspace, restore it from
 * the file; and the recovery panel when stored data is corrupt while
 * a good backup exists (B-20 regression: the backup must stay
 * restorable).
 */

test("10. exports a workspace backup and restores it after a reset", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Fulfil order");
  await goToTab(page, "5S Management");
  await page.getByLabel("Add task to Sort", { exact: true }).first().fill("Clear the bench");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Clear the bench")).toBeVisible();

  await goToTab(page, "Setup");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    /^startup-operations-backup-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const backupPath = await download.path();
  expect(backupPath).toBeTruthy();

  // Wipe everything through the real Reset flow.
  await goToTab(page, "Planner");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page.getByRole("button", { name: "Reset everything" }).click();
  await expect(activityCard(page, "Fulfil order")).toBeHidden();

  // Restore from the downloaded file: summary first, then confirm.
  await goToTab(page, "Setup");
  await page
    .locator('input[type="file"][aria-label="Restore from backup"]')
    .setInputFiles(backupPath as string);
  await expect(page.getByRole("heading", { name: "Restore this backup?" })).toBeVisible();
  await expect(page.getByText(/1 activities/)).toBeVisible();
  await page.getByRole("button", { name: "Restore backup", exact: true }).click();

  await expect(activityCard(page, "Fulfil order")).toBeVisible();
  await goToTab(page, "5S Management");
  await expect(page.getByText("Clear the bench")).toBeVisible();
});

test("corrupted storage shows the recovery panel and restores the good backup", async ({
  page,
}) => {
  const goodPlanner = {
    types: [{ id: "t1", name: "Operations", color: "#10b981" }],
    roles: [{ id: "r1", name: "Founder", summary: "" }],
    pillars: [],
    activities: [
      {
        id: "a1",
        name: "Kept activity",
        typeId: "t1",
        description: "",
        trigger: "",
        inputs: "",
        outputs: "",
        expectedOutcome: "",
        executionSteps: "",
        warning: "green",
        wastes: [],
        metrics: {
          time: 1,
          expectedTime: null,
          cost: 0,
          efficiency: 80,
          frequency: null,
          measurementPeriod: "per-run",
        },
        flow: [],
        roles: [{ roleId: "r1", responsibility: "accountable" }],
        subtasks: [],
      },
    ],
    settings: {
      currency: "EGP",
      bottleneck: { lowEfficiencyPercent: 50, highTimeFactor: 1.5, absoluteTimeHours: null },
    },
  };
  await seedStorage(page, {
    [STORAGE_KEYS.planner]: "{corrupt!!",
    [STORAGE_KEYS.plannerBackup]: envelope(goodPlanner),
  });
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Your planner data could not be loaded" }),
  ).toBeVisible();
  await expect(page.getByText(/has NOT been overwritten/)).toBeVisible();
  const restore = page.getByRole("button", { name: "Restore backup" });
  await expect(restore).toBeEnabled();
  await restore.click();

  await goToTab(page, "Planner"); // M20: Dashboard is the landing tab
  await expect(activityCard(page, "Kept activity")).toBeVisible();
  // The damaged payload was not silently replaced before the choice,
  // and the restored workspace now persists across reload.
  await page.reload();
  await goToTab(page, "Planner");
  await expect(activityCard(page, "Kept activity")).toBeVisible();
});
