import { describe, expect, it } from "vitest";
import { sanitizeFiveSState } from "../5sService";
import { FIVE_S_SECTION_KEYS } from "../five-s-types";
import { validateWorkspace } from "../integrity";
import { sanitizeState } from "../storage";
import sampleWorkspace from "./sample-workspace.json";

/**
 * The realistic sample workspace (docs/TECHNICAL_BASELINE.md) must load
 * losslessly through the same sanitizers used for storage and import,
 * and every cross-reference in it must resolve. This guards the fixture
 * against drifting away from the real data shape.
 */
describe("sample workspace fixture", () => {
  const planner = sanitizeState(sampleWorkspace.planner);
  const fiveS = sanitizeFiveSState(sampleWorkspace.fiveS);

  it("loads without dropping entities", () => {
    expect(planner.types).toHaveLength(sampleWorkspace.planner.types.length);
    expect(planner.roles).toHaveLength(sampleWorkspace.planner.roles.length);
    expect(planner.activities).toHaveLength(sampleWorkspace.planner.activities.length);
    const fixtureTasks = FIVE_S_SECTION_KEYS.reduce(
      (sum, key) => sum + sampleWorkspace.fiveS[key].length,
      0,
    );
    const loadedTasks = FIVE_S_SECTION_KEYS.reduce((sum, key) => sum + fiveS[key].length, 0);
    expect(loadedTasks).toBe(fixtureTasks);
  });

  it("has unique IDs across lanes, roles, activities, subtasks, and 5S tasks", () => {
    const ids = [
      ...planner.types.map((type) => type.id),
      ...planner.roles.map((role) => role.id),
      ...planner.activities.map((activity) => activity.id),
      ...planner.activities.flatMap((activity) => activity.subtasks.map((subtask) => subtask.id)),
      ...FIVE_S_SECTION_KEYS.flatMap((key) => fiveS[key].map((task) => task.id)),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("resolves every planner reference", () => {
    const laneIds = new Set(planner.types.map((type) => type.id));
    const roleIds = new Set(planner.roles.map((role) => role.id));
    const activityIds = new Set(planner.activities.map((activity) => activity.id));
    for (const activity of planner.activities) {
      expect(laneIds.has(activity.typeId)).toBe(true);
      for (const assignment of activity.roles) expect(roleIds.has(assignment.roleId)).toBe(true);
      for (const targetId of activity.flow) {
        expect(activityIds.has(targetId)).toBe(true);
        expect(targetId).not.toBe(activity.id);
      }
      expect(new Set(activity.flow).size).toBe(activity.flow.length);
      for (const subtask of activity.subtasks) {
        if (subtask.ownerRoleId) expect(roleIds.has(subtask.ownerRoleId)).toBe(true);
      }
    }
  });

  it("passes workspace integrity validation with zero issues", () => {
    expect(validateWorkspace(planner, fiveS)).toEqual([]);
  });

  it("resolves every 5S reference", () => {
    const roleIds = new Set(planner.roles.map((role) => role.id));
    const subtaskOwner = new Map(
      planner.activities.flatMap((activity) =>
        activity.subtasks.map((subtask) => [subtask.id, activity.id] as const),
      ),
    );
    for (const key of FIVE_S_SECTION_KEYS) {
      for (const task of fiveS[key]) {
        if (task.ownerRoleId) expect(roleIds.has(task.ownerRoleId)).toBe(true);
        if (task.sourceActivityId) {
          expect(planner.activities.some((a) => a.id === task.sourceActivityId)).toBe(true);
        }
        if (task.sourceSubtaskId) {
          expect(subtaskOwner.get(task.sourceSubtaskId)).toBe(task.sourceActivityId);
        }
      }
    }
  });
});
