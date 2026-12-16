import { describe, expect, it } from "vitest";
import { STORAGE_SCHEMA } from "../../config/app-config";
import { createEmptyFiveSState } from "./5sService";
import { DEFAULT_STATE } from "./constants";
import { deleteActivity, deleteInitiative, deleteMilestone } from "./deletions";
import { recordHistory } from "./history";
import { repairWorkspace, validateWorkspace } from "./integrity";
import {
  activityProgress,
  createExpectedOutcome,
  createInitiative,
  createMilestone,
  initiativeView,
  milestoneDependencyCreatesCycle,
  milestoneView,
  objectiveProgress,
  roadmapHistory,
  roadmapTimeline,
} from "./roadmap";
import { sanitizeState } from "./storage";
import { createTask } from "./tasks";
import type { Activity, AppState } from "./types";

/** M18: Live Roadmap & Business Alignment (schema v12). */

const NOW = "2026-12-16T08:00:00.000Z";
const TODAY = "2026-12-16";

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
    warning: "green",
    wastes: [],
    metrics: {
      time: 1,
      expectedTime: 1,
      cost: 0,
      efficiency: 80,
      frequency: null,
      measurementPeriod: "per-run",
    },
    flow: [],
    roles: [],
    subtasks: [
      { id: "s1", title: "One", ownerRoleId: null, status: "done", expectedOutput: "", notes: "" },
      {
        id: "s2",
        title: "Two",
        ownerRoleId: null,
        status: "active",
        expectedOutput: "",
        notes: "",
      },
    ],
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

function seeded(): AppState {
  const initiative = {
    ...createInitiative(NOW),
    id: "i1",
    title: "Grow activation",
    objectiveIds: ["o1"],
    activityIds: ["a1"],
    plannedStart: "2026-12-01",
    plannedEnd: "2026-12-31",
  };
  const milestone = {
    ...createMilestone("i1", NOW),
    id: "m1",
    title: "Launch",
    plannedStart: "2026-12-01",
    plannedEnd: "2026-12-10",
  };
  const task = {
    ...createTask(new Date(NOW)),
    id: "task1",
    title: "Ship",
    status: "done" as const,
    roadmapItemId: "m1",
    completedAt: "2026-12-12T08:00:00.000Z",
  };
  const outcome = {
    ...createExpectedOutcome("i1", "m1", NOW),
    id: "eo1",
    title: "Activation",
    targetValue: 100,
    actualValue: 40,
  };
  return {
    ...structuredClone(DEFAULT_STATE),
    profile: {
      ...structuredClone(DEFAULT_STATE).profile,
      objectives: [{ id: "o1", title: "Grow", description: "" }],
    },
    activities: [activity()],
    tasks: [task],
    roadmapInitiatives: [initiative],
    roadmapMilestones: [milestone],
    expectedOutcomes: [outcome],
  };
}

describe("schema v12 migration", () => {
  it("is current and pre-v12 data migrates losslessly to an empty roadmap", () => {
    expect(STORAGE_SCHEMA.current).toBe(14);
    const migrated = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000000" }],
      activities: [],
    });
    expect(migrated.roadmapInitiatives).toEqual([]);
    expect(migrated.roadmapMilestones).toEqual([]);
    expect(migrated.expectedOutcomes).toEqual([]);
  });

  it("sanitizes rules, dates and manual progress", () => {
    const migrated = sanitizeState({
      types: [],
      activities: [],
      roadmapInitiatives: [
        { id: "i1", title: "X", measurementRule: "bogus", manualProgress: 500, plannedEnd: "nope" },
      ],
    });
    expect(migrated.roadmapInitiatives[0].measurementRule).toBe("weighted");
    expect(migrated.roadmapInitiatives[0].manualProgress).toBe(100);
    expect(migrated.roadmapInitiatives[0].plannedEnd).toBe("");
  });
});

