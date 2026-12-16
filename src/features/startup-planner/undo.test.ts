import { describe, expect, it } from "vitest";
import { deleteActivity, deleteLane, deleteRole } from "./deletions";
import { createEmptyFiveSState, createFiveSTask } from "./5sService";
import type { Workspace } from "./integrity";
import { createUndoSnapshot, restoreUndoSnapshot } from "./undo";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";

function workspaceFixture(): Workspace {
  const planner = structuredClone(DEFAULT_STATE);
  const lane = planner.types[0];
  const otherLane = planner.types[1];
  const role = planner.roles[0];
  const first = createActivity({
    id: "a1",
    name: "Receive order",
    typeId: lane.id,
    roles: [{ roleId: role.id, responsibility: "accountable" }],
  });
  first.subtasks = [
    {
      id: "s1",
      title: "Check stock",
      ownerRoleId: role.id,
      status: "planned",
      expectedOutput: "",
      notes: "",
    },
  ];
  const second = createActivity({
    id: "a2",
    name: "Pack order",
    typeId: otherLane.id,
    roles: [{ roleId: role.id, responsibility: "responsible" }],
  });
  first.flow = [second.id];
  planner.activities = [first, second];
  const fiveS = createEmptyFiveSState();
  fiveS.sort = [
    createFiveSTask("Tidy intake", {
      ownerRoleId: role.id,
      sourceActivityId: first.id,
      sourceSubtaskId: "s1",
    }),
  ];
  return { planner, fiveS };
}

describe("undo snapshots (M6)", () => {
  it("restores the exact state after deleting an activity", () => {
    const workspace = workspaceFixture();
    const snapshot = createUndoSnapshot(workspace);
    const deleted = deleteActivity(workspace, "a1").workspace;
    expect(deleted.planner.activities).toHaveLength(1);
    expect(restoreUndoSnapshot(snapshot)).toEqual(workspace);
  });

  it("restores the exact state after deleting a lane", () => {
    const workspace = workspaceFixture();
    const snapshot = createUndoSnapshot(workspace);
    const deleted = deleteLane(workspace, workspace.planner.types[0].id).workspace;
    expect(deleted.planner.types).toHaveLength(workspace.planner.types.length - 1);
    expect(restoreUndoSnapshot(snapshot)).toEqual(workspace);
  });

  it("restores the exact state after deleting a role", () => {
    const workspace = workspaceFixture();
    const snapshot = createUndoSnapshot(workspace);
    const deleted = deleteRole(workspace, workspace.planner.roles[0].id).workspace;
    expect(deleted.fiveS.sort[0].ownerRoleId).toBeNull();
    expect(restoreUndoSnapshot(snapshot)).toEqual(workspace);
  });

  it("restores the exact state after deleting a 5S task", () => {
    const workspace = workspaceFixture();
    const snapshot = createUndoSnapshot(workspace);
    const deleted: Workspace = {
      planner: workspace.planner,
      fiveS: { ...workspace.fiveS, sort: [] },
    };
    expect(deleted.fiveS.sort).toHaveLength(0);
    expect(restoreUndoSnapshot(snapshot)).toEqual(workspace);
  });

  it("is isolated from later mutations in both directions", () => {
    const workspace = workspaceFixture();
    const snapshot = createUndoSnapshot(workspace);
    workspace.planner.activities[0].name = "Mutated after snapshot";
    workspace.fiveS.sort[0].title = "Mutated task";
    const restored = restoreUndoSnapshot(snapshot);
    expect(restored.planner.activities[0].name).toBe("Receive order");
    expect(restored.fiveS.sort[0].title).toBe("Tidy intake");
    restored.planner.activities[0].name = "Mutated restore";
    expect(restoreUndoSnapshot(snapshot).planner.activities[0].name).toBe("Receive order");
  });
});
