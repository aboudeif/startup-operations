import { describe, expect, it } from "vitest";
import { createEmptyFiveSState } from "./5sService";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";
import { createImprovement, updateImprovement } from "./improvements";
import {
  ALL_TIME,
  activityHealthReport,
  dashboardData,
  executionAnalytics,
  executionTrend,
  historicalComparison,
  improvementAnalytics,
  operationalHealthScore,
  periodEndingToday,
  previousPeriod,
  processEfficiency,
  roleWorkloadReport,
  rootCauseReport,
  taskAnalytics,
} from "./intelligence";
import { createInitiative } from "./roadmap";
import { createExecution, createTask } from "./tasks";
import type { AppState } from "./types";

/**
 * M20 operational intelligence: real-data metrics, null (never
 * invented) when source data is missing, published formulas,
 * historical periods, and root-cause grouping.
 */

const TODAY = "2026-12-16";
const NOW = "2026-12-16T09:00:00.000Z";

function baseState(patch: Partial<AppState> = {}): AppState {
  return { ...structuredClone(DEFAULT_STATE), ...patch };
}

const activity = (id: string, patch: Partial<ReturnType<typeof createActivity>> = {}) =>
  createActivity({
    id,
    name: id,
    typeId: "t2",
    description: "Purpose",
    executionSteps: "Steps",
    expectedOutcome: "Outcome",
    roles: [
      { roleId: "r1", responsibility: "accountable" },
      { roleId: "r4", responsibility: "responsible" },
    ],
    metrics: {
      time: 2,
      expectedTime: 2,
      cost: 100,
      efficiency: 80,
      frequency: 4,
      measurementPeriod: "weekly",
    },
    ...patch,
  });

function task(id: string, patch: Partial<ReturnType<typeof createTask>> = {}) {
  return {
    ...createTask(new Date("2026-12-01T09:00:00.000Z")),
    id,
    title: id,
    ...patch,
  };
}

describe("health score: no invented indicators", () => {
  it("is null with components null on an empty workspace", () => {
    const health = operationalHealthScore(baseState(), createEmptyFiveSState(), TODAY);
    expect(health.score).toBeNull();
    expect(health.components.every((component) => component.value === null)).toBe(true);
  });

  it("renormalizes over present components only", () => {
    // One healthy documented activity: activityHealth + handoff present.
    const state = baseState({ activities: [activity("a1")] });
    const health = operationalHealthScore(state, createEmptyFiveSState(), TODAY);
    const present = health.components.filter((component) => component.value !== null);
    expect(present.map((component) => component.key).sort()).toEqual([
      "activityHealth",
      "handoffReadiness",
    ]);
    const expected = Math.round(
      present.reduce((sum, c) => sum + (c.value as number) * c.weight, 0) /
        present.reduce((sum, c) => sum + c.weight, 0),
    );
    expect(health.score).toBe(expected);
  });

  it("activity health follows the published weights and renormalizes subtasks", () => {
    const withSubtasks = activity("a1", {
      warning: "yellow",
      subtasks: [
        {
          id: "s1",
          title: "Step",
          ownerRoleId: "r4",
          status: "done",
          expectedOutput: "Out",
          notes: "Note",
        },
        {
          id: "s2",
          title: "Step 2",
          ownerRoleId: "r4",
          status: "active",
          expectedOutput: "",
          notes: "",
        },
      ],
    });
    const [entry] = activityHealthReport(baseState({ activities: [withSubtasks] }));
    expect(entry.components.riskStatus).toBe(50);
    expect(entry.components.subtaskCompletion).toBe(50);
    const weights = { risk: 30, eff: 25, handoff: 25, sub: 20 };
    const expected = Math.round(
      (50 * weights.risk +
        entry.components.efficiency * weights.eff +
        entry.components.handoffReadiness * weights.handoff +
        50 * weights.sub) /
        100,
    );
    expect(entry.score).toBe(expected);

    const [noSubtasks] = activityHealthReport(baseState({ activities: [activity("a2")] }));
    expect(noSubtasks.components.subtaskCompletion).toBeNull();
  });
});

