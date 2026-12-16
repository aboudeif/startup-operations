import { expect, test } from "@playwright/test";
import { addActivity, goToTab, gotoApp, openActivity, saveActivity } from "./helpers";

/**
 * M11 E2E: startup profile, industry template application, and the
 * Product & Value Model chain with activity linking.
 */

test("profile saves and shows the startup name in the header", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Startup");
  await page.getByLabel("Startup name").fill("Acme Robotics");
  await page.getByLabel("Industry", { exact: true }).selectOption("manufacturing");
  await page.getByLabel("Business model", { exact: true }).fill("Product sales");
  await page.getByRole("button", { name: "Add objective" }).click();
  await page.getByPlaceholder("e.g. Reach 1,000 paying customers").fill("Ship v2 hardware");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Startup profile saved")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Acme Robotics" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Acme Robotics" })).toBeVisible();
  await goToTab(page, "Startup");
  await expect(page.getByLabel("Startup name")).toHaveValue("Acme Robotics");
});

test("industry template adds only the selected suggestions", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Startup");
  await page.getByLabel("Template").selectOption("saas");
  await page.getByRole("button", { name: "Select none" }).click();
  await page.getByLabel("Onboard new customer").check();
  await page.getByLabel("Monthly recurring revenue").check();
  await page.getByRole("button", { name: "Add selected suggestions" }).click();
  await expect(page.getByText(/Template applied:/)).toBeVisible();

  await goToTab(page, "Planner");
  await expect(page.getByRole("heading", { name: "Onboarding & Success" })).toBeVisible();
  await expect(page.getByText("Onboard new customer")).toBeVisible();
  // Unselected template lanes were not forced in.
  await expect(page.getByRole("heading", { name: "Product Development" })).toBeHidden();

  await goToTab(page, "Products");
  await expect(page.getByText("Monthly recurring revenue")).toBeVisible();
});

test("value model chain links an activity to a customer outcome", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Products");
  await page.getByLabel("Segment name").fill("Solo founders");
  await page.getByRole("button", { name: "Add segment" }).click();
  await expect(page.getByText("Solo founders").first()).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill("Planner Pro");
  await page
    .getByPlaceholder("Why this product wins for its customers")
    .fill("Operations clarity without a COO");
  await page.getByRole("button", { name: "Add product / service" }).click();
  await expect(page.getByRole("heading", { name: /Planner Pro/ })).toBeVisible();

  await page
    .getByPlaceholder("e.g. Payroll done in 10 minutes, not a day")
    .fill("Handoff-ready operations");
  await page.getByRole("button", { name: "Add outcome" }).click();
  await expect(page.getByText(/Customer outcome: Handoff-ready operations/)).toBeVisible();

  await page.getByPlaceholder("e.g. Automation, Trust, Speed").fill("Documentation");
  await page.getByRole("button", { name: "Add pillar" }).click();
  await expect(page.getByText(/Product pillar: Documentation/)).toBeVisible();

  await goToTab(page, "Planner");
  await addActivity(page, "Operations", "Document the process");
  await openActivity(page, "Document the process");
  await page.getByLabel("Handoff-ready operations (Planner Pro)").check();
  await page.getByLabel("Documentation (Handoff-ready operations)").check();
  await saveActivity(page);

  await goToTab(page, "Products");
  await expect(page.getByText("Document the process").first()).toBeVisible();
  await expect(
    page.getByText(/1 of 1 activities linked to a customer outcome or product pillar/),
  ).toBeVisible();
});
