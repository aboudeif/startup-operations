import { FIVE_S_SECTION_KEYS, type FiveSState } from "./five-s-types";
import { preserveImprovementsAfterActivityDeletion } from "./improvements";
import type { Workspace } from "./integrity";

/**
 * Centralized deletion operations for the workspace (planner + 5S).
 *
 * Every delete goes through here so all relations are cleaned in one
 * place — flow links, RACI assignments, subtask owners, and 5S
 * owner/source references — instead of each component remembering a
 * subset. Operations are pure: they return the next workspace plus an
 * impact report the UI uses to warn the user *before* confirming
 * (run the same function to preview, then apply its result).
 *
 * 5S tasks linked to deleted planner entities are kept and unlinked,
 * never deleted: removing a lane/activity/role must not destroy the
 * user's improvement tasks.
 */

export interface DeletionImpact {
  found: boolean;
  activitiesRemoved: number;
  subtasksRemoved: number;
  flowLinksRemoved: number;
  roleAssignmentsRemoved: number;
  subtaskOwnersCleared: number;
  /** 5S tasks whose source activity/subtask link was cleared. */
  fiveSTasksUnlinked: number;
  /** 5S tasks whose owner role was cleared to unassigned. */
  fiveSOwnersCleared: number;
  /** Activity/role links to a deleted SOP that were removed (M13). */
  sopLinksRemoved: number;
  /** Tasks unlinked from a deleted activity/role/product (M14). */
  tasksUnlinked: number;
  /** Execution records unlinked (history kept via snapshot, M14). */
  executionsUnlinked: number;
  /** Routines unlinked from a deleted activity/role (M14). */
  routinesUnlinked: number;
  /** Dependency links removed by deleting a task (M14). */
  dependencyLinksRemoved: number;
  /** Contacts unlinked from a deleted role/activity (M15). */
  contactsUnlinked: number;
  /** Improvement Actions unlinked but kept with history (M16). */
  improvementsUnlinked: number;
  /** Improvement Actions whose owner role was cleared (M16). */
  improvementsOwnersCleared: number;
}

export interface DeletionResult {
  workspace: Workspace;
  impact: DeletionImpact;
}

const emptyImpact = (): DeletionImpact => ({
  found: false,
  activitiesRemoved: 0,
  subtasksRemoved: 0,
  flowLinksRemoved: 0,
  roleAssignmentsRemoved: 0,
  subtaskOwnersCleared: 0,
  fiveSTasksUnlinked: 0,
  fiveSOwnersCleared: 0,
  sopLinksRemoved: 0,
  tasksUnlinked: 0,
  executionsUnlinked: 0,
  routinesUnlinked: 0,
  dependencyLinksRemoved: 0,
  contactsUnlinked: 0,
  improvementsUnlinked: 0,
  improvementsOwnersCleared: 0,
});

function mapFiveSTasks(
  fiveS: FiveSState,
  map: (task: FiveSState["sort"][number]) => FiveSState["sort"][number],
): FiveSState {
  return FIVE_S_SECTION_KEYS.reduce<FiveSState>((accumulator, key) => {
    accumulator[key] = fiveS[key].map(map);
    return accumulator;
  }, {} as FiveSState);
}

/** Unlink 5S tasks sourced from any of the removed activities/subtasks. */
function unlinkFiveSSources(
  fiveS: FiveSState,
  removedActivityIds: Set<string>,
  removedSubtaskIds: Set<string>,
  impact: DeletionImpact,
): FiveSState {
  if (removedActivityIds.size === 0 && removedSubtaskIds.size === 0) return fiveS;
  return mapFiveSTasks(fiveS, (task) => {
    const activityGone =
      task.sourceActivityId !== undefined && removedActivityIds.has(task.sourceActivityId);
    const subtaskGone =
      task.sourceSubtaskId !== undefined && removedSubtaskIds.has(task.sourceSubtaskId);
    if (!activityGone && !subtaskGone) return task;
    impact.fiveSTasksUnlinked += 1;
    return {
      ...task,
      sourceActivityId: activityGone ? undefined : task.sourceActivityId,
      sourceSubtaskId: activityGone || subtaskGone ? undefined : task.sourceSubtaskId,
    };
  });
}

