import { describe, expect, it } from "vitest";
import { STORAGE_SCHEMA } from "../../config/app-config";
import { DEFAULT_STATE } from "./constants";
import { deleteActivity, deleteExecution, deleteImprovement, deleteRole } from "./deletions";
import { createEmptyFiveSState } from "./5sService";
import { repairWorkspace, validateWorkspace } from "./integrity";
import {
  captureImprovementAfter,
  compareImprovementMetrics,
  createImprovement,
  improvementFromActivity,
  improvementFromBottleneck,
  improvementFromExecution,
  improvementFromPerformance,
  improvementFromWaste,
  improvementSummary,
  improvementsForActivity,
  isImprovementOverdue,
  updateImprovement,
  validateImprovementInput,
} from "./improvements";
import { sanitizeState } from "./storage";
import type { Activity, AppState, ExecutionRecord } from "./types";

/** M16: 5S & Continuous Improvement (schema v10). */

const NOW = "2026-12-16T08:00:00.000Z";
const LATER = "2026-12-20T08:00:00.000Z";

function activity(patch: Partial<Activity> = {}): Activity {
  return {
    id: "a1",
    name: "Onboarding",
    typeId: "t1",
    description: "",
    objective: "",
    trigger: "",
    inputs: "",
    outputs: "",
    expectedOutcome: "",
    executionSteps: "",
    warning: "yellow",
    wastes: ["waiting"],
    metrics: {
      time: 4,
      expectedTime: 2,
      cost: 100,
      efficiency: 50,
      frequency: 5,
      measurementPeriod: "weekly",
    },
    flow: [],
    roles: [{ roleId: "r1", responsibility: "accountable" }],
    subtasks: [],
    customerOutcomeIds: [],
    productPillarIds: [],
    productIds: [],
    sopIds: [],
    flowSteps: [],
    nextExecutionDate: "",
    reviewDate: "",
    ...patch,
  };
}

function state(patch: Partial<AppState> = {}): AppState {
  return {
    ...structuredClone(DEFAULT_STATE),
    activities: [activity()],
    ...patch,
  };
}

const execution: ExecutionRecord = {
  id: "e1",
  activityId: "a1",
  activityNameSnapshot: "Onboarding",
  taskId: null,
  startedAt: NOW,
  endedAt: NOW,
  executorRoleId: "r1",
  executorName: "Sara",
  executorContactId: null,
  actualDurationMinutes: 300,
  actualCost: 120,
  outcome: "partial",
  outcomeNotes: "",
  blockers: "Waiting on documents",
  notes: "",
  handoffs: [],
  createdAt: NOW,
};

describe("schema v10 migration", () => {
  it("is current and pre-v10 data migrates losslessly to no improvements", () => {
    expect(STORAGE_SCHEMA.current).toBe(14);
    const migrated = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000000" }],
      activities: [{ id: "a1", name: "Onboarding", typeId: "t1" }],
      contacts: [{ id: "c1", name: "Sara" }],
    });
    expect(migrated.improvements).toEqual([]);
    expect(migrated.activities[0].name).toBe("Onboarding");
    expect(migrated.contacts[0].name).toBe("Sara");
  });

  it("sanitizes untrusted improvement records with safe defaults", () => {
    const migrated = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000000" }],
      improvements: [
        {
          id: "i1",
          title: "  Cut wait  ",
          sourceKind: "bogus",
          status: "bogus",
          priority: "bogus",
          wasteKey: "bogus",
          fiveSSection: "bogus",
          targetDate: "not-a-date",
          metricsBefore: { time: 4, efficiency: 999 },
        },
        "garbage",
      ],
    });
    expect(migrated.improvements).toHaveLength(1);
    const [action] = migrated.improvements;
    expect(action.title).toBe("Cut wait");
    expect(action.sourceKind).toBe("manual");
    expect(action.status).toBe("proposed");
    expect(action.priority).toBe("medium");
    expect(action.wasteKey).toBeNull();
    expect(action.fiveSSection).toBeNull();
    expect(action.targetDate).toBe("");
    expect(action.metricsBefore?.time).toBe(4);
    expect(action.metricsBefore?.efficiency).toBeLessThanOrEqual(100);
  });
});

