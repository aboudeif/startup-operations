import {
  DEFAULT_IMPROVEMENT_PRIORITY,
  DEFAULT_IMPROVEMENT_SOURCE_KIND,
  DEFAULT_IMPROVEMENT_STATUS,
  IMPROVEMENT_CLOSED_STATUSES,
  TASK_PRIORITY_WEIGHT,
  type ImprovementPriority,
  type ImprovementSourceKind,
  type ImprovementStatus,
} from "../../config/app-config";
import { localTodayISO } from "./5sService";
import { uid } from "./helpers";
import type {
  Activity,
  AppState,
  ExecutionRecord,
  ImprovementAction,
  MetricSnapshot,
  WasteKey,
} from "./types";

/**
 * Continuous Improvement domain (M16, docs/FIVE_S.md). Pure,
 * React-free logic for Improvement Actions: creation from each
 * source kind, status transitions with completion stamping and
 * after-metric capture, before/after comparison, summaries, and the
 * preservation rules that keep improvement history when a source
 * activity/execution/role is deleted.
 *
 * Improvement Actions are independent of the 5S board document:
 * creating or completing one never creates, moves, or completes a
 * 5S task, and vice versa. The optional `fiveSSection` is only a
 * tracking label shown in the 5S tab.
 */

export function captureMetricSnapshot(activity: Activity, at: string): MetricSnapshot {
  return {
    time: activity.metrics.time,
    expectedTime: activity.metrics.expectedTime,
    cost: activity.metrics.cost,
    efficiency: activity.metrics.efficiency,
    frequency: activity.metrics.frequency,
    measurementPeriod: activity.metrics.measurementPeriod,
    capturedAt: at,
  };
}

export interface ImprovementInput {
  title: string;
  sourceKind?: ImprovementSourceKind;
  sourceActivity?: Activity | null;
  sourceExecution?: ExecutionRecord | null;
  sourceExecutionLabel?: string;
  wasteKey?: WasteKey | null;
  fiveSSection?: ImprovementAction["fiveSSection"];
  problem?: string;
  rootCause?: string;
  objective?: string;
  proposedAction?: string;
  ownerRoleId?: string | null;
  ownerName?: string;
  priority?: ImprovementPriority;
  status?: ImprovementStatus;
  targetDate?: string;
  expectedImpact?: string;
  actualImpact?: string;
}

/**
 * Create an Improvement Action. When a source activity is given, its
 * current metrics are captured as the "before" snapshot and its name
 * is snapshotted, so later edits or deletion cannot rewrite what the
 * improvement started from.
 */
