import { expect, test } from "@playwright/test";
import { addActivity, goToTab, gotoApp } from "./helpers";

/**
 * M20: Dashboard landing + operational intelligence reports.
 * Real-data metrics with formulas; Flow Map stays on Reports.
 */

test("dashboard is the landing tab and fills from real records", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("tab", { name: "Dashboard" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(page.getByText("Start your operating system")).toBeVisible();

  await goToTab(page, "Planner");
  await addActivity(page, "Operations", "Fulfil order");

  await goToTab(page, "Dashboard");
  await expect(page.getByText("Operational health score")).toBeVisible();
  await expect(page.getByText(/Weighted mean of activity health/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Upcoming" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Overdue tasks" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Roadmap progress" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent history" })).toBeVisible();

  // Flow Map itself stays on Reports; dashboard only links to it.
  await page.getByRole("button", { name: "Open Flow Map (Reports)" }).click();
  await expect(page.getByRole("heading", { name: "Flow Map" })).toBeVisible();
});

test("reports show intelligence with formulas, periods, and root cause", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Fulfil order");
  await goToTab(page, "Reports");

  await expect(page.getByRole("heading", { name: "Operational intelligence" })).toBeVisible();
  await expect(page.getByText(/no AI and no invented indicators/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Startup overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Activity health" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Task report" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Execution, cost & handoff analytics" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Role workload" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Root-cause analysis" })).toBeVisible();
  await expect(page.getByText(/No root causes recorded yet/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historical comparison" })).toBeVisible();

  // Bounded period enables the historical comparison.
  await page.getByLabel("Report period").selectOption("30");
  await expect(page.getByText(/Period: .* to /)).toBeVisible();
  await expect(page.getByText(/Tasks completed: .* vs /)).toBeVisible();
});

test("realistic large workspace renders dashboard and reports", async ({ page }) => {
  const { envelope, seedStorage, STORAGE_KEYS } = await import("./helpers");
  const activities = Array.from({ length: 200 }, (_, index) => ({
    id: `a${index}`,
    name: `Activity ${index}`,
    typeId: "t2",
    description: "Purpose",
    executionSteps: "Steps",
    expectedOutcome: "Outcome",
    warning: index % 10 === 0 ? "yellow" : "green",
    wastes: index % 3 === 0 ? ["waiting"] : [],
    metrics: {
      time: 1 + (index % 5),
      expectedTime: 2,
      cost: 50 + index,
      efficiency: 40 + (index % 60),
      frequency: 2,
      measurementPeriod: "weekly",
    },
    flow: index + 1 < 200 ? [`a${index + 1}`] : [],
    roles: [
      { roleId: "r1", responsibility: "accountable" },
      { roleId: "r4", responsibility: "responsible" },
    ],
    subtasks: [
      {
        id: `s${index}`,
        title: "Step",
        ownerRoleId: "r4",
        status: index % 2 === 0 ? "done" : "active",
        expectedOutput: "Out",
        notes: "Note",
      },
    ],
  }));
  const tasks = Array.from({ length: 300 }, (_, index) => ({
    id: `t${index}`,
    title: `Task ${index}`,
    status: index % 3 === 0 ? "done" : "todo",
    priority: "medium",
    dueDate: "2026-12-20",
    completedAt: index % 3 === 0 ? "2026-12-10T10:00:00.000Z" : null,
    assignedRoleId: "r4",
    activityId: `a${index % 200}`,
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
  }));
  const executions = Array.from({ length: 300 }, (_, index) => ({
    id: `e${index}`,
    activityId: `a${index % 200}`,
    activityNameSnapshot: `Activity ${index % 200}`,
    startedAt: "2026-12-10T09:00:00.000Z",
    endedAt: "2026-12-10T10:00:00.000Z",
    executorRoleId: "r4",
    actualDurationMinutes: 60,
    actualCost: 75,
    outcome: index % 4 === 0 ? "failed" : "success",
    handoffs: [],
    createdAt: "2026-12-10T09:00:00.000Z",
  }));
  await seedStorage(page, {
    [STORAGE_KEYS.planner]: envelope({
      types: [{ id: "t2", name: "Operations", color: "#10b981" }],
      roles: [
        { id: "r1", name: "Founder", summary: "Owns it" },
        { id: "r4", name: "Operations Lead", summary: "Runs it" },
      ],
      pillars: [],
      activities,
      tasks,
      executions,
    }),
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(page.getByText("Operational health score")).toBeVisible();
  await goToTab(page, "Reports");
  await expect(page.getByRole("heading", { name: "Operational intelligence" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Activity health" })).toBeVisible();
});