describe("creation from every source", () => {
  it("activity source captures name + before metrics", () => {
    const action = improvementFromActivity(
      activity(),
      { title: "Improve", problem: "Slow", proposedAction: "Automate" },
      NOW,
    );
    expect(action.sourceKind).toBe("activity");
    expect(action.sourceActivityId).toBe("a1");
    expect(action.sourceActivityNameSnapshot).toBe("Onboarding");
    expect(action.metricsBefore).toMatchObject({ time: 4, cost: 100, efficiency: 50 });
    expect(action.metricsAfter).toBeNull();
    expect(action.completedAt).toBeNull();
  });

  it("execution, bottleneck, waste, performance, and manual sources link correctly", () => {
    const fromExecution = improvementFromExecution(execution, activity(), { title: "x" }, NOW);
    expect(fromExecution.sourceKind).toBe("execution");
    expect(fromExecution.sourceExecutionId).toBe("e1");
    expect(fromExecution.sourceActivityId).toBe("a1");

    expect(improvementFromBottleneck(activity(), { title: "x" }, NOW).sourceKind).toBe(
      "bottleneck",
    );
    const fromWaste = improvementFromWaste(activity(), "waiting", { title: "x" }, NOW);
    expect(fromWaste.sourceKind).toBe("lean-waste");
    expect(fromWaste.wasteKey).toBe("waiting");
    expect(improvementFromPerformance(activity(), { title: "x" }, NOW).sourceKind).toBe(
      "performance",
    );
    const manual = createImprovement({ title: "x" }, NOW);
    expect(manual.sourceKind).toBe("manual");
    expect(manual.sourceActivityId).toBeNull();
    expect(manual.metricsBefore).toBeNull();
  });

  it("before snapshot is immune to later activity edits", () => {
    const source = activity();
    const action = improvementFromActivity(source, { title: "x" }, NOW);
    source.metrics.time = 99;
    source.name = "Renamed";
    expect(action.metricsBefore?.time).toBe(4);
    expect(action.sourceActivityNameSnapshot).toBe("Onboarding");
  });
});

describe("tracking and completion", () => {
  it("completing stamps actual completion and captures after metrics", () => {
    const action = improvementFromActivity(activity(), { title: "x" }, NOW);
    const improved = activity({
      metrics: { ...activity().metrics, time: 2, cost: 60, efficiency: 80 },
    });
    const done = updateImprovement(
      action,
      { status: "done", actualImpact: "Faster" },
      LATER,
      improved,
    );
    expect(done.completedAt).toBe(LATER);
    expect(done.metricsAfter).toMatchObject({ time: 2, cost: 60, efficiency: 80 });
    expect(done.metricsBefore?.time).toBe(4);

    const reopened = updateImprovement(done, { status: "in-progress" }, LATER, improved);
    expect(reopened.completedAt).toBeNull();
    expect(reopened.metricsAfter?.time).toBe(2);
  });

  it("edits never rewrite the before snapshot or creation time", () => {
    const action = improvementFromActivity(activity(), { title: "x" }, NOW);
    const edited = updateImprovement(action, { title: "y", metricsBefore: null } as never, LATER);
    expect(edited.metricsBefore?.time).toBe(4);
    expect(edited.createdAt).toBe(NOW);
    expect(edited.updatedAt).toBe(LATER);
  });

  it("capture-after works on demand without completing", () => {
    const action = improvementFromActivity(activity(), { title: "x" }, NOW);
    const captured = captureImprovementAfter(
      action,
      activity({ metrics: { ...activity().metrics, time: 3 } }),
      LATER,
    );
    expect(captured.metricsAfter?.time).toBe(3);
    expect(captured.status).toBe("proposed");
  });

  it("before/after comparison reports honest deltas and directions", () => {
    const action = improvementFromActivity(activity(), { title: "x" }, NOW);
    const done = updateImprovement(
      action,
      { status: "done" },
      LATER,
      activity({ metrics: { ...activity().metrics, time: 2, efficiency: 40 } }),
    );
    const rows = compareImprovementMetrics(done);
    const time = rows.find((row) => row.metric === "time")!;
    expect(time).toMatchObject({ before: 4, after: 2, delta: -2, improved: true });
    const efficiency = rows.find((row) => row.metric === "efficiency")!;
    expect(efficiency).toMatchObject({ delta: -10, improved: false });
    const frequency = rows.find((row) => row.metric === "frequency")!;
    expect(frequency.improved).toBe(false);
  });

  it("validation requires title, problem, and proposed action", () => {
    expect(
      validateImprovementInput({ title: "", problem: "", proposedAction: "", targetDate: "x" }),
    ).toEqual(["title-required", "problem-required", "action-required", "target-date-invalid"]);
    expect(
      validateImprovementInput({
        title: "t",
        problem: "p",
        proposedAction: "a",
        targetDate: "2026-12-31",
      }),
    ).toEqual([]);
  });

  it("overdue and summary count open/done/overdue by source and status", () => {
    const open = createImprovement(
      { title: "a", targetDate: "2026-12-01", status: "planned" },
      NOW,
    );
    const done = createImprovement({ title: "b", status: "done", targetDate: "2026-12-01" }, NOW);
    expect(isImprovementOverdue(open, "2026-12-16")).toBe(true);
    expect(isImprovementOverdue(done, "2026-12-16")).toBe(false);
    const summary = improvementSummary([open, done], "2026-12-16");
    expect(summary).toMatchObject({ total: 2, open: 1, done: 1, overdue: 1 });
    expect(summary.bySource.manual).toBe(2);
  });

  it("activity view lists only its own actions, open first", () => {
    const mine = improvementFromActivity(activity(), { title: "mine" }, NOW);
    const other = createImprovement({ title: "other" }, NOW);
    const doneMine = updateImprovement(
      improvementFromActivity(activity(), { title: "done" }, NOW),
      { status: "done" },
      LATER,
      activity(),
    );
    const listed = improvementsForActivity(state({ improvements: [doneMine, other, mine] }), "a1");
    expect(listed.map((action) => action.title)).toEqual(["mine", "done"]);
  });
});

