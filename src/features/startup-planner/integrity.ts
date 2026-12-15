import { DEFAULT_LANE_COLOR } from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import { FIVE_S_SECTION_KEYS, type FiveSState, type FiveSTask } from "./five-s-types";
import { uid } from "./helpers";
import type { Activity, AppState } from "./types";

/**
 * Referential-integrity validation and repair for the workspace
 * (planner + 5S board). Pure domain logic, independent of React and
 * storage: applied on load and import so dangling references never
 * reach the UI, and usable standalone to audit a workspace.
 *
 * Repair policy (deterministic, data-preserving):
 * - Duplicate IDs: first occurrence keeps the ID (references resolve to
 *   it); later duplicates get a fresh ID instead of being dropped.
 * - Activity in a missing lane: moved to the first lane; if there are
 *   no lanes at all, a "Recovered lane" is created so activities stay
 *   visible instead of pointing nowhere.
 * - Assignments/owners pointing at missing roles: assignment dropped,
 *   owner cleared to null (unassigned).
 * - Flow links that are self-referencing, duplicated, or point at a
 *   missing activity: dropped.
 * - 5S source references to missing activities/subtasks: unlinked
 *   (task kept). A source subtask without a source activity is
 *   re-linked to the subtask's activity when it exists.
 */

export type IntegrityIssueCode =
  | "duplicate-lane-id"
  | "duplicate-role-id"
  | "duplicate-activity-id"
  | "duplicate-subtask-id"
  | "duplicate-five-s-task-id"
  | "duplicate-pillar"
  | "activity-missing-lane"
  | "activity-no-lanes"
  | "assignment-missing-role"
  | "duplicate-role-assignment"
  | "flow-self-link"
  | "flow-duplicate-link"
  | "flow-missing-target"
  | "subtask-missing-owner"
  | "five-s-missing-owner"
  | "five-s-missing-source-activity"
  | "five-s-missing-source-subtask"
  | "five-s-source-subtask-mismatch";

export interface IntegrityIssue {
  code: IntegrityIssueCode;
  /** ID of the entity carrying the broken reference, when applicable. */
  entityId?: string;
  /** The referenced ID that does not resolve, when applicable. */
  referenceId?: string;
}

export interface Workspace {
  planner: AppState;
  fiveS: FiveSState;
}

function duplicateIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) duplicates.push(id);
    else seen.add(id);
  }
  return duplicates;
}

/** Report every broken reference in the workspace; never mutates. */
export function validateWorkspace(planner: AppState, fiveS?: FiveSState): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const push = (code: IntegrityIssueCode, entityId?: string, referenceId?: string) =>
    issues.push({ code, entityId, referenceId });

  for (const id of duplicateIds(planner.types.map((type) => type.id))) {
    push("duplicate-lane-id", id);
  }
  for (const id of duplicateIds(planner.roles.map((role) => role.id))) {
    push("duplicate-role-id", id);
  }
  for (const id of duplicateIds(planner.activities.map((activity) => activity.id))) {
    push("duplicate-activity-id", id);
  }
  for (const id of duplicateIds(
    planner.activities.flatMap((activity) => activity.subtasks.map((subtask) => subtask.id)),
  )) {
    push("duplicate-subtask-id", id);
  }
  for (const pillar of duplicateIds(planner.pillars)) push("duplicate-pillar", pillar);

  const laneIds = new Set(planner.types.map((type) => type.id));
  const roleIds = new Set(planner.roles.map((role) => role.id));
  const activityIds = new Set(planner.activities.map((activity) => activity.id));
  const subtaskActivity = new Map<string, string>();
  for (const activity of planner.activities) {
    for (const subtask of activity.subtasks) {
      if (!subtaskActivity.has(subtask.id)) subtaskActivity.set(subtask.id, activity.id);
    }
  }

  for (const activity of planner.activities) {
    if (planner.types.length === 0) push("activity-no-lanes", activity.id, activity.typeId);
    else if (!laneIds.has(activity.typeId)) {
      push("activity-missing-lane", activity.id, activity.typeId);
    }

    const assignedRoles = new Set<string>();
    for (const assignment of activity.roles) {
      if (!roleIds.has(assignment.roleId)) {
        push("assignment-missing-role", activity.id, assignment.roleId);
      }
      if (assignedRoles.has(assignment.roleId)) {
        push("duplicate-role-assignment", activity.id, assignment.roleId);
      }
      assignedRoles.add(assignment.roleId);
    }

    const flowTargets = new Set<string>();
    for (const targetId of activity.flow) {
      if (targetId === activity.id) push("flow-self-link", activity.id, targetId);
      else if (!activityIds.has(targetId)) push("flow-missing-target", activity.id, targetId);
      if (flowTargets.has(targetId)) push("flow-duplicate-link", activity.id, targetId);
      flowTargets.add(targetId);
    }

    for (const subtask of activity.subtasks) {
      if (subtask.ownerRoleId && !roleIds.has(subtask.ownerRoleId)) {
        push("subtask-missing-owner", subtask.id, subtask.ownerRoleId);
      }
    }
  }

  if (fiveS) {
    const tasks = FIVE_S_SECTION_KEYS.flatMap((key) => fiveS[key]);
    for (const id of duplicateIds(tasks.map((task) => task.id))) {
      push("duplicate-five-s-task-id", id);
    }
    for (const task of tasks) {
      if (task.ownerRoleId && !roleIds.has(task.ownerRoleId)) {
        push("five-s-missing-owner", task.id, task.ownerRoleId);
      }
      if (task.sourceActivityId && !activityIds.has(task.sourceActivityId)) {
        push("five-s-missing-source-activity", task.id, task.sourceActivityId);
      }
      if (task.sourceSubtaskId) {
        const ownerActivityId = subtaskActivity.get(task.sourceSubtaskId);
        if (!ownerActivityId) {
          push("five-s-missing-source-subtask", task.id, task.sourceSubtaskId);
        } else if (task.sourceActivityId && ownerActivityId !== task.sourceActivityId) {
          push("five-s-source-subtask-mismatch", task.id, task.sourceSubtaskId);
        }
      }
    }
  }

  return issues;
}

