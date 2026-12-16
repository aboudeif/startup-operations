import {
  DEFAULT_ROADMAP_MEASUREMENT_RULE,
  ROADMAP_LIMITS,
  ROADMAP_PROGRESS_WEIGHTS,
  type RoadmapMeasurementRule,
  type RoadmapStatus,
} from "../../config/app-config";
import { uid } from "./helpers";
import { daysBetween } from "./tasks";
import type {
  AppState,
  AuditEvent,
  ExpectedOutcome,
  RoadmapInitiative,
  RoadmapMilestone,
} from "./types";

/**
 * Live Roadmap domain (M18, docs/ROADMAP_MODEL.md). Pure, React-free.
 *
 * Single source of truth: initiatives/milestones store only links
 * (objective/pillar/product/activity/improvement IDs; tasks link back
 * via task.roadmapItemId) plus their own plan (dates, measurement
 * rule). Progress and status are derived on every read from the
 * linked activities, tasks, improvement actions, executions and
 * expected outcomes — editing a task in Tasks moves the roadmap, and
 * nothing here can drift from the source records.
 */

export function createInitiative(now: string): RoadmapInitiative {
  return {
    id: uid(),
    title: "",
    description: "",
    objectiveIds: [],
    productPillarIds: [],
    productIds: [],
    activityIds: [],
    improvementIds: [],
    measurementRule: DEFAULT_ROADMAP_MEASUREMENT_RULE,
    manualProgress: ROADMAP_LIMITS.manualProgress.default,
    plannedStart: "",
    plannedEnd: "",
    actualStart: "",
    actualEnd: "",
    cancelled: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function createMilestone(initiativeId: string | null, now: string): RoadmapMilestone {
  return {
    id: uid(),
    initiativeId,
    title: "",
    description: "",
    activityIds: [],
    improvementIds: [],
    dependencyMilestoneIds: [],
    measurementRule: DEFAULT_ROADMAP_MEASUREMENT_RULE,
    manualProgress: ROADMAP_LIMITS.manualProgress.default,
    plannedStart: "",
    plannedEnd: "",
    actualStart: "",
    actualEnd: "",
    cancelled: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function createExpectedOutcome(
  initiativeId: string | null,
  milestoneId: string | null,
  now: string,
): ExpectedOutcome {
  return {
    id: uid(),
    initiativeId,
    milestoneId,
    title: "",
    description: "",
    metricName: "",
    unit: "",
    targetValue: 0,
    actualValue: 0,
    activityIds: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** The link set progress/status are derived from, for one roadmap item. */
export interface RoadmapScope {
  activityIds: string[];
  improvementIds: string[];
  /** Tasks whose roadmapItemId points at this item. */
  taskIds: string[];
  outcomeIds: string[];
}

export function initiativeScope(state: AppState, initiative: RoadmapInitiative): RoadmapScope {
  const milestoneIds = new Set(
    state.roadmapMilestones
      .filter((milestone) => milestone.initiativeId === initiative.id)
      .map((milestone) => milestone.id),
  );
  const activityIds = new Set(initiative.activityIds);
  const improvementIds = new Set(initiative.improvementIds);
  for (const milestone of state.roadmapMilestones) {
    if (!milestoneIds.has(milestone.id)) continue;
    for (const id of milestone.activityIds) activityIds.add(id);
    for (const id of milestone.improvementIds) improvementIds.add(id);
  }
  return {
    activityIds: [...activityIds],
    improvementIds: [...improvementIds],
    taskIds: state.tasks
      .filter(
        (task) =>
          task.roadmapItemId === initiative.id ||
          (task.roadmapItemId !== null && milestoneIds.has(task.roadmapItemId)),
      )
      .map((task) => task.id),
    outcomeIds: state.expectedOutcomes
      .filter(
        (outcome) =>
          outcome.initiativeId === initiative.id ||
          (outcome.milestoneId !== null && milestoneIds.has(outcome.milestoneId)),
      )
      .map((outcome) => outcome.id),
  };
}

export function milestoneScope(state: AppState, milestone: RoadmapMilestone): RoadmapScope {
  return {
    activityIds: milestone.activityIds,
    improvementIds: milestone.improvementIds,
    taskIds: state.tasks
      .filter((task) => task.roadmapItemId === milestone.id)
      .map((task) => task.id),
    outcomeIds: state.expectedOutcomes
      .filter((outcome) => outcome.milestoneId === milestone.id)
      .map((outcome) => outcome.id),
  };
}

/**
 * One activity's completion (0-100): subtask completion when subtasks
 * exist, else the success share of its execution records, else 0 —
 * an activity with no recorded work has no recorded progress.
 */
export function activityProgress(state: AppState, activityId: string): number {
  const activity = state.activities.find((item) => item.id === activityId);
  if (!activity) return 0;
  if (activity.subtasks.length > 0) {
    const done = activity.subtasks.filter((subtask) => subtask.status === "done").length;
    return (done / activity.subtasks.length) * 100;
  }
  const executions = state.executions.filter((record) => record.activityId === activityId);
  if (executions.length === 0) return 0;
  const success = executions.filter((record) => record.outcome === "success").length;
  return (success / executions.length) * 100;
}

/** Expected-outcome attainment (0-100, capped). */
export function outcomeProgress(outcome: ExpectedOutcome): number {
  if (outcome.targetValue <= 0) return outcome.actualValue > 0 ? 100 : 0;
  return Math.min(100, Math.max(0, (outcome.actualValue / outcome.targetValue) * 100));
}

export interface ProgressBreakdown {
  /** Component percentages; null when the component has no linked items. */
  tasks: number | null;
  activities: number | null;
  improvements: number | null;
  outcomes: number | null;
  counts: { tasks: number; activities: number; improvements: number; outcomes: number };
}

export function progressBreakdown(state: AppState, scope: RoadmapScope): ProgressBreakdown {
  const tasks = state.tasks.filter(
    (task) => scope.taskIds.includes(task.id) && task.status !== "cancelled",
  );
  const activities = scope.activityIds.filter((id) =>
    state.activities.some((activity) => activity.id === id),
  );
  const improvements = state.improvements.filter(
    (action) => scope.improvementIds.includes(action.id) && action.status !== "cancelled",
  );
  const outcomes = state.expectedOutcomes.filter((outcome) =>
    scope.outcomeIds.includes(outcome.id),
  );
  const ratio = (done: number, total: number) => (total === 0 ? null : (done / total) * 100);
  return {
    tasks: ratio(tasks.filter((task) => task.status === "done").length, tasks.length),
    activities:
      activities.length === 0
        ? null
        : activities.reduce((sum, id) => sum + activityProgress(state, id), 0) / activities.length,
    improvements: ratio(
      improvements.filter((action) => action.status === "done").length,
      improvements.length,
    ),
    outcomes:
      outcomes.length === 0
        ? null
        : outcomes.reduce((sum, outcome) => sum + outcomeProgress(outcome), 0) / outcomes.length,
    counts: {
      tasks: tasks.length,
      activities: activities.length,
      improvements: improvements.length,
      outcomes: outcomes.length,
    },
  };
}

/**
 * Progress (0-100) by the user-chosen measurement rule, or null when
 * the chosen source has nothing linked yet (shown as "—", never an
 * invented 0% claim about unlinked work). The weighted rule
 * renormalizes ROADMAP_PROGRESS_WEIGHTS over non-empty components.
 */
export function computeProgress(
  breakdown: ProgressBreakdown,
  rule: RoadmapMeasurementRule,
  manualProgress: number,
): number | null {
  if (rule === "manual") {
    return Math.min(
      ROADMAP_LIMITS.manualProgress.max,
      Math.max(ROADMAP_LIMITS.manualProgress.min, manualProgress),
    );
  }
  if (rule !== "weighted") return breakdown[rule];
  let weighted = 0;
  let totalWeight = 0;
  for (const key of Object.keys(
    ROADMAP_PROGRESS_WEIGHTS,
  ) as (keyof typeof ROADMAP_PROGRESS_WEIGHTS)[]) {
    const value = breakdown[key];
    if (value === null) continue;
    weighted += value * ROADMAP_PROGRESS_WEIGHTS[key];
    totalWeight += ROADMAP_PROGRESS_WEIGHTS[key];
  }
  return totalWeight === 0 ? null : weighted / totalWeight;
}

export interface RoadmapItemView {
  progress: number | null;
  breakdown: ProgressBreakdown;
  status: RoadmapStatus;
  /** Recorded actual dates, or derived from linked completions. */
  effectiveActualStart: string;
  effectiveActualEnd: string;
  /** plannedEnd -> effectiveActualEnd (or today while open); + = late. */
  varianceDays: number | null;
  blockedByTaskIds: string[];
  blockedByMilestoneIds: string[];
}

interface DatedItem {
  plannedStart: string;
  plannedEnd: string;
  actualStart: string;
  actualEnd: string;
  cancelled: boolean;
  measurementRule: RoadmapMeasurementRule;
  manualProgress: number;
}

function deriveView(
  state: AppState,
  item: DatedItem,
  scope: RoadmapScope,
  today: string,
  dependencyMilestoneIds: string[],
  visiting: Set<string>,
): RoadmapItemView {
  const breakdown = progressBreakdown(state, scope);
  const progress = computeProgress(breakdown, item.measurementRule, item.manualProgress);
  const linkedTasks = state.tasks.filter((task) => scope.taskIds.includes(task.id));
  const linkedExecutions = state.executions.filter(
    (record) => record.activityId !== null && scope.activityIds.includes(record.activityId),
  );
  const completionDates = [
    ...linkedTasks
      .filter((task) => task.status === "done" && task.completedAt)
      .map((task) => (task.completedAt as string).slice(0, 10)),
    ...state.improvements
      .filter((action) => scope.improvementIds.includes(action.id) && action.completedAt)
      .map((action) => (action.completedAt as string).slice(0, 10)),
  ].sort();
  const startDates = [
    ...linkedExecutions.map((record) => (record.startedAt || record.createdAt).slice(0, 10)),
    ...linkedTasks.filter((task) => task.startDate).map((task) => task.startDate),
  ]
    .filter(Boolean)
    .sort();
  const complete = progress !== null && progress >= 100;
  const effectiveActualStart = item.actualStart || startDates[0] || "";
  const effectiveActualEnd =
    item.actualEnd || (complete ? completionDates[completionDates.length - 1] || "" : "");
  const blockedByTaskIds = linkedTasks
    .filter((task) => task.status === "blocked")
    .map((task) => task.id);
  const blockedByMilestoneIds = dependencyMilestoneIds.filter((id) => {
    if (visiting.has(id)) return false;
    const dependency = state.roadmapMilestones.find((milestone) => milestone.id === id);
    if (!dependency) return false;
    const view = deriveView(
      state,
      dependency,
      milestoneScope(state, dependency),
      today,
      dependency.dependencyMilestoneIds,
      new Set([...visiting, id]),
    );
    return view.status !== "completed" && view.status !== "cancelled";
  });
  const dependencyBlocking =
    blockedByMilestoneIds.length > 0 && item.plannedStart !== "" && item.plannedStart <= today;
  let status: RoadmapStatus;
  if (item.cancelled) status = "cancelled";
  else if (item.actualEnd || complete) status = "completed";
  else if (blockedByTaskIds.length > 0 || dependencyBlocking) status = "blocked";
  else if (item.plannedEnd && item.plannedEnd < today) status = "delayed";
  else if (
    (progress !== null && progress > 0) ||
    effectiveActualStart ||
    linkedTasks.some((task) => task.status === "in-progress")
  )
    status = "in-progress";
  else status = "planned";
  const varianceDays = item.plannedEnd
    ? daysBetween(item.plannedEnd, effectiveActualEnd || today)
    : null;
  return {
    progress,
    breakdown,
    status,
    effectiveActualStart,
    effectiveActualEnd,
    varianceDays,
    blockedByTaskIds,
    blockedByMilestoneIds,
  };
}

export function initiativeView(
  state: AppState,
  initiative: RoadmapInitiative,
  today: string,
): RoadmapItemView {
  return deriveView(state, initiative, initiativeScope(state, initiative), today, [], new Set());
}

export function milestoneView(
  state: AppState,
  milestone: RoadmapMilestone,
  today: string,
): RoadmapItemView {
  return deriveView(
    state,
    milestone,
    milestoneScope(state, milestone),
    today,
    milestone.dependencyMilestoneIds,
    new Set([milestone.id]),
  );
}

/** Would adding these dependencies to a milestone create a cycle? */
export function milestoneDependencyCreatesCycle(
  state: AppState,
  milestoneId: string,
  dependencyIds: string[],
): boolean {
  const byId = new Map(state.roadmapMilestones.map((milestone) => [milestone.id, milestone]));
  const visit = (id: string, seen: Set<string>): boolean => {
    if (id === milestoneId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    const milestone = byId.get(id);
    if (!milestone) return false;
    return milestone.dependencyMilestoneIds.some((dep) => visit(dep, seen));
  };
  return dependencyIds.some((id) => visit(id, new Set()));
}

/** Rollup for one strategic objective across its initiatives. */
export function objectiveProgress(
  state: AppState,
  objectiveId: string,
  today: string,
): { initiatives: number; progress: number | null } {
  const initiatives = state.roadmapInitiatives.filter((initiative) =>
    initiative.objectiveIds.includes(objectiveId),
  );
  const values = initiatives
    .map((initiative) => initiativeView(state, initiative, today).progress)
    .filter((value): value is number => value !== null);
  return {
    initiatives: initiatives.length,
    progress:
      values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length,
  };
}

/** Audit history (M17) for one roadmap item, newest first. */
export function roadmapHistory(state: AppState, entityId: string): AuditEvent[] {
  return state.auditEvents
    .filter((event) => event.entityId === entityId)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

export interface RoadmapTimelineRow {
  kind: "initiative" | "milestone";
  id: string;
  title: string;
  initiativeId: string | null;
  plannedStart: string;
  plannedEnd: string;
  view: RoadmapItemView;
}

/** Timeline rows: initiatives with their milestones, by planned start. */
export function roadmapTimeline(state: AppState, today: string): RoadmapTimelineRow[] {
  const rows: RoadmapTimelineRow[] = [];
  const byStart = (a: { plannedStart: string; plannedEnd: string }, b: typeof a) =>
    (a.plannedStart || a.plannedEnd || "9999") < (b.plannedStart || b.plannedEnd || "9999")
      ? -1
      : 1;
  for (const initiative of [...state.roadmapInitiatives].sort(byStart)) {
    rows.push({
      kind: "initiative",
      id: initiative.id,
      title: initiative.title,
      initiativeId: initiative.id,
      plannedStart: initiative.plannedStart,
      plannedEnd: initiative.plannedEnd,
      view: initiativeView(state, initiative, today),
    });
    for (const milestone of state.roadmapMilestones
      .filter((item) => item.initiativeId === initiative.id)
      .sort(byStart)) {
      rows.push({
        kind: "milestone",
        id: milestone.id,
        title: milestone.title,
        initiativeId: initiative.id,
        plannedStart: milestone.plannedStart,
        plannedEnd: milestone.plannedEnd,
        view: milestoneView(state, milestone, today),
      });
    }
  }
  for (const milestone of state.roadmapMilestones
    .filter((item) => item.initiativeId === null)
    .sort(byStart)) {
    rows.push({
      kind: "milestone",
      id: milestone.id,
      title: milestone.title,
      initiativeId: null,
      plannedStart: milestone.plannedStart,
      plannedEnd: milestone.plannedEnd,
      view: milestoneView(state, milestone, today),
    });
  }
  return rows;
}