describe("derived progress and status (no copies)", () => {
  it("derives milestone progress from linked task + outcome", () => {
    const state = seeded();
    const view = milestoneView(state, state.roadmapMilestones[0], TODAY);
    // tasks 100% (weight 40), outcomes 40% (weight 20) -> 80
    expect(view.progress).toBeCloseTo(80);
    expect(view.breakdown.tasks).toBe(100);
    expect(view.breakdown.outcomes).toBe(40);
  });

  it("editing the source task moves the roadmap (single source of truth)", () => {
    const state = seeded();
    const reopened = {
      ...state,
      tasks: state.tasks.map((task) => ({ ...task, status: "todo" as const, completedAt: null })),
    };
    const view = milestoneView(reopened, reopened.roadmapMilestones[0], TODAY);
    expect(view.breakdown.tasks).toBe(0);
    expect(view.status).toBe("delayed"); // planned end 2026-12-10 < today
  });

  it("user-chosen measurement rule controls progress; manual only when chosen", () => {
    const state = seeded();
    const byTasks = {
      ...state.roadmapMilestones[0],
      measurementRule: "tasks" as const,
      manualProgress: 5,
    };
    expect(milestoneView(state, byTasks, TODAY).progress).toBe(100);
    const manual = { ...byTasks, measurementRule: "manual" as const };
    expect(milestoneView(state, manual, TODAY).progress).toBe(5);
    const byOutcomes = { ...byTasks, measurementRule: "outcomes" as const };
    expect(milestoneView(state, byOutcomes, TODAY).progress).toBe(40);
  });

  it("activity progress comes from subtasks, then executions", () => {
    const state = seeded();
    expect(activityProgress(state, "a1")).toBe(50);
    const noSubtasks = { ...state, activities: [activity({ subtasks: [] })] };
    expect(activityProgress(noSubtasks, "a1")).toBe(0);
  });

  it("initiative rolls up milestones; objective rolls up initiatives", () => {
    const state = seeded();
    const view = initiativeView(state, state.roadmapInitiatives[0], TODAY);
    expect(view.breakdown.counts.tasks).toBe(1);
    expect(view.progress).not.toBeNull();
    expect(objectiveProgress(state, "o1", TODAY).initiatives).toBe(1);
  });

  it("blocked and completed statuses derive from sources", () => {
    const state = seeded();
    const blocked = {
      ...state,
      tasks: state.tasks.map((task) => ({ ...task, status: "blocked" as const })),
    };
    expect(milestoneView(blocked, blocked.roadmapMilestones[0], TODAY).status).toBe("blocked");
    const done = {
      ...state,
      expectedOutcomes: state.expectedOutcomes.map((o) => ({ ...o, actualValue: 100 })),
    };
    const view = milestoneView(done, done.roadmapMilestones[0], TODAY);
    expect(view.status).toBe("completed");
    expect(view.effectiveActualEnd).toBe("2026-12-12");
    expect(view.varianceDays).toBe(2); // planned 12-10, actual 12-12
  });

  it("dependency on an incomplete milestone blocks after planned start; cycles refused", () => {
    const state = seeded();
    const second = {
      ...createMilestone("i1", NOW),
      id: "m2",
      title: "Scale",
      plannedStart: "2026-12-15",
      plannedEnd: "2027-01-31",
      dependencyMilestoneIds: ["m1"],
    };
    const withSecond = { ...state, roadmapMilestones: [...state.roadmapMilestones, second] };
    expect(milestoneView(withSecond, second, TODAY).status).toBe("blocked");
    expect(milestoneDependencyCreatesCycle(withSecond, "m1", ["m2"])).toBe(true);
  });

  it("timeline lists initiatives with their milestones", () => {
    const rows = roadmapTimeline(seeded(), TODAY);
    expect(rows.map((row) => row.kind)).toEqual(["initiative", "milestone"]);
  });
});

describe("integrity, deletions, history", () => {
  it("repairs dangling roadmap links and task roadmap references", () => {
    const state = seeded();
    const broken: AppState = {
      ...state,
      roadmapInitiatives: state.roadmapInitiatives.map((i) => ({
        ...i,
        objectiveIds: ["gone"],
        activityIds: ["a1", "gone"],
      })),
      tasks: state.tasks.map((t) => ({ ...t, roadmapItemId: "gone" })),
    };
    expect(validateWorkspace(broken).length).toBeGreaterThan(0);
    const repaired = repairWorkspace(broken).planner;
    expect(repaired.roadmapInitiatives[0].objectiveIds).toEqual([]);
    expect(repaired.roadmapInitiatives[0].activityIds).toEqual(["a1"]);
    expect(repaired.tasks[0].roadmapItemId).toBeNull();
    expect(validateWorkspace(repaired)).toEqual([]);
  });

  it("deleting initiative/milestone/activity unlinks but keeps records", () => {
    const state = seeded();
    const workspace = { planner: state, fiveS: createEmptyFiveSState() };
    const noInitiative = deleteInitiative(workspace, "i1").workspace.planner;
    expect(noInitiative.roadmapMilestones[0].initiativeId).toBeNull();
    expect(noInitiative.expectedOutcomes).toHaveLength(1);
    const noMilestone = deleteMilestone(workspace, "m1").workspace.planner;
    expect(noMilestone.tasks[0].roadmapItemId).toBeNull();
    expect(noMilestone.expectedOutcomes[0].milestoneId).toBeNull();
    const noActivity = deleteActivity(workspace, "a1").workspace.planner;
    expect(noActivity.roadmapInitiatives[0].activityIds).toEqual([]);
  });

  it("roadmap changes are audited (M17) and readable per item", () => {
    const before = seeded();
    const after = {
      ...before,
      roadmapMilestones: before.roadmapMilestones.map((m) => ({
        ...m,
        plannedEnd: "2026-12-20",
      })),
    };
    const recorded = recordHistory(before, after, NOW);
    const history = roadmapHistory(recorded, "m1");
    expect(history).toHaveLength(1);
    expect(history[0].kind).toBe("roadmap-milestone-changed");
    expect(history[0].changedFields).toContain("plannedEnd");
  });
});