/**
 * Remove activities by ID, cleaning flow links from survivors and
 * unlinking 5S tasks sourced from them or their subtasks.
 */
function removeActivities(workspace: Workspace, removedIds: Set<string>): DeletionResult {
  const impact = emptyImpact();
  const removed = workspace.planner.activities.filter((activity) => removedIds.has(activity.id));
  impact.found = removed.length > 0;
  if (!impact.found) return { workspace, impact };

  impact.activitiesRemoved = removed.length;
  const removedSubtaskIds = new Set(
    removed.flatMap((activity) => activity.subtasks.map((subtask) => subtask.id)),
  );
  impact.subtasksRemoved = removedSubtaskIds.size;

  const activities = workspace.planner.activities
    .filter((activity) => !removedIds.has(activity.id))
    .map((activity) => {
      const flow = activity.flow.filter((targetId) => !removedIds.has(targetId));
      impact.flowLinksRemoved += activity.flow.length - flow.length;
      const flowSteps = activity.flowSteps.map((step) => {
        const dependencyActivityIds = step.dependencyActivityIds.filter(
          (targetId) => !removedIds.has(targetId),
        );
        impact.flowLinksRemoved += step.dependencyActivityIds.length - dependencyActivityIds.length;
        return dependencyActivityIds.length === step.dependencyActivityIds.length
          ? step
          : { ...step, dependencyActivityIds };
      });
      return { ...activity, flow, flowSteps };
    });

  // M14: tasks/routines unlink and survive; execution history keeps
  // its activity name snapshot so past runs stay readable.
  const tasks = workspace.planner.tasks.map((task) => {
    if (!task.activityId || !removedIds.has(task.activityId)) return task;
    impact.tasksUnlinked += 1;
    return { ...task, activityId: null };
  });
  const executions = workspace.planner.executions.map((record) => {
    if (!record.activityId || !removedIds.has(record.activityId)) return record;
    impact.executionsUnlinked += 1;
    return { ...record, activityId: null };
  });
  const routines = workspace.planner.routines.map((routine) => {
    if (!routine.activityId || !removedIds.has(routine.activityId)) return routine;
    impact.routinesUnlinked += 1;
    return { ...routine, activityId: null };
  });

  const contacts = workspace.planner.contacts.map((contact) => {
    const activityIds = contact.activityIds.filter((id) => !removedIds.has(id));
    const interactions = contact.interactions.map((interaction) =>
      interaction.activityId && removedIds.has(interaction.activityId)
        ? { ...interaction, activityId: null }
        : interaction,
    );
    if (
      activityIds.length === contact.activityIds.length &&
      interactions.every((item, index) => item === contact.interactions[index])
    ) {
      return contact;
    }
    impact.contactsUnlinked += 1;
    return { ...contact, activityIds, interactions };
  });

  // M16: improvement history survives activity deletion — actions
  // keep their snapshots and lose only the live source link.
  const preserved = preserveImprovementsAfterActivityDeletion(
    workspace.planner.improvements,
    removedIds,
    new Map(removed.map((activity) => [activity.id, activity.name])),
  );
  impact.improvementsUnlinked += preserved.unlinked;

  return {
    workspace: {
      planner: {
        ...workspace.planner,
        activities,
        tasks,
        executions,
        routines,
        contacts,
        improvements: preserved.improvements,
      },
      fiveS: unlinkFiveSSources(workspace.fiveS, removedIds, removedSubtaskIds, impact),
    },
    impact,
  };
}