/** Fresh IDs for later duplicates; the first occurrence keeps its ID. */
function dedupeIds<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.map((item) => {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      return item;
    }
    const replacement = { ...item, id: uid() };
    seen.add(replacement.id);
    return replacement;
  });
}

export interface RepairResult {
  planner: AppState;
  fiveS?: FiveSState;
  /** Issues found in the input (all of them repaired in the output). */
  issues: IntegrityIssue[];
}

/**
 * Repair every issue `validateWorkspace` reports. Input is not mutated.
 * Pass `fiveS` to also repair cross-references from the 5S board into
 * the planner; without it, 5S references are left untouched.
 */
export function repairWorkspace(planner: AppState, fiveS?: FiveSState): RepairResult {
  const issues = validateWorkspace(planner, fiveS);

  const types = dedupeIds(planner.types);
  const roles = dedupeIds(planner.roles);
  const roleIds = new Set(roles.map((role) => role.id));

  // Activities first (dedupe IDs), then lanes: flow targets and 5S
  // sources resolve against the kept first occurrence of each ID.
  const dedupedActivities = dedupeIds(planner.activities);
  const activityIds = new Set(dedupedActivities.map((activity) => activity.id));

  let repairedTypes = types;
  if (repairedTypes.length === 0 && dedupedActivities.length > 0) {
    repairedTypes = [
      { id: uid(), name: STRINGS.deletionImpact.recoveredLaneName, color: DEFAULT_LANE_COLOR },
    ];
  }
  const laneIds = new Set(repairedTypes.map((type) => type.id));
  const fallbackLaneId = repairedTypes[0]?.id ?? "";

  const seenSubtaskIds = new Set<string>();
  const activities: Activity[] = dedupedActivities.map((activity) => {
    const assignedRoles = new Set<string>();
    const assignments = activity.roles.filter((assignment) => {
      if (!roleIds.has(assignment.roleId) || assignedRoles.has(assignment.roleId)) return false;
      assignedRoles.add(assignment.roleId);
      return true;
    });

    const flow = [...new Set(activity.flow)].filter(
      (targetId) => targetId !== activity.id && activityIds.has(targetId),
    );

    const subtasks = activity.subtasks.map((subtask) => {
      const withUniqueId = seenSubtaskIds.has(subtask.id) ? { ...subtask, id: uid() } : subtask;
      seenSubtaskIds.add(withUniqueId.id);
      return {
        ...withUniqueId,
        ownerRoleId:
          withUniqueId.ownerRoleId && roleIds.has(withUniqueId.ownerRoleId)
            ? withUniqueId.ownerRoleId
            : null,
      };
    });

    return {
      ...activity,
      typeId: laneIds.has(activity.typeId) ? activity.typeId : fallbackLaneId,
      roles: assignments,
      flow,
      subtasks,
    };
  });

  const repairedPlanner: AppState = {
    types: repairedTypes,
    roles,
    pillars: [...new Set(planner.pillars)],
    activities,
    settings: planner.settings,
  };

  if (!fiveS) return { planner: repairedPlanner, issues };

  const subtaskActivity = new Map<string, string>();
  for (const activity of activities) {
    for (const subtask of activity.subtasks) subtaskActivity.set(subtask.id, activity.id);
  }

  const seenTaskIds = new Set<string>();
  const repairedFiveS = FIVE_S_SECTION_KEYS.reduce<FiveSState>((accumulator, key) => {
    accumulator[key] = fiveS[key].map((task): FiveSTask => {
      const withUniqueId = seenTaskIds.has(task.id) ? { ...task, id: uid() } : task;
      seenTaskIds.add(withUniqueId.id);

      let { sourceActivityId, sourceSubtaskId } = withUniqueId;
      if (sourceActivityId && !activityIds.has(sourceActivityId)) {
        sourceActivityId = undefined;
        sourceSubtaskId = undefined;
      }
      if (sourceSubtaskId) {
        const ownerActivityId = subtaskActivity.get(sourceSubtaskId);
        if (!ownerActivityId) {
          sourceSubtaskId = undefined;
        } else if (!sourceActivityId) {
          sourceActivityId = ownerActivityId;
        } else if (ownerActivityId !== sourceActivityId) {
          sourceSubtaskId = undefined;
        }
      }

      return {
        ...withUniqueId,
        ownerRoleId:
          withUniqueId.ownerRoleId && roleIds.has(withUniqueId.ownerRoleId)
            ? withUniqueId.ownerRoleId
            : null,
        sourceActivityId,
        sourceSubtaskId,
      };
    });
    return accumulator;
  }, {} as FiveSState);

  return { planner: repairedPlanner, fiveS: repairedFiveS, issues };
}