export function createImprovement(input: ImprovementInput, now: string): ImprovementAction {
  const activity = input.sourceActivity ?? null;
  const execution = input.sourceExecution ?? null;
  const status = input.status ?? DEFAULT_IMPROVEMENT_STATUS;
  return {
    id: uid(),
    title: input.title.trim(),
    sourceKind: input.sourceKind ?? DEFAULT_IMPROVEMENT_SOURCE_KIND,
    sourceActivityId: activity?.id ?? execution?.activityId ?? null,
    sourceActivityNameSnapshot: activity?.name ?? execution?.activityNameSnapshot ?? "",
    sourceExecutionId: execution?.id ?? null,
    sourceExecutionLabelSnapshot: input.sourceExecutionLabel ?? "",
    wasteKey: input.wasteKey ?? null,
    fiveSSection: input.fiveSSection ?? null,
    problem: input.problem ?? "",
    rootCause: input.rootCause ?? "",
    objective: input.objective ?? "",
    proposedAction: input.proposedAction ?? "",
    ownerRoleId: input.ownerRoleId ?? null,
    ownerName: input.ownerName ?? "",
    priority: input.priority ?? DEFAULT_IMPROVEMENT_PRIORITY,
    status,
    targetDate: input.targetDate ?? "",
    completedAt: status === "done" ? now : null,
    expectedImpact: input.expectedImpact ?? "",
    actualImpact: input.actualImpact ?? "",
    metricsBefore: activity ? captureMetricSnapshot(activity, now) : null,
    metricsAfter: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Improvement created directly from an activity (editor / planner). */
export function improvementFromActivity(
  activity: Activity,
  input: Omit<ImprovementInput, "sourceKind" | "sourceActivity">,
  now: string,
): ImprovementAction {
  return createImprovement({ ...input, sourceKind: "activity", sourceActivity: activity }, now);
}

/** Improvement created from one recorded execution (Tasks tab). */
export function improvementFromExecution(
  execution: ExecutionRecord,
  activity: Activity | null,
  input: Omit<ImprovementInput, "sourceKind" | "sourceActivity" | "sourceExecution">,
  now: string,
): ImprovementAction {
  return createImprovement(
    { ...input, sourceKind: "execution", sourceActivity: activity, sourceExecution: execution },
    now,
  );
}

/** Improvement created from a bottleneck finding (Reports). */
export function improvementFromBottleneck(
  activity: Activity,
  input: Omit<ImprovementInput, "sourceKind" | "sourceActivity">,
  now: string,
): ImprovementAction {
  return createImprovement({ ...input, sourceKind: "bottleneck", sourceActivity: activity }, now);
}

/** Improvement created from a Lean waste tag on an activity. */
export function improvementFromWaste(
  activity: Activity,
  wasteKey: WasteKey,
  input: Omit<ImprovementInput, "sourceKind" | "sourceActivity" | "wasteKey">,
  now: string,
): ImprovementAction {
  return createImprovement(
    { ...input, sourceKind: "lean-waste", sourceActivity: activity, wasteKey },
    now,
  );
}

/** Improvement created from a performance issue (actual vs expected). */
export function improvementFromPerformance(
  activity: Activity,
  input: Omit<ImprovementInput, "sourceKind" | "sourceActivity">,
  now: string,
): ImprovementAction {
  return createImprovement({ ...input, sourceKind: "performance", sourceActivity: activity }, now);
}

export type ImprovementPatch = Partial<
  Omit<ImprovementAction, "id" | "createdAt" | "metricsBefore">
>;

/**
 * Apply an edit. Transitioning to "done" stamps the actual
 * completion time and, when the source activity is supplied and no
 * after-snapshot exists yet, captures its current metrics as
 * "after". Reopening (done -> open) clears the completion stamp but
 * keeps the after-snapshot as history. The before-snapshot is never
 * rewritten by an edit.
 */
export function updateImprovement(
  action: ImprovementAction,
  patch: ImprovementPatch,
  now: string,
  sourceActivity?: Activity | null,
): ImprovementAction {
  const next: ImprovementAction = {
    ...action,
    ...patch,
    id: action.id,
    createdAt: action.createdAt,
    metricsBefore: action.metricsBefore,
    title: patch.title !== undefined ? patch.title.trim() || action.title : action.title,
    updatedAt: now,
  };
  if (next.status === "done") {
    if (action.status !== "done" || !next.completedAt) next.completedAt = now;
    if (!next.metricsAfter && sourceActivity) {
      next.metricsAfter = captureMetricSnapshot(sourceActivity, now);
    }
  } else if (patch.status !== undefined && action.status === "done") {
    next.completedAt = null;
  }
  return next;
}

/** Capture the source activity's current metrics as "after" on demand. */
export function captureImprovementAfter(
  action: ImprovementAction,
  activity: Activity,
  now: string,
): ImprovementAction {
  return {
    ...action,
    metricsAfter: captureMetricSnapshot(activity, now),
    updatedAt: now,
  };
}

export type ImprovementValidationError =
  "title-required" | "problem-required" | "action-required" | "target-date-invalid";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function validateImprovementInput(input: {
  title: string;
  problem: string;
  proposedAction: string;
  targetDate: string;
}): ImprovementValidationError[] {
  const errors: ImprovementValidationError[] = [];
  if (!input.title.trim()) errors.push("title-required");
  if (!input.problem.trim()) errors.push("problem-required");
  if (!input.proposedAction.trim()) errors.push("action-required");
  if (input.targetDate && !ISO_DATE_PATTERN.test(input.targetDate)) {
    errors.push("target-date-invalid");
  }
  return errors;
}

export function isImprovementClosed(action: ImprovementAction): boolean {
  return IMPROVEMENT_CLOSED_STATUSES.includes(action.status);
}

/** Overdue = open with a target date before the local today. */
export function isImprovementOverdue(
  action: ImprovementAction,
  today: string = localTodayISO(),
): boolean {
  return !isImprovementClosed(action) && Boolean(action.targetDate) && action.targetDate < today;
}

/** Actions whose source is this activity (live link only). */
export function improvementsForActivity(state: AppState, activityId: string): ImprovementAction[] {
  return sortImprovements(
    state.improvements.filter((action) => action.sourceActivityId === activityId),
  );
}

/** Open first (priority, then target date), then closed by recency. */
export function sortImprovements(actions: ImprovementAction[]): ImprovementAction[] {
  return [...actions].sort((a, b) => {
    const closedDelta = Number(isImprovementClosed(a)) - Number(isImprovementClosed(b));
    if (closedDelta !== 0) return closedDelta;
    if (!isImprovementClosed(a)) {
      const priorityDelta = TASK_PRIORITY_WEIGHT[b.priority] - TASK_PRIORITY_WEIGHT[a.priority];
      if (priorityDelta !== 0) return priorityDelta;
      const targetA = a.targetDate || "9999-12-31";
      const targetB = b.targetDate || "9999-12-31";
      if (targetA !== targetB) return targetA < targetB ? -1 : 1;
    }
    return a.updatedAt < b.updatedAt ? 1 : -1;
  });
}

export interface ImprovementSummary {
  total: number;
  open: number;
  done: number;
  cancelled: number;
  overdue: number;
  byStatus: Record<ImprovementStatus, number>;
  bySource: Record<ImprovementSourceKind, number>;
}

export function improvementSummary(
  actions: ImprovementAction[],
  today: string = localTodayISO(),
): ImprovementSummary {
  const byStatus = {
    proposed: 0,
    planned: 0,
    "in-progress": 0,
    done: 0,
    cancelled: 0,
  } satisfies Record<ImprovementStatus, number>;
  const bySource = {
    activity: 0,
    execution: 0,
    bottleneck: 0,
    "lean-waste": 0,
    performance: 0,
    manual: 0,
  } satisfies Record<ImprovementSourceKind, number>;
  let overdue = 0;
  for (const action of actions) {
    byStatus[action.status] += 1;
    bySource[action.sourceKind] += 1;
    if (isImprovementOverdue(action, today)) overdue += 1;
  }
  return {
    total: actions.length,
    open: actions.length - byStatus.done - byStatus.cancelled,
    done: byStatus.done,
    cancelled: byStatus.cancelled,
    overdue,
    byStatus,
    bySource,
  };
}

export type ImprovementMetricKey = "time" | "cost" | "efficiency" | "expectedTime" | "frequency";

export interface ImprovementMetricComparison {
  metric: ImprovementMetricKey;
  before: number | null;
  after: number | null;
  /** after - before; null when either side is untracked. */
  delta: number | null;
  /** True when the change is an improvement for this metric. */
  improved: boolean | null;
}

const LOWER_IS_BETTER: Record<ImprovementMetricKey, boolean> = {
  time: true,
  cost: true,
  efficiency: false,
  expectedTime: true,
  frequency: false,
};

/**
 * Before/after comparison from the captured snapshots only. Metrics
 * untracked on either side report nulls instead of invented deltas;
 * frequency has no good/bad direction (more runs is neither), so its
 * `improved` is null.
 */
export function compareImprovementMetrics(
  action: ImprovementAction,
): ImprovementMetricComparison[] {
  const metrics: ImprovementMetricKey[] = [
    "time",
    "cost",
    "efficiency",
    "expectedTime",
    "frequency",
  ];
  return metrics.map((metric) => {
    const before = action.metricsBefore ? action.metricsBefore[metric] : null;
    const after = action.metricsAfter ? action.metricsAfter[metric] : null;
    const delta = before !== null && after !== null ? after - before : null;
    const improved =
      delta === null || delta === 0 || metric === "frequency"
        ? delta === 0
          ? false
          : null
        : LOWER_IS_BETTER[metric]
          ? delta < 0
          : delta > 0;
    return { metric, before, after, delta, improved };
  });
}

/**
 * Deleting activities must not destroy improvement history: actions
 * sourced from a removed activity keep everything, lose only the
 * live link, and keep (or gain) the activity name snapshot.
 */
export function preserveImprovementsAfterActivityDeletion(
  actions: ImprovementAction[],
  removedActivityIds: ReadonlySet<string>,
  removedActivityNames: ReadonlyMap<string, string>,
): { improvements: ImprovementAction[]; unlinked: number } {
  let unlinked = 0;
  const improvements = actions.map((action) => {
    if (!action.sourceActivityId || !removedActivityIds.has(action.sourceActivityId)) {
      return action;
    }
    unlinked += 1;
    return {
      ...action,
      sourceActivityId: null,
      sourceActivityNameSnapshot:
        action.sourceActivityNameSnapshot ||
        removedActivityNames.get(action.sourceActivityId) ||
        "",
    };
  });
  return { improvements, unlinked };
}