/** Delete a lane and every activity in it, cleaning all relations. */
export function deleteLane(workspace: Workspace, laneId: string): DeletionResult {
  if (!workspace.planner.types.some((type) => type.id === laneId)) {
    return { workspace, impact: emptyImpact() };
  }
  const removedIds = new Set(
    workspace.planner.activities
      .filter((activity) => activity.typeId === laneId)
      .map((activity) => activity.id),
  );
  const result = removeActivities(workspace, removedIds);
  return {
    workspace: {
      ...result.workspace,
      planner: {
        ...result.workspace.planner,
        types: workspace.planner.types.filter((type) => type.id !== laneId),
      },
    },
    impact: { ...result.impact, found: true },
  };
}

/** Delete one activity, cleaning flow links and 5S source references. */
export function deleteActivity(workspace: Workspace, activityId: string): DeletionResult {
  return removeActivities(workspace, new Set([activityId]));
}

/**
 * Delete a role: unassign it from activities and subtasks, and clear
 * it as owner of 5S tasks (tasks become unassigned, not deleted).
 */
export function deleteRole(workspace: Workspace, roleId: string): DeletionResult {
  const impact = emptyImpact();
  if (!workspace.planner.roles.some((role) => role.id === roleId)) {
    return { workspace, impact };
  }
  impact.found = true;

  const activities = workspace.planner.activities.map((activity) => {
    const roles = activity.roles.filter((assignment) => assignment.roleId !== roleId);
    impact.roleAssignmentsRemoved += activity.roles.length - roles.length;
    const subtasks = activity.subtasks.map((subtask) => {
      if (subtask.ownerRoleId !== roleId) return subtask;
      impact.subtaskOwnersCleared += 1;
      return { ...subtask, ownerRoleId: null };
    });
    const flowSteps = activity.flowSteps.map((step) =>
      step.roleId === roleId ? { ...step, roleId: null } : step,
    );
    return { ...activity, roles, subtasks, flowSteps };
  });

  const fiveS = mapFiveSTasks(workspace.fiveS, (task) => {
    if (task.ownerRoleId !== roleId) return task;
    impact.fiveSOwnersCleared += 1;
    return { ...task, ownerRoleId: null };
  });

  // M14: task assignments, execution executors/handoffs, routine
  // owners, and the My Tasks role clear instead of dangling.
  const tasks = workspace.planner.tasks.map((task) => {
    if (task.assignedRoleId !== roleId) return task;
    impact.tasksUnlinked += 1;
    return { ...task, assignedRoleId: null };
  });
  const executions = workspace.planner.executions.map((record) => {
    const executorGone = record.executorRoleId === roleId;
    const handoffs = record.handoffs.map((handoff) =>
      handoff.toRoleId === roleId ? { ...handoff, toRoleId: null } : handoff,
    );
    if (!executorGone && handoffs.every((h, i) => h === record.handoffs[i])) return record;
    impact.executionsUnlinked += 1;
    return { ...record, executorRoleId: executorGone ? null : record.executorRoleId, handoffs };
  });
  const routines = workspace.planner.routines.map((routine) => {
    if (routine.roleId !== roleId) return routine;
    impact.routinesUnlinked += 1;
    return { ...routine, roleId: null };
  });

  return {
    workspace: {
      planner: {
        ...workspace.planner,
        roles: workspace.planner.roles
          .filter((role) => role.id !== roleId)
          .map((role) =>
            role.reportsToRoleId === roleId ? { ...role, reportsToRoleId: null } : role,
          ),
        activities,
        tasks,
        executions,
        routines,
        contacts: workspace.planner.contacts.map((contact) => {
          if (!contact.roleIds.includes(roleId)) return contact;
          impact.contactsUnlinked += 1;
          return { ...contact, roleIds: contact.roleIds.filter((id) => id !== roleId) };
        }),
        improvements: workspace.planner.improvements.map((action) => {
          if (action.ownerRoleId !== roleId) return action;
          impact.improvementsOwnersCleared += 1;
          return { ...action, ownerRoleId: null };
        }),
        settings: {
          ...workspace.planner.settings,
          myRoleId:
            workspace.planner.settings.myRoleId === roleId
              ? null
              : workspace.planner.settings.myRoleId,
        },
      },
      fiveS,
    },
    impact,
  };
}

