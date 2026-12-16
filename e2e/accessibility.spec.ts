import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addActivity, goToTab, gotoApp, openActivity } from "./helpers";

/**
 * M8 accessibility checks (plan Phase 8): axe-core scan of every tab
 * and the activity editor. The gate is zero critical/serious
 * violations (WCAG 2.0/2.1 A+AA tags); lesser findings are reported
 * in the test output for the record.
 */

async function expectNoSeriousViolations(page: Page, surface: string): Promise<void> {
  // Toasts fade in/out; axe would measure the translucent mid-fade
  // colours, not the settled ones a user reads. Wait them out.
  await page
    .waitForFunction(() => document.querySelectorAll("[data-sonner-toast]").length === 0, null, {
      timeout: 10_000,
    })
    .catch(() => undefined);
  // @axe-core/playwright bundles its own playwright-core types, which
  // are nominally incompatible with @playwright/test's Page; the
  // runtime API is identical.
  const results = await new AxeBuilder({ page: page as never })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const blocking = results.violations.filter(
    (violation) => violation.impact === "critical" || violation.impact === "serious",
  );
  const lesser = results.violations.filter(
    (violation) => violation.impact !== "critical" && violation.impact !== "serious",
  );
  if (lesser.length > 0) {
    console.log(
      `[a11y:${surface}] non-blocking findings: ${lesser
        .map(
          (violation) => `${violation.id} (${violation.impact}, ${violation.nodes.length} nodes)`,
        )
        .join(", ")}`,
    );
  }
  expect(
    blocking.map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.help} — ${violation.nodes
          .map((node) => node.target.join(" "))
          .join("; ")}`,
    ),
    `${surface} must have no critical/serious axe violations`,
  ).toEqual([]);
}

test("axe: dashboard, planner, reports, 5S, and setup tabs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await expectNoSeriousViolations(page, "dashboard-empty");
  await gotoApp(page);
  await addActivity(page, "Operations", "Fulfil order");
  await expectNoSeriousViolations(page, "planner");

  await goToTab(page, "Dashboard");
  await expect(page.getByText("Operational health score")).toBeVisible();
  await expectNoSeriousViolations(page, "dashboard");

  await goToTab(page, "Reports");
  await expect(page.getByRole("heading", { name: "Detected bottlenecks" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Operational intelligence" })).toBeVisible();
  await expectNoSeriousViolations(page, "reports");

  await goToTab(page, "5S Management");
  await expect(page.getByRole("heading", { name: "Sort", exact: true })).toBeVisible();
  await page.getByLabel("Add task to Sort", { exact: true }).first().fill("Clear the bench");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Clear the bench")).toBeVisible();
  await expectNoSeriousViolations(page, "5s");

  await goToTab(page, "Setup");
  await expect(page.getByRole("heading", { name: "Operating Lanes" })).toBeVisible();
  await expectNoSeriousViolations(page, "setup");
});

test("axe: activity editor dialog", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Fulfil order");
  await openActivity(page, "Fulfil order");
  await expectNoSeriousViolations(page, "activity-editor");
});
