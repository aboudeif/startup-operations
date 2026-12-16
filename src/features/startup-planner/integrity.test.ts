import { describe, expect, it } from "vitest";
import { createEmptyFiveSState, createFiveSTask } from "./5sService";
import sampleWorkspace from "./fixtures/sample-workspace.json";
import { DEFAULT_STATE } from "./constants";
import { repairWorkspace, validateWorkspace } from "./integrity";
import { sanitizeState } from "./storage";
import { sanitizeFiveSState } from "./5sService";
import type { AppState } from "./types";

const planner = () => sanitizeState(structuredClone(sampleWorkspace.planner));
const fiveS = () => sanitizeFiveSState(structuredClone(sampleWorkspace.fiveS));

describe("validateWorkspace", () => {
  it("finds no issues in the sample workspace", () => {
    expect(validateWorkspace(planner(), fiveS())).toEqual([]);
  });

  it("reports every broken reference kind", () => {
    const broken = planner();
    broken.types.push({ ...broken.types[0] }); // duplicate lane id
    broken.roles.push({ ...broken.roles[0] }); // duplicate role id
    broken.pillars.push(broken.pillars[0]); // duplicate pillar
    const activity = broken.activities[0];
    broken.activities.push(structuredClone(activity)); // duplicate activity + subtask ids
    activity.typeId = "missing-lane";
    activity.roles.push(
      { roleId: "ghost-role", responsibility: "informed" },
      { ...activity.roles[0] }, // duplicate assignment
    );
    activity.flow.push(activity.id, activity.flow[0], "ghost-activity");
    activity.subtasks[0].ownerRoleId = "ghost-role";

    const board = fiveS();
    board.sort.push({ ...board.sort[0] }); // duplicate 5S task id
    board.sort[0].ownerRoleId = "ghost-role";
    board.sort[0].sourceActivityId = "ghost-activity";
    board.shine[0].sourceSubtaskId = "ghost-subtask";
    board.setInOrder[0].sourceActivityId = broken.activities[1].id;
    board.setInOrder[0].sourceSubtaskId = broken.activities[0].subtasks[0].id; // mismatch

    const codes = new Set(validateWorkspace(broken, board).map((issue) => issue.code));
    for (const code of [
      "duplicate-lane-id",
      "duplicate-role-id",
      "duplicate-activity-id",
      "duplicate-subtask-id",
      "duplicate-five-s-task-id",
      "duplicate-pillar",
      "activity-missing-lane",
      "assignment-missing-role",
      "duplicate-role-assignment",
      "flow-self-link",
      "flow-duplicate-link",
      "flow-missing-target",
      "subtask-missing-owner",
      "five-s-missing-owner",
      "five-s-missing-source-activity",
      "five-s-missing-source-subtask",
      "five-s-source-subtask-mismatch",
    ] as const) {
      expect(codes.has(code)).toBe(true);
    }
  });
});

describe("repairWorkspace", () => {
  it("repairs all issues without dropping entities and leaves a valid workspace", () => {
    const broken = planner();
    broken.activities.push(structuredClone(broken.activities[0]));
    broken.activities[0].typeId = "missing-lane";
    broken.activities[0].roles.push({ roleId: "ghost", responsibility: "informed" });
    broken.activities[0].flow.push("ghost", broken.activities[0].id);
    const board = fiveS();
    board.sort[0].ownerRoleId = "ghost";
    board.sort[0].sourceActivityId = "ghost";
    board.sort[0].sourceSubtaskId = "ghost";

    const activityCount = broken.activities.length;
    const taskCount = Object.values(board).flat().length;
    const repaired = repairWorkspace(broken, board);

    expect(repaired.issues.length).toBeGreaterThan(0);
    expect(repaired.planner.activities).toHaveLength(activityCount);
    expect(Object.values(repaired.fiveS!).flat()).toHaveLength(taskCount);
    expect(validateWorkspace(repaired.planner, repaired.fiveS)).toEqual([]);
    // Duplicate activity got a fresh ID; the original keeps its ID.
    const ids = repaired.planner.activities.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(broken.activities[0].id);
    // 5S task kept, references unlinked.
    expect(repaired.fiveS!.sort[0].ownerRoleId).toBeNull();
    expect(repaired.fiveS!.sort[0].sourceActivityId).toBeUndefined();
    expect(repaired.fiveS!.sort[0].sourceSubtaskId).toBeUndefined();
  });

  it("creates a recovered lane when activities exist but no lanes do", () => {
    const orphan: AppState = {
      ...structuredClone(DEFAULT_STATE),
      types: [],
      roles: [],
      pillars: [],
      activities: [
        {
          id: "a1",
          name: "Orphan",
          typeId: "",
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
            expectedTime: null,
            cost: 0,
            efficiency: 80,
            frequency: null,
            measurementPeriod: "per-run",
          },
          flow: [],
          roles: [],
          subtasks: [],
          customerOutcomeIds: [],
          productPillarIds: [],
          productIds: [],
          sopIds: [],
          flowSteps: [],
          nextExecutionDate: "",
          reviewDate: "",
        },
      ],
    };
    const repaired = repairWorkspace(orphan);
    expect(repaired.planner.types).toHaveLength(1);
    expect(repaired.planner.activities[0].typeId).toBe(repaired.planner.types[0].id);
    expect(validateWorkspace(repaired.planner)).toEqual([]);
  });

  it("re-links a 5S source subtask to its activity when the activity link is missing", () => {
    const board = createEmptyFiveSState();
    const task = createFiveSTask("Linked by subtask only", {
      sourceSubtaskId: sampleWorkspace.planner.activities[0].subtasks[0].id,
    });
    board.sort.push(task);
    const repaired = repairWorkspace(planner(), board);
    expect(repaired.fiveS!.sort[0].sourceActivityId).toBe(sampleWorkspace.planner.activities[0].id);
    expect(repaired.fiveS!.sort[0].sourceSubtaskId).toBe(task.sourceSubtaskId);
  });

  it("does not mutate its input", () => {
    const broken = planner();
    broken.activities[0].flow.push("ghost");
    const before = structuredClone(broken);
    repairWorkspace(broken, fiveS());
    expect(broken).toEqual(before);
  });
});