/** Delete a subtask from its activity, unlinking 5S tasks sourced from it. */
export function deleteSubtask(
  workspace: Workspace,
  activityId: string,
  subtaskId: string,
): DeletionResult {
  const impact = emptyImpact();
  const activity = workspace.planner.activities.find((item) => item.id === activityId);
  if (!activity?.subtasks.some((subtask) => subtask.id === subtaskId)) {
    return { workspace, impact };
  }
  impact.found = true;
  impact.subtasksRemoved = 1;

  const activities = workspace.planner.activities.map((item) =>
    item.id === activityId
      ? { ...item, subtasks: item.subtasks.filter((subtask) => subtask.id !== subtaskId) }
      : item,
  );

  return {
    workspace: {
      planner: { ...workspace.planner, activities },
      fiveS: unlinkFiveSSources(workspace.fiveS, new Set(), new Set([subtaskId]), impact),
    },
    impact,
  };
}

/**
 * Unlink 5S tasks sourced from subtasks that no longer exist (e.g.
 * removed inside the activity editor draft, then saved). Returns the
 * next 5S state and how many tasks were unlinked.
 */
export function unlinkFiveSForRemovedSubtasks(
  fiveS: FiveSState,
  removedSubtaskIds: Set<string>,
): { fiveS: FiveSState; unlinked: number } {
  const impact = emptyImpact();
  const next = unlinkFiveSSources(fiveS, new Set(), removedSubtaskIds, impact);
  return { fiveS: next, unlinked: impact.fiveSTasksUnlinked };
}

/**
 * Delete an SOP record (M13): activities and roles keep existing and
 * simply lose the link — the procedure text is the only thing removed,
 * and the impact count says how many links pointed at it.
 */
export function deleteSop(workspace: Workspace, sopId: string): DeletionResult {
  const impact = emptyImpact();
  if (!workspace.planner.sops.some((sop) => sop.id === sopId)) {
    return { workspace, impact };
  }
  impact.found = true;
  const activities = workspace.planner.activities.map((activity) => {
    const sopIds = activity.sopIds.filter((id) => id !== sopId);
    impact.sopLinksRemoved += activity.sopIds.length - sopIds.length;
    return sopIds.length === activity.sopIds.length ? activity : { ...activity, sopIds };
  });
  const roles = workspace.planner.roles.map((role) => {
    const sopIds = role.sopIds.filter((id) => id !== sopId);
    impact.sopLinksRemoved += role.sopIds.length - sopIds.length;
    return sopIds.length === role.sopIds.length ? role : { ...role, sopIds };
  });
  return {
    workspace: {
      planner: {
        ...workspace.planner,
        sops: workspace.planner.sops.filter((sop) => sop.id !== sopId),
        activities,
        roles,
      },
      fiveS: workspace.fiveS,
    },
    impact,
  };
}

/**
 * Delete an operational task (M14): dependent tasks lose the
 * dependency link, executions keep their history unlinked.
 */
export function deleteTask(workspace: Workspace, taskId: string): DeletionResult {
  const impact = emptyImpact();
  if (!workspace.planner.tasks.some((task) => task.id === taskId)) {
    return { workspace, impact };
  }
  impact.found = true;
  const tasks = workspace.planner.tasks
    .filter((task) => task.id !== taskId)
    .map((task) => {
      const dependencyTaskIds = task.dependencyTaskIds.filter((id) => id !== taskId);
      impact.dependencyLinksRemoved += task.dependencyTaskIds.length - dependencyTaskIds.length;
      return dependencyTaskIds.length === task.dependencyTaskIds.length
        ? task
        : { ...task, dependencyTaskIds };
    });
  const executions = workspace.planner.executions.map((record) => {
    if (record.taskId !== taskId) return record;
    impact.executionsUnlinked += 1;
    return { ...record, taskId: null };
  });
  return {
    workspace: { planner: { ...workspace.planner, tasks, executions }, fiveS: workspace.fiveS },
    impact,
  };
}

