import { describe, expect, it } from "vitest";
import { STORAGE_SCHEMA, startupWorkspaceKeys } from "../../config/app-config";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";
import { deleteActivity, deleteRole, deleteSop } from "./deletions";
import {
  createFlowStep,
  createRole,
  createSop,
  generateRoleDescription,
  reportingCreatesCycle,
  roleActivityLinks,
  roleHandoffs,
  roleInputsOutputs,
} from "./documentation";
import { createEmptyFiveSState } from "./5sService";
import { repairWorkspace, validateWorkspace } from "./integrity";
import { loadPlanner, sanitizeState, savePlanner } from "./storage";
import { createMemoryStorage } from "./test-storage";
import type { AppState } from "./types";

/** M13: activity & role documentation (schema v7). */

function documentedState(): AppState {
  const state = structuredClone(DEFAULT_STATE);
  state.roles = [
    {
      ...createRole("r1", "Operations Lead", "Runs delivery."),
      purpose: "Keep orders moving.",
      responsibilities: "Own the packing standard\nTrain packers",
      manualDescription: "My own words, kept exactly.",
      reportsToRoleId: "r2",
      kpiIds: ["k1"],
      sopIds: ["sop1"],
    },
    createRole("r2", "Founder"),
  ];
  state.kpis = [
    {
      id: "k1",
      name: "On-time dispatch",
      definition: "",
      target: "95",
      unit: "%",
      productId: null,
    },
  ];
  state.sops = [{ ...createSop("sop1", "Packing SOP"), purpose: "No damaged orders." }];
  state.products = [
    {
      id: "p1",
      name: "Food box",
      kind: "product",
      description: "",
      valueProposition: "",
      segmentIds: [],
    },
  ];
  state.activities = [
    createActivity({
      id: "a1",
      name: "Pack orders",
      typeId: state.types[0].id,
      objective: "Dispatch same day",
      inputs: "Picked items\nBoxes",
      outputs: "Sealed boxes",
      expectedOutcome: "All orders dispatched",
      flow: ["a2"],
      roles: [{ roleId: "r1", responsibility: "accountable" }],
      subtasks: [
        {
          id: "s1",
          title: "Photograph box",
          ownerRoleId: "r1",
          status: "planned",
          expectedOutput: "QC photo",
          notes: "",
        },
      ],
      productIds: ["p1"],
      sopIds: ["sop1"],
      flowSteps: [
        { ...createFlowStep("f1", "start"), title: "Orders ready", roleId: "r1" },
        {
          ...createFlowStep("f2", "handoff"),
          title: "Hand to courier",
          roleId: "r1",
          outputs: "Tracking numbers",
          dependencyActivityIds: ["a2"],
        },
      ],
    }),
    createActivity({ id: "a2", name: "Courier handover", typeId: state.types[0].id }),
  ];
  return state;
}

describe("schema v7 migration", () => {
  it("is the current schema", () => {
    expect(STORAGE_SCHEMA.current).toBe(13);
  });

  it("migrates pre-v7 roles/activities losslessly with empty documentation", () => {
    const state = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000" }],
      roles: [{ id: "r1", name: "Founder", summary: "Owns it." }],
      activities: [{ id: "a1", name: "Pack", typeId: "t1", description: "Keep." }],
    });
    expect(state.roles[0]).toEqual(createRole("r1", "Founder", "Owns it."));
    expect(state.activities[0].description).toBe("Keep.");
    expect(state.activities[0].objective).toBe("");
    expect(state.activities[0].productIds).toEqual([]);
    expect(state.activities[0].sopIds).toEqual([]);
    expect(state.activities[0].flowSteps).toEqual([]);
    expect(state.sops).toEqual([]);
  });

  it("keeps documentation isolated per startup workspace", () => {
    const storage = createMemoryStorage();
    const one = documentedState();
    const two = structuredClone(DEFAULT_STATE);
    savePlanner(one, storage, startupWorkspaceKeys("one"));
    savePlanner(two, storage, startupWorkspaceKeys("two"));
    const loadedOne = loadPlanner(storage, startupWorkspaceKeys("one"));
    const loadedTwo = loadPlanner(storage, startupWorkspaceKeys("two"));
    expect(loadedOne.status).toBe("valid");
    expect(loadedTwo.status).toBe("valid");
    if (loadedOne.status === "valid") expect(loadedOne.state.sops).toHaveLength(1);
    if (loadedTwo.status === "valid") expect(loadedTwo.state.sops).toHaveLength(0);
  });
});

