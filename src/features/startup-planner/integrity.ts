import { DEFAULT_LANE_COLOR } from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import { FIVE_S_SECTION_KEYS, type FiveSState, type FiveSTask } from "./five-s-types";
import { reportingCreatesCycle } from "./documentation";
import { dependencyCreatesCycle } from "./tasks";
import { milestoneDependencyCreatesCycle } from "./roadmap";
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
 * - Value-model references (M11): duplicate IDs re-IDed; an outcome
 *   whose product is gone (or a pillar whose outcome is gone) is
 *   dropped with its children and activity links cleaned; segment /
 *   KPI product references to missing entities clear to null / drop.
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
  | "five-s-source-subtask-mismatch"
  | "duplicate-product-id"
  | "duplicate-segment-id"
  | "duplicate-outcome-id"
  | "duplicate-product-pillar-id"
  | "duplicate-kpi-id"
  | "duplicate-objective-id"
  | "outcome-missing-product"
  | "outcome-missing-segment"
  | "pillar-missing-outcome"
  | "product-missing-segment"
  | "kpi-missing-product"
  | "activity-missing-outcome"
  | "activity-missing-product-pillar"
  | "duplicate-sop-id"
  | "duplicate-flow-step-id"
  | "activity-missing-product"
  | "activity-missing-sop"
  | "flow-step-missing-role"
  | "flow-step-missing-dependency"
  | "flow-step-self-dependency"
  | "role-missing-reports-to"
  | "role-reports-to-self"
  | "role-reporting-cycle"
  | "role-missing-kpi"
  | "role-missing-sop"
  | "duplicate-task-id"
  | "duplicate-execution-id"
  | "duplicate-routine-id"
  | "task-missing-role"
  | "task-missing-activity"
  | "task-missing-product"
  | "task-missing-dependency"
  | "task-self-dependency"
  | "task-dependency-cycle"
  | "execution-missing-activity"
  | "execution-missing-task"
  | "execution-missing-role"
  | "routine-missing-activity"
  | "routine-missing-role"
  | "settings-missing-my-role"
  | "duplicate-contact-id"
  | "contact-missing-role"
  | "contact-missing-activity"
  | "contact-missing-product"
  | "contact-missing-organization"
  | "contact-missing-company"
  | "contact-self-company"
  | "interaction-missing-task"
  | "interaction-missing-activity"
  | "task-missing-contact"
  | "execution-missing-contact"
  | "duplicate-improvement-id"
  | "improvement-missing-activity"
  | "improvement-missing-execution"
  | "improvement-missing-owner"
  | "duplicate-audit-event-id"
  | "duplicate-snapshot-id"
  | "duplicate-initiative-id"
  | "duplicate-milestone-id"
  | "duplicate-expected-outcome-id"
  | "initiative-missing-objective"
  | "initiative-missing-pillar"
  | "initiative-missing-product"
  | "initiative-missing-activity"
  | "initiative-missing-improvement"
  | "milestone-missing-initiative"
  | "milestone-missing-activity"
  | "milestone-missing-improvement"
  | "milestone-missing-dependency"
  | "milestone-self-dependency"
  | "milestone-dependency-cycle"
  | "outcome-missing-initiative"
  | "outcome-missing-milestone"
  | "outcome-missing-activity"
  | "task-missing-roadmap-item"
  | "duplicate-calendar-event-id"
  | "calendar-event-missing-activity"
  | "calendar-event-missing-role"
  | "calendar-event-missing-contact"
  | "calendar-event-missing-product"
  | "calendar-event-missing-milestone"
  | "sop-missing-owner";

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

  // Value model (M11).
  for (const id of duplicateIds(planner.products.map((product) => product.id))) {
    push("duplicate-product-id", id);
  }
  for (const id of duplicateIds(planner.customerSegments.map((segment) => segment.id))) {
    push("duplicate-segment-id", id);
  }
  for (const id of duplicateIds(planner.customerOutcomes.map((outcome) => outcome.id))) {
    push("duplicate-outcome-id", id);
  }
  for (const id of duplicateIds(planner.productPillars.map((pillar) => pillar.id))) {
    push("duplicate-product-pillar-id", id);
  }
  for (const id of duplicateIds(planner.kpis.map((kpi) => kpi.id))) push("duplicate-kpi-id", id);
  for (const id of duplicateIds(planner.profile.objectives.map((objective) => objective.id))) {
    push("duplicate-objective-id", id);
  }
  const productIds = new Set(planner.products.map((product) => product.id));
  const segmentIds = new Set(planner.customerSegments.map((segment) => segment.id));
  const outcomeIds = new Set(planner.customerOutcomes.map((outcome) => outcome.id));
  const pillarIds = new Set(planner.productPillars.map((pillar) => pillar.id));
  for (const product of planner.products) {
    for (const segmentId of product.segmentIds) {
      if (!segmentIds.has(segmentId)) push("product-missing-segment", product.id, segmentId);
    }
  }
  for (const outcome of planner.customerOutcomes) {
    if (!productIds.has(outcome.productId)) {
      push("outcome-missing-product", outcome.id, outcome.productId);
    }
    if (outcome.segmentId && !segmentIds.has(outcome.segmentId)) {
      push("outcome-missing-segment", outcome.id, outcome.segmentId);
    }
  }
  for (const pillar of planner.productPillars) {
    if (!outcomeIds.has(pillar.outcomeId)) {
      push("pillar-missing-outcome", pillar.id, pillar.outcomeId);
    }
  }
  for (const kpi of planner.kpis) {
    if (kpi.productId && !productIds.has(kpi.productId)) {
      push("kpi-missing-product", kpi.id, kpi.productId);
    }
  }
  for (const activity of planner.activities) {
    for (const outcomeId of activity.customerOutcomeIds) {
      if (!outcomeIds.has(outcomeId)) push("activity-missing-outcome", activity.id, outcomeId);
    }
    for (const pillarId of activity.productPillarIds) {
      if (!pillarIds.has(pillarId)) {
        push("activity-missing-product-pillar", activity.id, pillarId);
      }
    }
  }

  // Activity & role documentation (M13).
  for (const id of duplicateIds(planner.sops.map((sop) => sop.id))) {
    push("duplicate-sop-id", id);
  }
  for (const id of duplicateIds(
    planner.activities.flatMap((activity) => activity.flowSteps.map((step) => step.id)),
  )) {
    push("duplicate-flow-step-id", id);
  }
  const sopIds = new Set(planner.sops.map((sop) => sop.id));
  const kpiIds = new Set(planner.kpis.map((kpi) => kpi.id));
  for (const activity of planner.activities) {
    for (const productId of activity.productIds) {
      if (!productIds.has(productId)) push("activity-missing-product", activity.id, productId);
    }
    for (const sopId of activity.sopIds) {
      if (!sopIds.has(sopId)) push("activity-missing-sop", activity.id, sopId);
    }
    for (const step of activity.flowSteps) {
      if (step.roleId && !roleIds.has(step.roleId)) {
        push("flow-step-missing-role", step.id, step.roleId);
      }
      for (const dependencyId of step.dependencyActivityIds) {
        if (dependencyId === activity.id) {
          push("flow-step-self-dependency", step.id, dependencyId);
        } else if (!activityIds.has(dependencyId)) {
          push("flow-step-missing-dependency", step.id, dependencyId);
        }
      }
    }
  }
  for (const role of planner.roles) {
    if (role.reportsToRoleId === role.id) push("role-reports-to-self", role.id, role.id);
    else if (role.reportsToRoleId && !roleIds.has(role.reportsToRoleId)) {
      push("role-missing-reports-to", role.id, role.reportsToRoleId);
    } else if (reportingCreatesCycle(planner, role.id, role.reportsToRoleId)) {
      push("role-reporting-cycle", role.id, role.reportsToRoleId ?? undefined);
    }
    for (const kpiId of role.kpiIds) {
      if (!kpiIds.has(kpiId)) push("role-missing-kpi", role.id, kpiId);
    }
    for (const sopId of role.sopIds) {
      if (!sopIds.has(sopId)) push("role-missing-sop", role.id, sopId);
    }
  }

  // Operational tasks, executions, routines (M14). Contact (M15) and
  // roadmap-item (M18) IDs are opaque until those modules land.
  for (const id of duplicateIds(planner.tasks.map((task) => task.id))) {
    push("duplicate-task-id", id);
  }
  for (const id of duplicateIds(planner.executions.map((record) => record.id))) {
    push("duplicate-execution-id", id);
  }
  for (const id of duplicateIds(planner.routines.map((routine) => routine.id))) {
    push("duplicate-routine-id", id);
  }
  const taskIds = new Set(planner.tasks.map((task) => task.id));
  for (const task of planner.tasks) {
    if (task.assignedRoleId && !roleIds.has(task.assignedRoleId)) {
      push("task-missing-role", task.id, task.assignedRoleId);
    }
    if (task.activityId && !activityIds.has(task.activityId)) {
      push("task-missing-activity", task.id, task.activityId);
    }
    if (task.productId && !productIds.has(task.productId)) {
      push("task-missing-product", task.id, task.productId);
    }
    for (const dependencyId of task.dependencyTaskIds) {
      if (dependencyId === task.id) push("task-self-dependency", task.id, dependencyId);
      else if (!taskIds.has(dependencyId)) {
        push("task-missing-dependency", task.id, dependencyId);
      }
    }
    if (dependencyCreatesCycle(planner.tasks, task.id, task.dependencyTaskIds)) {
      push("task-dependency-cycle", task.id);
    }
  }
  for (const record of planner.executions) {
    if (record.activityId && !activityIds.has(record.activityId)) {
      push("execution-missing-activity", record.id, record.activityId);
    }
    if (record.taskId && !taskIds.has(record.taskId)) {
      push("execution-missing-task", record.id, record.taskId);
    }
    if (record.executorRoleId && !roleIds.has(record.executorRoleId)) {
      push("execution-missing-role", record.id, record.executorRoleId);
    }
    for (const handoff of record.handoffs) {
      if (handoff.toRoleId && !roleIds.has(handoff.toRoleId)) {
        push("execution-missing-role", record.id, handoff.toRoleId);
      }
    }
  }
  for (const routine of planner.routines) {
    if (routine.activityId && !activityIds.has(routine.activityId)) {
      push("routine-missing-activity", routine.id, routine.activityId);
    }
    if (routine.roleId && !roleIds.has(routine.roleId)) {
      push("routine-missing-role", routine.id, routine.roleId);
    }
  }
  if (planner.settings.myRoleId && !roleIds.has(planner.settings.myRoleId)) {
    push("settings-missing-my-role", undefined, planner.settings.myRoleId);
  }

  // Contacts & relationships (M15). Task/execution contact IDs,
  // stored opaquely in M14, are validated references now.
  for (const id of duplicateIds(planner.contacts.map((contact) => contact.id))) {
    push("duplicate-contact-id", id);
  }
  const contactIds = new Set(planner.contacts.map((contact) => contact.id));
  for (const contact of planner.contacts) {
    for (const roleId of contact.roleIds) {
      if (!roleIds.has(roleId)) push("contact-missing-role", contact.id, roleId);
    }
    for (const activityId of contact.activityIds) {
      if (!activityIds.has(activityId)) push("contact-missing-activity", contact.id, activityId);
    }
    for (const productId of contact.productIds) {
      if (!productIds.has(productId)) push("contact-missing-product", contact.id, productId);
    }
    if (contact.organizationContactId === contact.id) {
      push("contact-self-company", contact.id, contact.id);
    } else if (contact.organizationContactId && !contactIds.has(contact.organizationContactId)) {
      push("contact-missing-organization", contact.id, contact.organizationContactId);
    }
    for (const companyId of contact.relatedCompanyIds) {
      if (companyId === contact.id) push("contact-self-company", contact.id, companyId);
      else if (!contactIds.has(companyId)) {
        push("contact-missing-company", contact.id, companyId);
      }
    }
    for (const interaction of contact.interactions) {
      if (interaction.taskId && !taskIds.has(interaction.taskId)) {
        push("interaction-missing-task", interaction.id, interaction.taskId);
      }
      if (interaction.activityId && !activityIds.has(interaction.activityId)) {
        push("interaction-missing-activity", interaction.id, interaction.activityId);
      }
    }
  }
  for (const task of planner.tasks) {
    if (task.contactId && !contactIds.has(task.contactId)) {
      push("task-missing-contact", task.id, task.contactId);
    }
  }
  for (const record of planner.executions) {
    if (record.executorContactId && !contactIds.has(record.executorContactId)) {
      push("execution-missing-contact", record.id, record.executorContactId);
    }
  }

  // Improvement Actions (M16): dangling source/owner links clear,
  // the action and its snapshots are always kept.
  for (const id of duplicateIds(planner.improvements.map((action) => action.id))) {
    push("duplicate-improvement-id", id);
  }
  const executionIdSet = new Set(planner.executions.map((record) => record.id));
  for (const action of planner.improvements) {
    if (action.sourceActivityId && !activityIds.has(action.sourceActivityId)) {
      push("improvement-missing-activity", action.id, action.sourceActivityId);
    }
    if (action.sourceExecutionId && !executionIdSet.has(action.sourceExecutionId)) {
      push("improvement-missing-execution", action.id, action.sourceExecutionId);
    }
    if (action.ownerRoleId && !roleIds.has(action.ownerRoleId)) {
      push("improvement-missing-owner", action.id, action.ownerRoleId);
    }
  }

  // Live Roadmap (M18): links clear/drop, items themselves are kept.
  for (const id of duplicateIds(planner.roadmapInitiatives.map((item) => item.id))) {
    push("duplicate-initiative-id", id);
  }
  for (const id of duplicateIds(planner.roadmapMilestones.map((item) => item.id))) {
    push("duplicate-milestone-id", id);
  }
  for (const id of duplicateIds(planner.expectedOutcomes.map((item) => item.id))) {
    push("duplicate-expected-outcome-id", id);
  }
  const initiativeIds = new Set(planner.roadmapInitiatives.map((item) => item.id));
  const milestoneIds = new Set(planner.roadmapMilestones.map((item) => item.id));
  const objectiveIds = new Set(planner.profile.objectives.map((item) => item.id));
  const improvementIdSet = new Set(planner.improvements.map((item) => item.id));
  for (const initiative of planner.roadmapInitiatives) {
    for (const id of initiative.objectiveIds)
      if (!objectiveIds.has(id)) push("initiative-missing-objective", initiative.id, id);
    for (const id of initiative.productPillarIds)
      if (!pillarIds.has(id)) push("initiative-missing-pillar", initiative.id, id);
    for (const id of initiative.productIds)
      if (!productIds.has(id)) push("initiative-missing-product", initiative.id, id);
    for (const id of initiative.activityIds)
      if (!activityIds.has(id)) push("initiative-missing-activity", initiative.id, id);
    for (const id of initiative.improvementIds)
      if (!improvementIdSet.has(id)) push("initiative-missing-improvement", initiative.id, id);
  }
  for (const milestone of planner.roadmapMilestones) {
    if (milestone.initiativeId && !initiativeIds.has(milestone.initiativeId))
      push("milestone-missing-initiative", milestone.id, milestone.initiativeId);
    for (const id of milestone.activityIds)
      if (!activityIds.has(id)) push("milestone-missing-activity", milestone.id, id);
    for (const id of milestone.improvementIds)
      if (!improvementIdSet.has(id)) push("milestone-missing-improvement", milestone.id, id);
    for (const id of milestone.dependencyMilestoneIds) {
      if (id === milestone.id) push("milestone-self-dependency", milestone.id, id);
      else if (!milestoneIds.has(id)) push("milestone-missing-dependency", milestone.id, id);
    }
    if (milestoneDependencyCreatesCycle(planner, milestone.id, milestone.dependencyMilestoneIds))
      push("milestone-dependency-cycle", milestone.id);
  }
  for (const outcome of planner.expectedOutcomes) {
    if (outcome.initiativeId && !initiativeIds.has(outcome.initiativeId))
      push("outcome-missing-initiative", outcome.id, outcome.initiativeId);
    if (outcome.milestoneId && !milestoneIds.has(outcome.milestoneId))
      push("outcome-missing-milestone", outcome.id, outcome.milestoneId);
    for (const id of outcome.activityIds)
      if (!activityIds.has(id)) push("outcome-missing-activity", outcome.id, id);
  }
  for (const task of planner.tasks) {
    if (
      task.roadmapItemId &&
      !initiativeIds.has(task.roadmapItemId) &&
      !milestoneIds.has(task.roadmapItemId)
    )
      push("task-missing-roadmap-item", task.id, task.roadmapItemId);
  }

  // Unified Calendar (M19): standalone-event links clear, events kept.
  for (const id of duplicateIds(planner.calendarEvents.map((item) => item.id))) {
    push("duplicate-calendar-event-id", id);
  }
  for (const event of planner.calendarEvents) {
    for (const id of event.activityIds)
      if (!activityIds.has(id)) push("calendar-event-missing-activity", event.id, id);
    for (const id of event.roleIds)
      if (!roleIds.has(id)) push("calendar-event-missing-role", event.id, id);
    for (const id of event.contactIds)
      if (!contactIds.has(id)) push("calendar-event-missing-contact", event.id, id);
    for (const id of event.productIds)
      if (!productIds.has(id)) push("calendar-event-missing-product", event.id, id);
    if (event.roadmapMilestoneId && !milestoneIds.has(event.roadmapMilestoneId))
      push("calendar-event-missing-milestone", event.id, event.roadmapMilestoneId);
  }
  for (const sop of planner.sops) {
    if (sop.ownerRoleId && !roleIds.has(sop.ownerRoleId))
      push("sop-missing-owner", sop.id, sop.ownerRoleId);
  }

  // History (M17): only duplicate IDs are integrity issues. Audit
  // entity/activity references are historical and must NOT be
  // cleared when the entity is deleted; snapshot data is immutable
  // and repair never rewrites it.
  for (const id of duplicateIds(planner.auditEvents.map((event) => event.id))) {
    push("duplicate-audit-event-id", id);
  }
  for (const id of duplicateIds(planner.snapshots.map((snapshot) => snapshot.id))) {
    push("duplicate-snapshot-id", id);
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

  // Value model repair (M11): dedupe IDs, drop orphans with children.
  const products = dedupeIds(planner.products);
  const productIdSet = new Set(products.map((product) => product.id));
  const customerSegments = dedupeIds(planner.customerSegments);
  const segmentIdSet = new Set(customerSegments.map((segment) => segment.id));
  const repairedProducts = products.map((product) => ({
    ...product,
    segmentIds: [...new Set(product.segmentIds)].filter((id) => segmentIdSet.has(id)),
  }));
  const customerOutcomes = dedupeIds(planner.customerOutcomes)
    .filter((outcome) => productIdSet.has(outcome.productId))
    .map((outcome) => ({
      ...outcome,
      segmentId:
        outcome.segmentId && segmentIdSet.has(outcome.segmentId) ? outcome.segmentId : null,
    }));
  const outcomeIdSet = new Set(customerOutcomes.map((outcome) => outcome.id));
  const productPillars = dedupeIds(planner.productPillars).filter((pillar) =>
    outcomeIdSet.has(pillar.outcomeId),
  );
  const pillarIdSet = new Set(productPillars.map((pillar) => pillar.id));
  const kpis = dedupeIds(planner.kpis).map((kpi) => ({
    ...kpi,
    productId: kpi.productId && productIdSet.has(kpi.productId) ? kpi.productId : null,
  }));
  const profile = {
    ...planner.profile,
    objectives: dedupeIds(planner.profile.objectives),
  };
  // Documentation repair (M13): dedupe SOPs; role links cleaned below
  // once KPI/SOP sets exist; reporting cycles broken deterministically
  // by clearing the link that closes the cycle, in workspace order.
  const sops = dedupeIds(planner.sops).map((sop) => ({
    ...sop,
    ownerRoleId: sop.ownerRoleId && roleIds.has(sop.ownerRoleId) ? sop.ownerRoleId : null,
  }));
  const sopIdSet = new Set(sops.map((sop) => sop.id));
  const kpiIdSet = new Set(kpis.map((kpi) => kpi.id));
  const repairedRoles = roles.map((role) => ({
    ...role,
    reportsToRoleId:
      role.reportsToRoleId && role.reportsToRoleId !== role.id && roleIds.has(role.reportsToRoleId)
        ? role.reportsToRoleId
        : null,
    kpiIds: [...new Set(role.kpiIds)].filter((id) => kpiIdSet.has(id)),
    sopIds: [...new Set(role.sopIds)].filter((id) => sopIdSet.has(id)),
  }));
  for (const role of repairedRoles) {
    if (
      reportingCreatesCycle({ ...planner, roles: repairedRoles }, role.id, role.reportsToRoleId)
    ) {
      role.reportsToRoleId = null;
    }
  }

  const seenSubtaskIds = new Set<string>();
  const seenFlowStepIds = new Set<string>();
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
      customerOutcomeIds: [...new Set(activity.customerOutcomeIds)].filter((id) =>
        outcomeIdSet.has(id),
      ),
      productPillarIds: [...new Set(activity.productPillarIds)].filter((id) => pillarIdSet.has(id)),
      productIds: [...new Set(activity.productIds)].filter((id) => productIdSet.has(id)),
      sopIds: [...new Set(activity.sopIds)].filter((id) => sopIdSet.has(id)),
      flowSteps: activity.flowSteps.map((step) => {
        const withUniqueId = seenFlowStepIds.has(step.id) ? { ...step, id: uid() } : step;
        seenFlowStepIds.add(withUniqueId.id);
        return {
          ...withUniqueId,
          roleId:
            withUniqueId.roleId && roleIds.has(withUniqueId.roleId) ? withUniqueId.roleId : null,
          dependencyActivityIds: [...new Set(withUniqueId.dependencyActivityIds)].filter(
            (id) => id !== activity.id && activityIds.has(id),
          ),
        };
      }),
    };
  });

  // Contacts repair (M15): dangling role/activity/product/company
  // links clear or drop; contacts themselves are kept.
  const dedupedContacts = dedupeIds(planner.contacts);
  const contactIdSet = new Set(dedupedContacts.map((contact) => contact.id));
  const contacts = dedupedContacts.map((contact) => ({
    ...contact,
    roleIds: [...new Set(contact.roleIds)].filter((id) => roleIds.has(id)),
    activityIds: [...new Set(contact.activityIds)].filter((id) => activityIds.has(id)),
    productIds: [...new Set(contact.productIds)].filter((id) => productIdSet.has(id)),
    organizationContactId:
      contact.organizationContactId &&
      contact.organizationContactId !== contact.id &&
      contactIdSet.has(contact.organizationContactId)
        ? contact.organizationContactId
        : null,
    relatedCompanyIds: [...new Set(contact.relatedCompanyIds)].filter(
      (id) => id !== contact.id && contactIdSet.has(id),
    ),
    interactions: contact.interactions.map((interaction) => ({
      ...interaction,
      taskId:
        interaction.taskId && planner.tasks.some((task) => task.id === interaction.taskId)
          ? interaction.taskId
          : null,
      activityId:
        interaction.activityId && activityIds.has(interaction.activityId)
          ? interaction.activityId
          : null,
    })),
  }));

  // Tasks / executions / routines repair (M14): dangling links clear,
  // records themselves are kept (execution history survives activity
  // deletion via its name snapshot). Dependency cycles are broken
  // deterministically in workspace order, like reporting cycles.
  const dedupedTasks = dedupeIds(planner.tasks);
  const taskIdSet = new Set(dedupedTasks.map((task) => task.id));
  const tasks = dedupedTasks.map((task) => ({
    ...task,
    assignedRoleId:
      task.assignedRoleId && roleIds.has(task.assignedRoleId) ? task.assignedRoleId : null,
    activityId: task.activityId && activityIds.has(task.activityId) ? task.activityId : null,
    productId: task.productId && productIdSet.has(task.productId) ? task.productId : null,
    contactId: task.contactId && contactIdSet.has(task.contactId) ? task.contactId : null,
    dependencyTaskIds: [...new Set(task.dependencyTaskIds)].filter(
      (id) => id !== task.id && taskIdSet.has(id),
    ),
  }));
  for (const task of tasks) {
    task.dependencyTaskIds = task.dependencyTaskIds.filter(
      (dependencyId) =>
        !dependencyCreatesCycle(
          tasks.map((item) => (item.id === task.id ? { ...item, dependencyTaskIds: [] } : item)),
          task.id,
          [dependencyId],
        ),
    );
  }
  const executions = dedupeIds(planner.executions).map((record) => ({
    ...record,
    activityId: record.activityId && activityIds.has(record.activityId) ? record.activityId : null,
    taskId: record.taskId && taskIdSet.has(record.taskId) ? record.taskId : null,
    executorContactId:
      record.executorContactId && contactIdSet.has(record.executorContactId)
        ? record.executorContactId
        : null,
    executorRoleId:
      record.executorRoleId && roleIds.has(record.executorRoleId) ? record.executorRoleId : null,
    handoffs: record.handoffs.map((handoff) => ({
      ...handoff,
      toRoleId: handoff.toRoleId && roleIds.has(handoff.toRoleId) ? handoff.toRoleId : null,
    })),
  }));
  const routines = dedupeIds(planner.routines).map((routine) => ({
    ...routine,
    activityId:
      routine.activityId && activityIds.has(routine.activityId) ? routine.activityId : null,
    roleId: routine.roleId && roleIds.has(routine.roleId) ? routine.roleId : null,
  }));
  const improvements = dedupeIds(planner.improvements).map((action) => ({
    ...action,
    sourceActivityId:
      action.sourceActivityId && activityIds.has(action.sourceActivityId)
        ? action.sourceActivityId
        : null,
    sourceExecutionId:
      action.sourceExecutionId &&
      executions.some((record) => record.id === action.sourceExecutionId)
        ? action.sourceExecutionId
        : null,
    ownerRoleId: action.ownerRoleId && roleIds.has(action.ownerRoleId) ? action.ownerRoleId : null,
  }));
  // Roadmap repair (M18): dedupe, clear dangling links, break
  // dependency cycles deterministically in workspace order.
  const objectiveIdSet = new Set(profile.objectives.map((item) => item.id));
  const improvementIds = new Set(improvements.map((item) => item.id));
  const roadmapInitiatives = dedupeIds(planner.roadmapInitiatives).map((initiative) => ({
    ...initiative,
    objectiveIds: [...new Set(initiative.objectiveIds)].filter((id) => objectiveIdSet.has(id)),
    productPillarIds: [...new Set(initiative.productPillarIds)].filter((id) => pillarIdSet.has(id)),
    productIds: [...new Set(initiative.productIds)].filter((id) => productIdSet.has(id)),
    activityIds: [...new Set(initiative.activityIds)].filter((id) => activityIds.has(id)),
    improvementIds: [...new Set(initiative.improvementIds)].filter((id) => improvementIds.has(id)),
  }));
  const initiativeIdSet = new Set(roadmapInitiatives.map((item) => item.id));
  const dedupedMilestones = dedupeIds(planner.roadmapMilestones);
  const milestoneIdSet = new Set(dedupedMilestones.map((item) => item.id));
  const roadmapMilestones = dedupedMilestones.map((milestone) => ({
    ...milestone,
    initiativeId:
      milestone.initiativeId && initiativeIdSet.has(milestone.initiativeId)
        ? milestone.initiativeId
        : null,
    activityIds: [...new Set(milestone.activityIds)].filter((id) => activityIds.has(id)),
    improvementIds: [...new Set(milestone.improvementIds)].filter((id) => improvementIds.has(id)),
    dependencyMilestoneIds: [...new Set(milestone.dependencyMilestoneIds)].filter(
      (id) => id !== milestone.id && milestoneIdSet.has(id),
    ),
  }));
  for (const milestone of roadmapMilestones) {
    milestone.dependencyMilestoneIds = milestone.dependencyMilestoneIds.filter(
      (dependencyId) =>
        !milestoneDependencyCreatesCycle(
          {
            ...planner,
            roadmapMilestones: roadmapMilestones.map((item) =>
              item.id === milestone.id ? { ...item, dependencyMilestoneIds: [] } : item,
            ),
          },
          milestone.id,
          [dependencyId],
        ),
    );
  }
  const expectedOutcomes = dedupeIds(planner.expectedOutcomes).map((outcome) => ({
    ...outcome,
    initiativeId:
      outcome.initiativeId && initiativeIdSet.has(outcome.initiativeId)
        ? outcome.initiativeId
        : null,
    milestoneId:
      outcome.milestoneId && milestoneIdSet.has(outcome.milestoneId) ? outcome.milestoneId : null,
    activityIds: [...new Set(outcome.activityIds)].filter((id) => activityIds.has(id)),
  }));
  const repairedTasks = tasks.map((task) => ({
    ...task,
    roadmapItemId:
      task.roadmapItemId &&
      (initiativeIdSet.has(task.roadmapItemId) || milestoneIdSet.has(task.roadmapItemId))
        ? task.roadmapItemId
        : null,
  }));
  const calendarEvents = dedupeIds(planner.calendarEvents).map((event) => ({
    ...event,
    activityIds: [...new Set(event.activityIds)].filter((id) => activityIds.has(id)),
    roleIds: [...new Set(event.roleIds)].filter((id) => roleIds.has(id)),
    contactIds: [...new Set(event.contactIds)].filter((id) => contactIdSet.has(id)),
    productIds: [...new Set(event.productIds)].filter((id) => productIdSet.has(id)),
    roadmapMilestoneId:
      event.roadmapMilestoneId && milestoneIdSet.has(event.roadmapMilestoneId)
        ? event.roadmapMilestoneId
        : null,
  }));
  const settings = {
    ...planner.settings,
    myRoleId:
      planner.settings.myRoleId && roleIds.has(planner.settings.myRoleId)
        ? planner.settings.myRoleId
        : null,
  };

  const repairedPlanner: AppState = {
    types: repairedTypes,
    roles: repairedRoles,
    pillars: [...new Set(planner.pillars)],
    activities,
    settings,
    profile,
    products: repairedProducts,
    customerSegments,
    customerOutcomes,
    productPillars,
    kpis,
    sops,
    tasks: repairedTasks,
    executions,
    routines,
    contacts,
    improvements,
    auditEvents: dedupeIds(planner.auditEvents),
    snapshots: dedupeIds(planner.snapshots),
    roadmapInitiatives,
    roadmapMilestones,
    expectedOutcomes,
    calendarEvents,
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