describe("task analytics", () => {
  it("computes completion, on-time, cycle time, overdue from records", () => {
    const state = baseState({
      tasks: [
        task("t1", {
          status: "done",
          dueDate: "2026-12-10",
          completedAt: "2026-12-09T10:00:00.000Z",
        }),
        task("t2", {
          status: "done",
          dueDate: "2026-12-05",
          completedAt: "2026-12-08T10:00:00.000Z",
        }),
        task("t3", { status: "todo", dueDate: "2026-12-01" }),
        task("t4", { status: "cancelled" }),
        task("t5", { status: "blocked", dueDate: "2026-12-20" }),
      ],
    });
    const report = taskAnalytics(state, ALL_TIME, TODAY);
    expect(report.completionRate).toBe(50); // 2 done / (5 - 1 cancelled)
    expect(report.onTimeRate).toBe(50);
    expect(report.overdue).toBe(1);
    expect(report.blocked).toBe(1);
    expect(report.cycleTimeDays.basedOn).toBe(2);
    expect(report.completedInPeriod).toBe(2);
  });

  it("rates are null without data", () => {
    const report = taskAnalytics(baseState(), ALL_TIME, TODAY);
    expect(report.completionRate).toBeNull();
    expect(report.onTimeRate).toBeNull();
    expect(report.cycleTimeDays.average).toBeNull();
  });
});

describe("execution analytics: planned vs actual, cost, handoffs", () => {
  it("pairs planned and actual over the same runs only", () => {
    const act = activity("a1");
    const run = (id: string, patch: Partial<ReturnType<typeof createExecution>>) => ({
      ...createExecution(act, new Date("2026-12-10T09:00:00.000Z")),
      id,
      ...patch,
    });
    const state = baseState({
      activities: [act],
      executions: [
        run("e1", {
          actualDurationMinutes: 180,
          actualCost: 150,
          outcome: "success",
          handoffs: [{ id: "h1", toRoleId: "r4", toPersonName: "", note: "", at: NOW }],
          blockers: "Waiting on approval",
        }),
        run("e2", { actualDurationMinutes: 60, actualCost: 50, outcome: "failed" }),
        run("e3", { actualDurationMinutes: null, actualCost: 999, outcome: "cancelled" }),
      ],
    });
    const report = executionAnalytics(state, ALL_TIME);
    expect(report.successRate).toBe(50); // cancelled excluded
    expect(report.plannedVsActual.pairedExecutions).toBe(2);
    expect(report.plannedVsActual.plannedHours).toBe(4);
    expect(report.plannedVsActual.actualHours).toBe(4);
    expect(report.plannedVsActual.variancePercent).toBe(0);
    expect(report.plannedVsActual.plannedCost).toBe(200);
    expect(report.plannedVsActual.actualCost).toBe(200);
    expect(report.handoffs.total).toBe(1);
    expect(report.handoffs.byTargetRoleId).toEqual([{ roleId: "r4", count: 1 }]);
    expect(report.blockersRecorded).toBe(1);
    expect(report.cycleTimeMinutes.average).toBe(120);
  });

  it("process efficiency weights by tracked frequency only", () => {
    const state = baseState({
      activities: [
        activity("a1"),
        activity("a2", {
          metrics: {
            time: 1,
            expectedTime: null,
            cost: 10,
            efficiency: 40,
            frequency: null,
            measurementPeriod: "weekly",
          },
        }),
      ],
    });
    const report = processEfficiency(state);
    expect(report.averageEfficiency).toBe(60);
    expect(report.frequencyWeightedEfficiency).toBe(80);
    expect(report.frequencyTracked).toBe(1);
    expect(processEfficiency(baseState()).averageEfficiency).toBeNull();
  });
});

describe("role workload + improvement analytics", () => {
  it("counts open/overdue tasks, executions, holders per role", () => {
    const state = baseState({
      activities: [activity("a1")],
      tasks: [
        task("t1", { assignedRoleId: "r4", dueDate: "2026-12-01" }),
        task("t2", { assignedRoleId: "r1", dueDate: "2026-12-20" }),
      ],
    });
    const load = roleWorkloadReport(state, TODAY);
    const ops = load.find((entry) => entry.roleId === "r4");
    expect(ops).toMatchObject({ openTasks: 1, overdueTasks: 1, openTaskSharePercent: 50 });
  });

  it("measured effect comes only from before/after snapshots", () => {
    const act = activity("a1");
    const created = createImprovement(
      { title: "Speed up", sourceActivity: act, problem: "Slow", rootCause: "Manual checks" },
      "2026-12-01T09:00:00.000Z",
    );
    const faster = {
      ...act,
      metrics: { ...act.metrics, time: 1, cost: 60, efficiency: 90 },
    };
    const done = updateImprovement(created, { status: "done" }, "2026-12-11T09:00:00.000Z", faster);
    const unmeasured = createImprovement(
      { title: "Other", problem: "p" },
      "2026-12-02T09:00:00.000Z",
    );
    const report = improvementAnalytics(
      baseState({ activities: [faster], improvements: [done, unmeasured] }),
      ALL_TIME,
      TODAY,
    );
    expect(report.completionRate).toBe(50);
    expect(report.daysToComplete.average).toBe(10);
    expect(report.measuredEffect).toMatchObject({
      basedOn: 1,
      averageTimeDeltaHours: -1,
      averageCostDelta: -40,
      averageEfficiencyDelta: 10,
    });
  });
});