describe("generated role description", () => {
  it("covers manual, RACI, subtask, flow step, handoff, and output with sources", () => {
    const entries = generateRoleDescription(documentedState(), "r1");
    const kinds = entries.map((entry) => entry.kind);
    expect(kinds).toContain("manual");
    expect(kinds).toContain("raci");
    expect(kinds).toContain("subtask");
    expect(kinds).toContain("flow-step");
    expect(kinds).toContain("handoff");
    expect(kinds).toContain("output");
    const raci = entries.find((entry) => entry.kind === "raci");
    expect(raci).toMatchObject({ activityName: "Pack orders", responsibility: "accountable" });
  });

  it("never overwrites the manual description", () => {
    const state = documentedState();
    generateRoleDescription(state, "r1");
    expect(state.roles[0].manualDescription).toBe("My own words, kept exactly.");
  });

  it("derives related activities, handoffs, and inputs/outputs", () => {
    const state = documentedState();
    expect(roleActivityLinks(state, "r1")).toHaveLength(1);
    expect(roleHandoffs(state, "r1").map((h) => h.toActivity.id)).toContain("a2");
    const io = roleInputsOutputs(state, "r1");
    expect(io.inputs.map((entry) => entry.line)).toContain("Boxes");
    expect(io.outputs.map((entry) => entry.line)).toContain("Tracking numbers");
  });

  it("detects reporting cycles", () => {
    const state = documentedState();
    expect(reportingCreatesCycle(state, "r2", "r1")).toBe(true);
    expect(reportingCreatesCycle(state, "r1", "r1")).toBe(true);
    expect(reportingCreatesCycle(state, "r1", null)).toBe(false);
  });
});

describe("documentation integrity and deletions", () => {
  it("repairs dangling documentation references and cycles", () => {
    const state = documentedState();
    state.roles[0].reportsToRoleId = "ghost";
    state.roles[0].kpiIds = ["ghost-kpi"];
    state.roles[1].reportsToRoleId = "r1";
    state.activities[0].sopIds = ["ghost-sop"];
    state.activities[0].productIds = ["ghost-product"];
    state.activities[0].flowSteps[0].roleId = "ghost-role";
    state.activities[0].flowSteps[0].dependencyActivityIds = ["a1", "ghost"];
    const issues = validateWorkspace(state).map((issue) => issue.code);
    expect(issues).toContain("role-missing-reports-to");
    expect(issues).toContain("activity-missing-sop");
    expect(issues).toContain("flow-step-self-dependency");
    const repaired = repairWorkspace(state).planner;
    expect(repaired.roles[0].reportsToRoleId).toBeNull();
    expect(repaired.roles[0].kpiIds).toEqual([]);
    expect(repaired.activities[0].sopIds).toEqual([]);
    expect(repaired.activities[0].flowSteps[0].roleId).toBeNull();
    expect(repaired.activities[0].flowSteps[0].dependencyActivityIds).toEqual([]);
    expect(validateWorkspace(repaired)).toEqual([]);
  });

  it("deleting an SOP unlinks it everywhere and reports the count", () => {
    const result = deleteSop(
      { planner: documentedState(), fiveS: createEmptyFiveSState() },
      "sop1",
    );
    expect(result.impact.sopLinksRemoved).toBe(2);
    expect(result.workspace.planner.sops).toEqual([]);
    expect(result.workspace.planner.activities[0].sopIds).toEqual([]);
    expect(result.workspace.planner.roles[0].sopIds).toEqual([]);
  });

  it("deleting a role clears flow-step roles and reporting lines", () => {
    const result = deleteRole({ planner: documentedState(), fiveS: createEmptyFiveSState() }, "r2");
    expect(result.workspace.planner.roles[0].reportsToRoleId).toBeNull();
    const cleared = deleteRole(
      { planner: documentedState(), fiveS: createEmptyFiveSState() },
      "r1",
    );
    expect(cleared.workspace.planner.activities[0].flowSteps[0].roleId).toBeNull();
  });

  it("deleting an activity cleans flow-step dependencies pointing at it", () => {
    const result = deleteActivity(
      { planner: documentedState(), fiveS: createEmptyFiveSState() },
      "a2",
    );
    expect(result.workspace.planner.activities[0].flowSteps[1].dependencyActivityIds).toEqual([]);
  });
});
