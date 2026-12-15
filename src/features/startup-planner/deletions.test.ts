import { describe, expect, it } from "vitest";
import { sanitizeFiveSState } from "./5sService";
import {
  deleteActivity,
  deleteLane,
  deleteRole,
  deleteSubtask,
  unlinkFiveSForRemovedSubtasks,
} from "./deletions";
import sampleWorkspace from "./fixtures/sample-workspace.json";
import { validateWorkspace, type Workspace } from "./integrity";
import { sanitizeState } from "./storage";

const workspace = (): Workspace => ({
  planner: sanitizeState(structuredClone(sampleWorkspace.planner)),
  fiveS: sanitizeFiveSState(structuredClone(sampleWorkspace.fiveS)),
});

const allTasks = (ws: Workspace) => Object.values(ws.fiveS).flat();

describe("centralized deletions (M1)", () => {
  it("deleteLane removes its activities and cleans flow + 5S references", () => {
    const ws = workspace();
    // lane-supply holds act-supplier-order + act-receive-stock; returns
    // (lane-support) flows into act-receive-stock, and two 5S tasks are
    // sourced from act-receive-stock / its subtask.
    const { workspace: next, impact } = deleteLane(ws, "lane-supply");
    expect(impact.found).toBe(true);
    expect(impact.activitiesRemoved).toBe(2);
    expect(impact.flowLinksRemoved).toBeGreaterThan(0);
    expect(impact.fiveSTasksUnlinked).toBeGreaterThan(0);
    expect(next.planner.types.some((t) => t.id === "lane-supply")).toBe(false);
    expect(next.planner.activities.some((a) => a.typeId === "lane-supply")).toBe(false);
    // 5S tasks are kept, just unlinked.
    expect(allTasks(next)).toHaveLength(allTasks(ws).length);
    expect(validateWorkspace(next.planner, next.fiveS)).toEqual([]);
  });

  it("deleteActivity cleans incoming flow links and unlinks sourced 5S tasks", () => {
    const ws = workspace();
    const { workspace: next, impact } = deleteActivity(ws, "act-pack-orders");
    expect(impact.found).toBe(true);
    expect(impact.activitiesRemoved).toBe(1);
    expect(impact.subtasksRemoved).toBe(2);
    expect(impact.fiveSTasksUnlinked).toBe(2); // sort-boxes + shine-bench
    expect(allTasks(next)).toHaveLength(allTasks(ws).length);
    expect(
      allTasks(next).every(
        (task) =>
          task.sourceActivityId !== "act-pack-orders" && task.sourceSubtaskId !== "sub-qc-photo",
      ),
    ).toBe(true);
    expect(validateWorkspace(next.planner, next.fiveS)).toEqual([]);
  });

  it("deleteRole unassigns activities/subtasks and clears 5S owners", () => {
    const ws = workspace();
    const { workspace: next, impact } = deleteRole(ws, "role-ops");
    expect(impact.found).toBe(true);
    expect(impact.roleAssignmentsRemoved).toBeGreaterThan(0);
    expect(impact.subtaskOwnersCleared).toBeGreaterThan(0);
    expect(impact.fiveSOwnersCleared).toBeGreaterThan(0);
    expect(next.planner.roles.some((r) => r.id === "role-ops")).toBe(false);
    expect(allTasks(next).every((task) => task.ownerRoleId !== "role-ops")).toBe(true);
    expect(validateWorkspace(next.planner, next.fiveS)).toEqual([]);
  });

  it("deleteSubtask unlinks 5S tasks sourced from it", () => {
    const ws = workspace();
    const { workspace: next, impact } = deleteSubtask(ws, "act-receive-stock", "sub-check-expiry");
    expect(impact.found).toBe(true);
    expect(impact.subtasksRemoved).toBe(1);
    expect(impact.fiveSTasksUnlinked).toBe(1);
    const task = allTasks(next).find((t) => t.id === "5s-sort-expired");
    expect(task?.sourceSubtaskId).toBeUndefined();
    expect(task?.sourceActivityId).toBe("act-receive-stock");
    expect(validateWorkspace(next.planner, next.fiveS)).toEqual([]);
  });

  it("deleting a missing entity is a no-op with found=false", () => {
    const ws = workspace();
    for (const result of [
      deleteLane(ws, "nope"),
      deleteActivity(ws, "nope"),
      deleteRole(ws, "nope"),
      deleteSubtask(ws, "act-pack-orders", "nope"),
    ]) {
      expect(result.impact.found).toBe(false);
      expect(result.workspace).toBe(ws);
    }
  });

  it("unlinkFiveSForRemovedSubtasks handles editor-draft subtask removal", () => {
    const ws = workspace();
    const { fiveS, unlinked } = unlinkFiveSForRemovedSubtasks(
      ws.fiveS,
      new Set(["sub-qc-photo", "sub-check-expiry"]),
    );
    expect(unlinked).toBe(2);
    expect(
      Object.values(fiveS)
        .flat()
        .every((task) => task.sourceSubtaskId === undefined),
    ).toBe(true);
  });

  it("deletions do not mutate the input workspace", () => {
    const ws = workspace();
    const before = structuredClone(ws);
    deleteLane(ws, "lane-operations");
    deleteRole(ws, "role-founder");
    expect(ws).toEqual(before);
  });
});