describe("root-cause analysis", () => {
  it("groups by recorded cause, flags recurrence, never guesses", () => {
    const act = activity("a1");
    const mk = (title: string, rootCause: string, createdAt: string) =>
      createImprovement(
        {
          title,
          sourceActivity: act,
          problem: `${title} problem`,
          rootCause,
          proposedAction: `Fix ${title}`,
          ownerRoleId: "r4",
        },
        createdAt,
      );
    const state = baseState({
      activities: [act],
      improvements: [
        mk("One", "Manual checks", "2026-11-01T09:00:00.000Z"),
        mk("Two", "  manual   checks ", "2026-12-01T09:00:00.000Z"),
        mk("Three", "", "2026-12-02T09:00:00.000Z"),
      ],
    });
    const report = rootCauseReport(state);
    expect(report.unrecorded).toBe(1);
    expect(report.groups).toHaveLength(1);
    expect(report.groups[0]).toMatchObject({
      cause: "Manual checks",
      count: 2,
      recurring: true,
      activityNames: ["a1"],
      ownerRoleIds: ["r4"],
      firstSeen: "2026-11-01",
      lastSeen: "2026-12-01",
    });
    expect(report.groups[0].correctiveActions).toHaveLength(2);
    expect(report.groups[0].problems.map((p) => p.title)).toEqual(["One", "Two"]);
  });
});

describe("periods, trends, historical comparison", () => {
  it("previous period is the equal-length window before", () => {
    const period = periodEndingToday(TODAY, 30);
    expect(period).toEqual({ start: "2026-11-17", end: "2026-12-16" });
    expect(previousPeriod(period)).toEqual({ start: "2026-10-18", end: "2026-11-16" });
    expect(previousPeriod(ALL_TIME)).toBeNull();
  });

  it("compares current vs previous and trends monthly", () => {
    const state = baseState({
      tasks: [
        task("t1", { status: "done", completedAt: "2026-12-10T10:00:00.000Z" }),
        task("t2", { status: "done", completedAt: "2026-11-01T10:00:00.000Z" }),
        task("t3", { status: "done", completedAt: "2026-11-02T10:00:00.000Z" }),
      ],
    });
    const comparison = historicalComparison(state, periodEndingToday(TODAY, 30), TODAY);
    expect(comparison?.rows.find((row) => row.key === "tasksCompleted")).toMatchObject({
      current: 1,
      previous: 2,
      delta: -1,
    });
    expect(historicalComparison(state, ALL_TIME, TODAY)).toBeNull();
    const trend = executionTrend(state, TODAY, 2);
    expect(trend.map((bucket) => bucket.month)).toEqual(["2026-11", "2026-12"]);
    expect(trend[0].tasksCompleted).toBe(2);
    expect(trend[1].tasksCompleted).toBe(1);
  });
});

describe("dashboard aggregation", () => {
  it("surfaces upcoming, overdue, active, roadmap, improvement, history", () => {
    const act = activity("a1", { warning: "red", nextExecutionDate: "2026-12-18" });
    const initiative = {
      ...createInitiative(NOW),
      id: "i1",
      title: "Grow",
      activityIds: ["a1"],
      plannedEnd: "2026-12-01",
    };
    const state = baseState({
      activities: [act],
      tasks: [task("t1", { activityId: "a1", dueDate: "2026-12-01" })],
      roadmapInitiatives: [initiative],
      improvements: [createImprovement({ title: "Fix", sourceActivity: act, problem: "p" }, NOW)],
    });
    const data = dashboardData(state, createEmptyFiveSState(), TODAY, 14);
    expect(data.overdueTasks.map((entry) => entry.id)).toEqual(["t1"]);
    expect(data.upcoming.some((entry) => entry.sourceId === "a1")).toBe(true);
    expect(data.activeActivities.map((entry) => entry.activity.id)).toEqual(["a1"]);
    expect(data.roadmap.delayed).toHaveLength(1);
    expect(data.improvements.open).toBe(1);
    expect(data.health.score).not.toBeNull();
  });
});