/** Delete one execution record (M14); the activity definition stays. */
export function deleteExecution(workspace: Workspace, executionId: string): DeletionResult {
  const impact = emptyImpact();
  if (!workspace.planner.executions.some((record) => record.id === executionId)) {
    return { workspace, impact };
  }
  impact.found = true;
  // M16: improvements sourced from this execution keep their label
  // snapshot and lose only the live link.
  const improvements = workspace.planner.improvements.map((action) => {
    if (action.sourceExecutionId !== executionId) return action;
    impact.improvementsUnlinked += 1;
    return { ...action, sourceExecutionId: null };
  });
  return {
    workspace: {
      planner: {
        ...workspace.planner,
        executions: workspace.planner.executions.filter((record) => record.id !== executionId),
        improvements,
      },
      fiveS: workspace.fiveS,
    },
    impact,
  };
}

/** Delete one Improvement Action (M16); sources and 5S are untouched. */
export function deleteImprovement(workspace: Workspace, improvementId: string): DeletionResult {
  const impact = emptyImpact();
  if (!workspace.planner.improvements.some((action) => action.id === improvementId)) {
    return { workspace, impact };
  }
  impact.found = true;
  return {
    workspace: {
      planner: {
        ...workspace.planner,
        improvements: workspace.planner.improvements.filter(
          (action) => action.id !== improvementId,
        ),
      },
      fiveS: workspace.fiveS,
    },
    impact,
  };
}

/** Delete a routine (M14) with its checklist. */
export function deleteRoutine(workspace: Workspace, routineId: string): DeletionResult {
  const impact = emptyImpact();
  if (!workspace.planner.routines.some((routine) => routine.id === routineId)) {
    return { workspace, impact };
  }
  impact.found = true;
  return {
    workspace: {
      planner: {
        ...workspace.planner,
        routines: workspace.planner.routines.filter((routine) => routine.id !== routineId),
      },
      fiveS: workspace.fiveS,
    },
    impact,
  };
}

/**
 * Delete a contact (M15): its interaction history goes with it;
 * tasks/executions linked to it are kept but unlinked, other
 * contacts lose company links to it, and roles it held keep
 * existing (Role vs Contact separation).
 */
export function deleteContact(workspace: Workspace, contactId: string): DeletionResult {
  const impact = emptyImpact();
  if (!workspace.planner.contacts.some((contact) => contact.id === contactId)) {
    return { workspace, impact };
  }
  impact.found = true;
  const contacts = workspace.planner.contacts
    .filter((contact) => contact.id !== contactId)
    .map((contact) => {
      const organizationContactId =
        contact.organizationContactId === contactId ? null : contact.organizationContactId;
      const relatedCompanyIds = contact.relatedCompanyIds.filter((id) => id !== contactId);
      if (
        organizationContactId === contact.organizationContactId &&
        relatedCompanyIds.length === contact.relatedCompanyIds.length
      ) {
        return contact;
      }
      impact.contactsUnlinked += 1;
      return { ...contact, organizationContactId, relatedCompanyIds };
    });
  const tasks = workspace.planner.tasks.map((task) => {
    if (task.contactId !== contactId) return task;
    impact.tasksUnlinked += 1;
    return { ...task, contactId: null };
  });
  const executions = workspace.planner.executions.map((record) => {
    if (record.executorContactId !== contactId) return record;
    impact.executionsUnlinked += 1;
    return { ...record, executorContactId: null };
  });
  return {
    workspace: {
      planner: { ...workspace.planner, contacts, tasks, executions },
      fiveS: workspace.fiveS,
    },
    impact,
  };
}
