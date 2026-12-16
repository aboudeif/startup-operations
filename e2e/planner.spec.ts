import { expect, test } from "@playwright/test";
import { addActivity, goToTab, gotoApp, openActivity, saveActivity, activityCard } from "./helpers";

/**
 * M8 E2E scenarios 1-7 (plan Phase 8): workspace creation, lanes,
 * activities, RACI assignment, subtasks, linking, and reports —
 * driven through the real UI against the desktop SPA bundle.
 */

test("1. creates a workspace with default lanes and roles, persisted on reload", async ({
  page,
}) => {
  await gotoApp(page);
  for (const lane of [
    "Inbound Logistics",
    "Operations",
    "Outbound Logistics",
    "Marketing & Sales",
    "Service",
  ]) {
    await expect(page.getByRole("heading", { name: lane })).toBeVisible();
  }
  await expect(page.getByText(/Saved on this device/)).toBeVisible();

  await goToTab(page, "Setup");
  await expect(page.getByRole("button", { name: "Remove role Founder" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove role Operations Lead" })).toBeVisible();

  await page.reload();
  await goToTab(page, "Planner"); // M20: reload lands on Dashboard
  await expect(page.getByRole("heading", { name: "Your Startup Operating System" })).toBeVisible();
});

test("2. adds a lane and a role in Setup and sees them in the Planner", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Setup");

  await page.getByLabel("Lane name").fill("Quality");
  await page.getByRole("button", { name: "Add lane" }).click();
  await expect(page.getByRole("button", { name: "Remove lane Quality" })).toBeVisible();

  await page.getByLabel("Role name").fill("Quality Lead");
  await page.getByLabel("Role summary").fill("Owns inspection and release quality.");
  await page.getByRole("button", { name: "Add role" }).click();
  await expect(page.getByRole("button", { name: "Remove role Quality Lead" })).toBeVisible();

  await goToTab(page, "Planner");
  await expect(page.getByRole("heading", { name: "Quality" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add activity to Quality" })).toBeVisible();

  await page.reload();
  await goToTab(page, "Planner"); // M20: reload lands on Dashboard
  await expect(page.getByRole("heading", { name: "Quality" })).toBeVisible();
});

test("3. adds activities to lanes", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Inbound Logistics", "Receive order");
  await addActivity(page, "Operations", "Fulfil order");
  await expect(page.getByText("Owner: Founder").first()).toBeVisible();

  await page.reload();
  await goToTab(page, "Planner"); // M20: reload lands on Dashboard
  await expect(activityCard(page, "Receive order")).toBeVisible();
  await expect(activityCard(page, "Fulfil order")).toBeVisible();
});

test("4. assigns RACI roles in the activity editor", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Fulfil order");
  await openActivity(page, "Fulfil order");

  // Founder is auto-assigned Accountable; the editor warns that nobody
  // is Responsible yet.
  await expect(page.getByText(/No Responsible role/)).toBeVisible();
  await page.getByLabel("Assign Operations Lead to this activity").check();
  // New assignments default to Responsible, clearing the warning.
  await expect(page.getByText(/No Responsible role/)).toBeHidden();
  await saveActivity(page);

  await openActivity(page, "Fulfil order");
  await expect(page.getByLabel("Assign Founder to this activity")).toBeChecked();
  await expect(page.getByLabel("Assign Operations Lead to this activity")).toBeChecked();
  await page.getByRole("button", { name: "Cancel" }).click();
});

test("5. adds subtasks and shows completion on the card", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Fulfil order");
  await openActivity(page, "Fulfil order");

  await page.getByRole("button", { name: "Add subtask" }).click();
  await page.getByPlaceholder("e.g. Review weekly cash position").fill("Pack the box");
  await page.getByRole("button", { name: "Add subtask" }).click();
  await page.getByPlaceholder("e.g. Review weekly cash position").nth(1).fill("Print label");
  // Mark the first subtask done.
  await page.getByRole("button", { name: "Done", exact: true }).first().click();
  await expect(page.getByText("1 of 2 subtasks done (50%)")).toBeVisible();
  await saveActivity(page);

  await expect(page.getByText(/1 of 2 subtasks done \(50%\)/)).toBeVisible();
  await page.reload();
  await goToTab(page, "Planner"); // M20: reload lands on Dashboard
  await expect(page.getByText(/1 of 2 subtasks done \(50%\)/)).toBeVisible();
});

test("6. links activities (Connects To) and shows the flow map in Reports", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Inbound Logistics", "Receive order");
  await addActivity(page, "Operations", "Fulfil order");

  await openActivity(page, "Receive order");
  const link = page.getByRole("button", { name: "Connects to Fulfil order (Operations)" });
  await link.click();
  await expect(link).toHaveAttribute("aria-pressed", "true");
  await saveActivity(page);

  // The link survives a reload and reopening the editor.
  await page.reload();
  await goToTab(page, "Planner"); // M20: reload lands on Dashboard
  await openActivity(page, "Receive order");
  await expect(
    page.getByRole("button", { name: "Connects to Fulfil order (Operations)" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Cancel" }).click();

  // The Flow Map lives on the Reports page (its original page), not
  // on the Planner board.
  await expect(page.getByRole("heading", { name: "Flow Map" })).toBeHidden();
  await goToTab(page, "Reports");
  await expect(page.getByRole("heading", { name: "Flow Map" })).toBeVisible();
  const map = page.getByRole("region", { name: "Flow Map" });
  await expect(map.getByRole("button", { name: /^Receive order/ })).toBeVisible();
  await expect(map.getByRole("button", { name: /^Fulfil order/ })).toBeVisible();
});

test("7. reports show detected bottlenecks and handoff readiness", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Slow manual check");
  await openActivity(page, "Slow manual check");
  await page.getByLabel("Efficiency %").fill("20");
  await saveActivity(page);

  await goToTab(page, "Reports");
  await expect(page.getByRole("heading", { name: "Detected bottlenecks" })).toBeVisible();
  await expect(page.getByText(/Efficiency 20% is below the 50% threshold/)).toBeVisible();
  await expect(page.getByText("Efficiency: 20%")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Handoff readiness" })).toBeVisible();
  await expect(page.getByText(/Average readiness:/)).toBeVisible();
});