describe("deletion preserves improvement history", () => {
  it("deleting the source activity keeps the action and its snapshots", () => {
    const action = improvementFromActivity(activity(), { title: "x", problem: "p" }, NOW);
    const workspace = {
      planner: state({ improvements: [action] }),
      fiveS: createEmptyFiveSState(),
    };
    const result = deleteActivity(workspace, "a1");
    expect(result.impact.improvementsUnlinked).toBe(1);
    expect(result.workspace.planner.activities).toHaveLength(0);
    const [kept] = result.workspace.planner.improvements;
    expect(kept.sourceActivityId).toBeNull();
    expect(kept.sourceActivityNameSnapshot).toBe("Onboarding");
    expect(kept.metricsBefore?.time).toBe(4);
    expect(kept.problem).toBe("p");
  });

  it("deleting source execution or owner role unlinks but keeps the action", () => {
    const action = {
      ...improvementFromExecution(execution, activity(), { title: "x" }, NOW),
      ownerRoleId: "r1",
      sourceExecutionLabelSnapshot: "Onboarding · Partial",
    };
    const workspace = {
      planner: state({ improvements: [action], executions: [execution] }),
      fiveS: createEmptyFiveSState(),
    };
    const afterExecution = deleteExecution(workspace, "e1");
    expect(afterExecution.workspace.planner.improvements[0].sourceExecutionId).toBeNull();
    expect(afterExecution.workspace.planner.improvements[0].sourceExecutionLabelSnapshot).toBe(
      "Onboarding · Partial",
    );

    const afterRole = deleteRole(workspace, "r1");
    expect(afterRole.impact.improvementsOwnersCleared).toBe(1);
    expect(afterRole.workspace.planner.improvements[0].ownerRoleId).toBeNull();
  });

  it("deleting an improvement leaves activity and 5S untouched (no auto-sync)", () => {
    const action = improvementFromActivity(activity(), { title: "x" }, NOW);
    const fiveS = createEmptyFiveSState();
    const result = deleteImprovement(
      { planner: state({ improvements: [action] }), fiveS },
      action.id,
    );
    expect(result.workspace.planner.improvements).toEqual([]);
    expect(result.workspace.planner.activities).toHaveLength(1);
    expect(result.workspace.fiveS).toBe(fiveS);
  });
});

describe("integrity", () => {
  it("repairs duplicate IDs and dangling source/owner links, keeping actions", () => {
    const action = improvementFromActivity(activity(), { title: "x" }, NOW);
    const broken = state({
      improvements: [
        action,
        { ...action, title: "duplicate" },
        {
          ...createImprovement({ title: "orphan" }, NOW),
          sourceActivityId: "missing",
          sourceExecutionId: "missing",
          ownerRoleId: "missing",
        },
      ],
    });
    const codes = validateWorkspace(broken).map((issue) => issue.code);
    expect(codes).toContain("duplicate-improvement-id");
    expect(codes).toContain("improvement-missing-activity");
    expect(codes).toContain("improvement-missing-execution");
    expect(codes).toContain("improvement-missing-owner");

    const repaired = repairWorkspace(broken).planner;
    expect(repaired.improvements).toHaveLength(3);
    expect(new Set(repaired.improvements.map((item) => item.id)).size).toBe(3);
    const orphan = repaired.improvements.find((item) => item.title === "orphan")!;
    expect(orphan.sourceActivityId).toBeNull();
    expect(orphan.sourceExecutionId).toBeNull();
    expect(orphan.ownerRoleId).toBeNull();
    expect(validateWorkspace(repaired)).toEqual([]);
  });

  it("multi-startup isolation: improvements live in the planner document only", () => {
    const one = state({
      improvements: [createImprovement({ title: "startup one" }, NOW)],
    });
    const two = state();
    expect(one.improvements).toHaveLength(1);
    expect(two.improvements).toEqual([]);
    // Round-trip through sanitize (export/import) keeps them intact.
    const roundTripped = sanitizeState(JSON.parse(JSON.stringify(one)));
    expect(roundTripped.improvements[0].title).toBe("startup one");
  });
});
