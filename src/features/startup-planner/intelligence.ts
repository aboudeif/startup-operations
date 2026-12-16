import {
  ANALYTICS,
  MINUTES_PER_HOUR,
  type HealthComponentKey,
  type RoadmapStatus,
} from "../../config/app-config";
import { summarizeFiveS } from "./5sService";
import { handoffReadiness, handoffSummary, roleLoad } from "./analytics";
import { summarizeBottlenecks, type BottleneckRule } from "./bottleneck";
import { collectCalendarEntries, type CalendarEntry } from "./calendar";
import { subtaskCompletion } from "./domain";
import type { FiveSState } from "./five-s-types";
import { startupTimeline, type TimelineEntry } from "./history";
import { compareImprovementMetrics, improvementSummary } from "./improvements";
import { initiativeView, milestoneView, outcomeProgress } from "./roadmap";
import {
  addDays,
  daysBetween,
  executionDurationMinutes,
  isTaskClosed,
  isTaskOverdue,
  sortTasks,
} from "./tasks";
import type { Activity, AppState, ImprovementAction, OperationalTask, TaskStatus } from "./types";

/**
 * Operational Intelligence & Reporting (M20, docs/REPORTING.md).
 * Pure, React-free, local rule-based analytics over ONE startup's
 * source records — no AI, no stored aggregates, no invented
 * indicators: every rate is null when its denominator has no data,
 * and every figure names the records it came from so the UI can
 * link back to the source module. Formulas and weights live in
 * ANALYTICS (app-config) and are shown to the user verbatim.
 */

/** Inclusive ISO-date window; null bounds mean unbounded (all time). */
export interface ReportPeriod {
  start: string | null;
  end: string | null;
}

export const ALL_TIME: ReportPeriod = { start: null, end: null };

/** Period covering the last `days` days up to and including today. */
export function periodEndingToday(today: string, days: number): ReportPeriod {
  return { start: addDays(today, -(days - 1)), end: today };
}

/** The equal-length window immediately before `period` (null = none). */
export function previousPeriod(period: ReportPeriod): ReportPeriod | null {
  if (!period.start || !period.end) return null;
  const length = (daysBetween(period.start, period.end) ?? 0) + 1;
  const end = addDays(period.start, -1);
  return { start: addDays(end, -(length - 1)), end };
}

const datePart = (value: string) => value.slice(0, 10);

export function inPeriod(value: string, period: ReportPeriod): boolean {
  const date = datePart(value);
  if (!date) return false;
  if (period.start && date < period.start) return false;
  if (period.end && date > period.end) return false;
  return true;
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const percent = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 100);
const average = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
const median = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/* ------------------------------------------------------------------ */
/* Activity health + operational health score                          */
/* ------------------------------------------------------------------ */

export interface ActivityHealth {
  activityId: string;
  /** 0-100 weighted score (ANALYTICS.activityHealthWeights). */
  score: number;
  components: {
    riskStatus: number;
    efficiency: number;
    handoffReadiness: number;
    /** Null when the activity has no subtasks (excluded, renormalized). */
    subtaskCompletion: number | null;
  };
  bottleneckFindings: number;
  openTasks: number;
  executions: number;
  executionSuccessRate: number | null;
  openImprovements: number;
}

/**
 * Per-activity health. Formula: risk status (green 100 / yellow 50 /
 * red 0) × 30 + efficiency × 25 + handoff readiness × 25 + subtask
 * completion × 20, renormalized over present components.
 */
export function activityHealth(
  state: AppState,
  activity: Activity,
  bottleneckFindings?: number,
): ActivityHealth {
  const completion = subtaskCompletion(activity);
  const components: ActivityHealth["components"] = {
    riskStatus: ANALYTICS.riskStatusScore[activity.warning],
    efficiency: activity.metrics.efficiency,
    handoffReadiness: handoffReadiness(activity).score,
    subtaskCompletion: completion.total === 0 ? null : completion.percent,
  };
  const weights = ANALYTICS.activityHealthWeights;
  const present: [number, number][] = [
    [components.riskStatus, weights.riskStatus],
    [components.efficiency, weights.efficiency],
    [components.handoffReadiness, weights.handoffReadiness],
  ];
  if (components.subtaskCompletion !== null) {
    present.push([components.subtaskCompletion, weights.subtaskCompletion]);
  }
  const score = Math.round(
    present.reduce((sum, [value, weight]) => sum + value * weight, 0) /
      present.reduce((sum, [, weight]) => sum + weight, 0),
  );
  const executions = state.executions.filter((record) => record.activityId === activity.id);
  const decided = executions.filter((record) => record.outcome !== "cancelled");
  return {
    activityId: activity.id,
    score,
    components,
    bottleneckFindings:
      bottleneckFindings ??
      summarizeBottlenecks(state).detected.filter((finding) => finding.activityId === activity.id)
        .length,
    openTasks: state.tasks.filter((task) => task.activityId === activity.id && !isTaskClosed(task))
      .length,
    executions: executions.length,
    executionSuccessRate: percent(
      decided.filter((record) => record.outcome === "success").length,
      decided.length,
    ),
    openImprovements: state.improvements.filter(
      (action) =>
        action.sourceActivityId === activity.id &&
        action.status !== "done" &&
        action.status !== "cancelled",
    ).length,
  };
}

export function activityHealthReport(state: AppState): ActivityHealth[] {
  const findingsByActivity = new Map<string, number>();
  for (const finding of summarizeBottlenecks(state).detected) {
    findingsByActivity.set(
      finding.activityId,
      (findingsByActivity.get(finding.activityId) ?? 0) + 1,
    );
  }
  return state.activities
    .map((activity) => activityHealth(state, activity, findingsByActivity.get(activity.id) ?? 0))
    .sort((a, b) => a.score - b.score);
}

export interface HealthScoreComponent {
  key: HealthComponentKey;
  weight: number;
  /** 0-100, or null when there is no source data for this component. */
  value: number | null;
  /** Records behind the value (denominator), for source linking. */
  basedOn: number;
}

export interface HealthScore {
  /** Weighted mean of present components; null when none have data. */
  score: number | null;
  components: HealthScoreComponent[];
}

/**
 * Operational health score (M20). Weighted mean of the components in
 * ANALYTICS.healthWeights; a component with no source data is null
 * and excluded (weights renormalize) instead of counting as 0 or an
 * invented default.
 */
export function operationalHealthScore(
  state: AppState,
  fiveSState: FiveSState,
  today: string,
): HealthScore {
  const health = activityHealthReport(state);
  const tasks = taskAnalytics(state, ALL_TIME, today);
  const executions = executionAnalytics(state, ALL_TIME);
  const improvements = improvementAnalytics(state, ALL_TIME, today);
  const fiveS = summarizeFiveS(fiveSState);
  const roadmap = roadmapAnalytics(state, today);
  const handoff = handoffSummary(state);
  const values: Record<HealthComponentKey, { value: number | null; basedOn: number }> = {
    activityHealth: {
      value:
        health.length === 0
          ? null
          : Math.round(health.reduce((sum, entry) => sum + entry.score, 0) / health.length),
      basedOn: health.length,
    },
    taskCompletion: {
      value: tasks.completionRate,
      basedOn: tasks.total - tasks.byStatus.cancelled,
    },
    executionSuccess: { value: executions.successRate, basedOn: executions.decided },
    improvementProgress: {
      value: improvements.completionRate,
      basedOn: improvements.total - improvements.cancelled,
    },
    fiveSCompletion: {
      value: fiveS.total === 0 ? null : fiveS.percentage,
      basedOn: fiveS.total,
    },
    roadmapProgress: { value: roadmap.averageInitiativeProgress, basedOn: roadmap.initiatives },
    handoffReadiness: { value: handoff.averageScore, basedOn: handoff.scores.length },
  };
  const components = (Object.keys(ANALYTICS.healthWeights) as HealthComponentKey[]).map((key) => ({
    key,
    weight: ANALYTICS.healthWeights[key] as number,
    value: values[key].value,
    basedOn: values[key].basedOn,
  }));
  const present = components.filter(
    (component): component is HealthScoreComponent & { value: number } => component.value !== null,
  );
  return {
    score:
      present.length === 0
        ? null
        : Math.round(
            present.reduce((sum, component) => sum + component.value * component.weight, 0) /
              present.reduce((sum, component) => sum + component.weight, 0),
          ),
    components,
  };
}

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

export interface TaskAnalytics {
  total: number;
  byStatus: Record<TaskStatus, number>;
  open: number;
  overdue: number;
  blocked: number;
  /** done / (total - cancelled); null when nothing countable. */
  completionRate: number | null;
  /** Completed on/before due date, of done tasks that had a due date. */
  onTimeRate: number | null;
  onTimeBasedOn: number;
  /** Created -> completed, days (done tasks with both stamps). */
  cycleTimeDays: { average: number | null; median: number | null; basedOn: number };
  completedInPeriod: number;
  createdInPeriod: number;
}

/**
 * Task report. Status counts are the current snapshot; created /
 * completed counts respect the period. Cycle time uses the recorded
 * createdAt/completedAt stamps only.
 */
export function taskAnalytics(state: AppState, period: ReportPeriod, today: string): TaskAnalytics {
  const byStatus: Record<TaskStatus, number> = {
    todo: 0,
    "in-progress": 0,
    blocked: 0,
    done: 0,
    cancelled: 0,
  };
  for (const task of state.tasks) byStatus[task.status] += 1;
  const done = state.tasks.filter((task) => task.status === "done");
  const dated = done.filter((task) => task.dueDate && task.completedAt);
  const cycles = done
    .filter((task) => task.createdAt && task.completedAt)
    .map((task) => daysBetween(datePart(task.createdAt), datePart(task.completedAt as string)))
    .filter((value): value is number => value !== null && value >= 0);
  return {
    total: state.tasks.length,
    byStatus,
    open: state.tasks.filter((task) => !isTaskClosed(task)).length,
    overdue: state.tasks.filter((task) => isTaskOverdue(task, today)).length,
    blocked: byStatus.blocked,
    completionRate: percent(byStatus.done, state.tasks.length - byStatus.cancelled),
    onTimeRate: percent(
      dated.filter((task) => datePart(task.completedAt as string) <= task.dueDate).length,
      dated.length,
    ),
    onTimeBasedOn: dated.length,
    cycleTimeDays: {
      average: cycles.length ? round1(average(cycles) as number) : null,
      median: median(cycles),
      basedOn: cycles.length,
    },
    completedInPeriod: done.filter((task) => task.completedAt && inPeriod(task.completedAt, period))
      .length,
    createdInPeriod: state.tasks.filter((task) => inPeriod(task.createdAt, period)).length,
  };
}

/* ------------------------------------------------------------------ */
/* Executions: planned vs actual, cycle time, cost, handoffs           */
/* ------------------------------------------------------------------ */

export interface ExecutionAnalytics {
  total: number;
  /** Executions in the period (by start, else creation date). */
  inPeriod: number;
  byOutcome: { success: number; partial: number; failed: number; cancelled: number };
  /** Non-cancelled executions in period (success-rate denominator). */
  decided: number;
  /** success / (success + partial + failed) in period. */
  successRate: number | null;
  /** Actual duration minutes over executions that recorded one. */
  cycleTimeMinutes: { average: number | null; median: number | null; basedOn: number };
  /** Sum/average of recorded actual costs in period. */
  totalCost: number;
  averageCost: number | null;
  /**
   * Paired planned vs actual: only executions whose activity still
   * exists and that recorded a duration contribute to both sides, so
   * the variance never compares unlike sets.
   */
  plannedVsActual: {
    pairedExecutions: number;
    plannedHours: number | null;
    actualHours: number | null;
    variancePercent: number | null;
    plannedCost: number | null;
    actualCost: number | null;
    costVariancePercent: number | null;
  };
  handoffs: {
    total: number;
    executionsWithHandoffs: number;
    /** Handoffs per execution in period; null when no executions. */
    perExecution: number | null;
    byTargetRoleId: { roleId: string; count: number }[];
    unassignedTargets: number;
  };
  blockersRecorded: number;
}

export function executionAnalytics(state: AppState, period: ReportPeriod): ExecutionAnalytics {
  const records = state.executions.filter((record) =>
    inPeriod(record.startedAt || record.createdAt, period),
  );
  const byOutcome = { success: 0, partial: 0, failed: 0, cancelled: 0 };
  for (const record of records) byOutcome[record.outcome] += 1;
  const decided = records.length - byOutcome.cancelled;
  const durations = records
    .map(executionDurationMinutes)
    .filter((value): value is number => value !== null);
  const activityById = new Map(state.activities.map((activity) => [activity.id, activity]));
  const paired = records.filter(
    (record) =>
      record.activityId !== null &&
      activityById.has(record.activityId) &&
      executionDurationMinutes(record) !== null,
  );
  const plannedHours = paired.reduce((sum, record) => {
    const activity = activityById.get(record.activityId as string) as Activity;
    return sum + (activity.metrics.expectedTime ?? activity.metrics.time);
  }, 0);
  const actualHours =
    paired.reduce((sum, record) => sum + (executionDurationMinutes(record) as number), 0) /
    MINUTES_PER_HOUR;
  const plannedCost = paired.reduce(
    (sum, record) => sum + (activityById.get(record.activityId as string) as Activity).metrics.cost,
    0,
  );
  const pairedActualCost = paired.reduce((sum, record) => sum + record.actualCost, 0);
  const variance = (actual: number, planned: number) =>
    planned === 0 ? null : Math.round(((actual - planned) / planned) * 100);
  const handoffTargets = new Map<string, number>();
  let handoffTotal = 0;
  let unassignedTargets = 0;
  for (const record of records) {
    for (const handoff of record.handoffs) {
      handoffTotal += 1;
      if (handoff.toRoleId) {
        handoffTargets.set(handoff.toRoleId, (handoffTargets.get(handoff.toRoleId) ?? 0) + 1);
      } else {
        unassignedTargets += 1;
      }
    }
  }
  return {
    total: state.executions.length,
    inPeriod: records.length,
    byOutcome,
    decided,
    successRate: percent(byOutcome.success, decided),
    cycleTimeMinutes: {
      average: durations.length ? Math.round(average(durations) as number) : null,
      median: median(durations),
      basedOn: durations.length,
    },
    totalCost: round1(records.reduce((sum, record) => sum + record.actualCost, 0)),
    averageCost: records.length
      ? round1(records.reduce((sum, record) => sum + record.actualCost, 0) / records.length)
      : null,
    plannedVsActual: {
      pairedExecutions: paired.length,
      plannedHours: paired.length ? round1(plannedHours) : null,
      actualHours: paired.length ? round1(actualHours) : null,
      variancePercent: paired.length ? variance(actualHours, plannedHours) : null,
      plannedCost: paired.length ? round1(plannedCost) : null,
      actualCost: paired.length ? round1(pairedActualCost) : null,
      costVariancePercent: paired.length ? variance(pairedActualCost, plannedCost) : null,
    },
    handoffs: {
      total: handoffTotal,
      executionsWithHandoffs: records.filter((record) => record.handoffs.length > 0).length,
      perExecution: records.length ? round1(handoffTotal / records.length) : null,
      byTargetRoleId: [...handoffTargets.entries()]
        .map(([roleId, count]) => ({ roleId, count }))
        .sort((a, b) => b.count - a.count),
      unassignedTargets,
    },
    blockersRecorded: records.filter((record) => record.blockers.trim()).length,
  };
}

/** Process efficiency: simple and frequency-weighted activity means. */
export interface ProcessEfficiency {
  activities: number;
  /** Mean of self-assessed efficiency across activities. */
  averageEfficiency: number | null;
  /**
   * Frequency-weighted mean over activities whose frequency is
   * tracked (weight = runs per period); null when none are tracked.
   */
  frequencyWeightedEfficiency: number | null;
  frequencyTracked: number;
}

export function processEfficiency(state: AppState): ProcessEfficiency {
  const tracked = state.activities.filter(
    (activity) => activity.metrics.frequency !== null && activity.metrics.frequency > 0,
  );
  const weightTotal = tracked.reduce(
    (sum, activity) => sum + (activity.metrics.frequency as number),
    0,
  );
  return {
    activities: state.activities.length,
    averageEfficiency: state.activities.length
      ? Math.round(
          state.activities.reduce((sum, activity) => sum + activity.metrics.efficiency, 0) /
            state.activities.length,
        )
      : null,
    frequencyWeightedEfficiency:
      tracked.length === 0 || weightTotal === 0
        ? null
        : Math.round(
            tracked.reduce(
              (sum, activity) =>
                sum + activity.metrics.efficiency * (activity.metrics.frequency as number),
              0,
            ) / weightTotal,
          ),
    frequencyTracked: tracked.length,
  };
}

/* ------------------------------------------------------------------ */
/* Role workload                                                       */
/* ------------------------------------------------------------------ */

export interface RoleWorkload {
  roleId: string;
  activities: number;
  accountable: number;
  responsible: number;
  openSubtasksOwned: number;
  openTasks: number;
  overdueTasks: number;
  /** Executions recorded with this role as executor (all time). */
  executions: number;
  openImprovementsOwned: number;
  /** Contacts currently holding this role. */
  holders: number;
  /** Share of all open tasks assigned to this role; null if none open. */
  openTaskSharePercent: number | null;
}

/** Role workload report: counts only — no invented load index. */
export function roleWorkloadReport(state: AppState, today: string): RoleWorkload[] {
  const openTasks = state.tasks.filter((task) => !isTaskClosed(task));
  return roleLoad(state).map((entry) => {
    const assigned = openTasks.filter((task) => task.assignedRoleId === entry.roleId);
    return {
      roleId: entry.roleId,
      activities: entry.activities,
      accountable: entry.accountable,
      responsible: entry.responsible,
      openSubtasksOwned: entry.openSubtasksOwned,
      openTasks: assigned.length,
      overdueTasks: assigned.filter((task) => isTaskOverdue(task, today)).length,
      executions: state.executions.filter((record) => record.executorRoleId === entry.roleId)
        .length,
      openImprovementsOwned: state.improvements.filter(
        (action) =>
          action.ownerRoleId === entry.roleId &&
          action.status !== "done" &&
          action.status !== "cancelled",
      ).length,
      holders: state.contacts.filter((contact) => contact.roleIds.includes(entry.roleId)).length,
      openTaskSharePercent: percent(assigned.length, openTasks.length),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Bottlenecks, improvements, root cause                               */
/* ------------------------------------------------------------------ */

export interface BottleneckAnalytics {
  findings: number;
  activitiesAffected: number;
  highSeverity: number;
  byRule: { rule: BottleneckRule; count: number }[];
  /** Manual (user-judged) risk counts, kept separate from detected. */
  manualRisk: { healthy: number; atRisk: number; critical: number };
}

export function bottleneckAnalytics(state: AppState): BottleneckAnalytics {
  const summary = summarizeBottlenecks(state);
  const byRule = new Map<BottleneckRule, number>();
  for (const finding of summary.detected) {
    byRule.set(finding.rule, (byRule.get(finding.rule) ?? 0) + 1);
  }
  return {
    findings: summary.detected.length,
    activitiesAffected: summary.detectedActivityIds.length,
    highSeverity: summary.detected.filter((finding) => finding.severity === "high").length,
    byRule: [...byRule.entries()]
      .map(([rule, count]) => ({ rule, count }))
      .sort((a, b) => b.count - a.count),
    manualRisk: {
      healthy: state.activities.filter((activity) => activity.warning === "green").length,
      atRisk: state.activities.filter((activity) => activity.warning === "yellow").length,
      critical: state.activities.filter((activity) => activity.warning === "red").length,
    },
  };
}

export interface ImprovementAnalytics {
  total: number;
  open: number;
  done: number;
  cancelled: number;
  overdue: number;
  /** done / (total - cancelled); null when nothing countable. */
  completionRate: number | null;
  completedInPeriod: number;
  /** Created -> completed days for done actions with both stamps. */
  daysToComplete: { average: number | null; basedOn: number };
  /**
   * Measured effect from before/after metric snapshots only: mean
   * delta across actions that captured both sides.
   */
  measuredEffect: {
    basedOn: number;
    averageTimeDeltaHours: number | null;
    averageCostDelta: number | null;
    averageEfficiencyDelta: number | null;
  };
}

export function improvementAnalytics(
  state: AppState,
  period: ReportPeriod,
  today: string,
): ImprovementAnalytics {
  const summary = improvementSummary(state.improvements, today);
  const done = state.improvements.filter((action) => action.status === "done");
  const spans = done
    .filter((action) => action.createdAt && action.completedAt)
    .map((action) =>
      daysBetween(datePart(action.createdAt), datePart(action.completedAt as string)),
    )
    .filter((value): value is number => value !== null && value >= 0);
  const measured = state.improvements.filter(
    (action) => action.metricsBefore && action.metricsAfter,
  );
  const deltaFor = (metric: "time" | "cost" | "efficiency") => {
    const deltas = measured
      .map(
        (action) => compareImprovementMetrics(action).find((row) => row.metric === metric)?.delta,
      )
      .filter((value): value is number => value !== null && value !== undefined);
    return deltas.length ? round1(average(deltas) as number) : null;
  };
  return {
    total: summary.total,
    open: summary.open,
    done: summary.done,
    cancelled: summary.cancelled,
    overdue: summary.overdue,
    completionRate: percent(summary.done, summary.total - summary.cancelled),
    completedInPeriod: done.filter(
      (action) => action.completedAt && inPeriod(action.completedAt, period),
    ).length,
    daysToComplete: {
      average: spans.length ? round1(average(spans) as number) : null,
      basedOn: spans.length,
    },
    measuredEffect: {
      basedOn: measured.length,
      averageTimeDeltaHours: deltaFor("time"),
      averageCostDelta: deltaFor("cost"),
      averageEfficiencyDelta: deltaFor("efficiency"),
    },
  };
}

export interface RootCauseGroup {
  /** Recorded cause as first written (display form). */
  cause: string;
  /** Actions linked to this cause = recurrence count. */
  count: number;
  recurring: boolean;
  open: number;
  done: number;
  problems: { actionId: string; title: string; problem: string; status: string }[];
  activityNames: string[];
  ownerRoleIds: string[];
  correctiveActions: { actionId: string; proposedAction: string; status: string }[];
  /** Mean before/after deltas for actions in the group that measured. */
  measuredEffect: ImprovementAnalytics["measuredEffect"];
  firstSeen: string;
  lastSeen: string;
}

export interface RootCauseReport {
  groups: RootCauseGroup[];
  /** Actions with no recorded cause — reported, never guessed. */
  unrecorded: number;
  total: number;
}

const normalizeCause = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Root-cause analysis: Improvement Actions grouped by their recorded
 * `rootCause` (case/whitespace-normalized). Recurrence, affected
 * activities/roles, corrective actions, and measured effect all come
 * from the linked actions themselves.
 */
export function rootCauseReport(state: AppState): RootCauseReport {
  const groups = new Map<string, ImprovementAction[]>();
  let unrecorded = 0;
  for (const action of state.improvements) {
    const key = normalizeCause(action.rootCause);
    if (!key) {
      unrecorded += 1;
      continue;
    }
    groups.set(key, [...(groups.get(key) ?? []), action]);
  }
  const activityName = (action: ImprovementAction) =>
    state.activities.find((activity) => activity.id === action.sourceActivityId)?.name ??
    action.sourceActivityNameSnapshot;
  const result: RootCauseGroup[] = [...groups.values()].map((actions) => {
    const sorted = [...actions].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    const scoped: AppState = { ...state, improvements: actions };
    return {
      cause: sorted[0].rootCause.trim(),
      count: actions.length,
      recurring: actions.length >= ANALYTICS.recurringMinCount,
      open: actions.filter((action) => action.status !== "done" && action.status !== "cancelled")
        .length,
      done: actions.filter((action) => action.status === "done").length,
      problems: actions.map((action) => ({
        actionId: action.id,
        title: action.title,
        problem: action.problem,
        status: action.status,
      })),
      activityNames: [...new Set(actions.map(activityName).filter(Boolean))],
      ownerRoleIds: [
        ...new Set(
          actions
            .map((action) => action.ownerRoleId)
            .filter((value): value is string => value !== null),
        ),
      ],
      correctiveActions: actions
        .filter((action) => action.proposedAction.trim())
        .map((action) => ({
          actionId: action.id,
          proposedAction: action.proposedAction,
          status: action.status,
        })),
      measuredEffect: improvementAnalytics(scoped, ALL_TIME, "").measuredEffect,
      firstSeen: datePart(sorted[0].createdAt),
      lastSeen: datePart(sorted[sorted.length - 1].createdAt),
    };
  });
  result.sort((a, b) => b.count - a.count || (a.cause < b.cause ? -1 : 1));
  return { groups: result, unrecorded, total: state.improvements.length };
}

/* ------------------------------------------------------------------ */
/* Roadmap                                                             */
/* ------------------------------------------------------------------ */

export interface RoadmapAnalytics {
  initiatives: number;
  milestones: number;
  byStatus: Record<RoadmapStatus, number>;
  /** Mean derived initiative progress (nulls excluded). */
  averageInitiativeProgress: number | null;
  delayed: {
    kind: "initiative" | "milestone";
    id: string;
    title: string;
    varianceDays: number | null;
  }[];
  blocked: { kind: "initiative" | "milestone"; id: string; title: string }[];
  outcomes: { total: number; averageProgress: number | null };
}

export function roadmapAnalytics(state: AppState, today: string): RoadmapAnalytics {
  const byStatus: Record<RoadmapStatus, number> = {
    planned: 0,
    "in-progress": 0,
    blocked: 0,
    delayed: 0,
    completed: 0,
    cancelled: 0,
  };
  const delayed: RoadmapAnalytics["delayed"] = [];
  const blocked: RoadmapAnalytics["blocked"] = [];
  const initiativeProgress: number[] = [];
  for (const initiative of state.roadmapInitiatives) {
    const view = initiativeView(state, initiative, today);
    byStatus[view.status] += 1;
    if (view.progress !== null) initiativeProgress.push(view.progress);
    if (view.status === "delayed") {
      delayed.push({
        kind: "initiative",
        id: initiative.id,
        title: initiative.title,
        varianceDays: view.varianceDays,
      });
    }
    if (view.status === "blocked") {
      blocked.push({ kind: "initiative", id: initiative.id, title: initiative.title });
    }
  }
  for (const milestone of state.roadmapMilestones) {
    const view = milestoneView(state, milestone, today);
    byStatus[view.status] += 1;
    if (view.status === "delayed") {
      delayed.push({
        kind: "milestone",
        id: milestone.id,
        title: milestone.title,
        varianceDays: view.varianceDays,
      });
    }
    if (view.status === "blocked") {
      blocked.push({ kind: "milestone", id: milestone.id, title: milestone.title });
    }
  }
  const outcomeValues = state.expectedOutcomes.map(outcomeProgress);
  return {
    initiatives: state.roadmapInitiatives.length,
    milestones: state.roadmapMilestones.length,
    byStatus,
    averageInitiativeProgress: initiativeProgress.length
      ? Math.round(average(initiativeProgress) as number)
      : null,
    delayed,
    blocked,
    outcomes: {
      total: state.expectedOutcomes.length,
      averageProgress: outcomeValues.length ? Math.round(average(outcomeValues) as number) : null,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Trends + historical comparison                                      */
/* ------------------------------------------------------------------ */

export interface TrendBucket {
  /** YYYY-MM */
  month: string;
  tasksCompleted: number;
  executions: number;
  improvementsCompleted: number;
  executionCost: number;
}

/** Monthly execution trend for the last `months` months incl. current. */
export function executionTrend(
  state: AppState,
  today: string,
  months: number = ANALYTICS.trendMonths,
): TrendBucket[] {
  const buckets: TrendBucket[] = [];
  const [year, month] = today.split("-").map(Number);
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(year, month - 1 - offset, 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.push({
      month: key,
      tasksCompleted: state.tasks.filter(
        (task) => task.completedAt && datePart(task.completedAt).startsWith(key),
      ).length,
      executions: state.executions.filter((record) =>
        datePart(record.startedAt || record.createdAt).startsWith(key),
      ).length,
      improvementsCompleted: state.improvements.filter(
        (action) => action.completedAt && datePart(action.completedAt).startsWith(key),
      ).length,
      executionCost: round1(
        state.executions
          .filter((record) => datePart(record.startedAt || record.createdAt).startsWith(key))
          .reduce((sum, record) => sum + record.actualCost, 0),
      ),
    });
  }
  return buckets;
}

export interface HistoricalComparison {
  current: ReportPeriod;
  previous: ReportPeriod;
  rows: {
    key:
      | "tasksCompleted"
      | "executions"
      | "executionSuccessRate"
      | "executionCost"
      | "improvementsCompleted";
    current: number | null;
    previous: number | null;
    /** current - previous; null when either side has no data. */
    delta: number | null;
  }[];
}

/** Current period vs the equal-length period before it. */
export function historicalComparison(
  state: AppState,
  period: ReportPeriod,
  today: string,
): HistoricalComparison | null {
  const previous = previousPeriod(period);
  if (!previous) return null;
  const currentTasks = taskAnalytics(state, period, today);
  const previousTasks = taskAnalytics(state, previous, today);
  const currentExec = executionAnalytics(state, period);
  const previousExec = executionAnalytics(state, previous);
  const currentImp = improvementAnalytics(state, period, today);
  const previousImp = improvementAnalytics(state, previous, today);
  const row = (
    key: HistoricalComparison["rows"][number]["key"],
    current: number | null,
    prior: number | null,
  ) => ({
    key,
    current,
    previous: prior,
    delta: current === null || prior === null ? null : round1(current - prior),
  });
  return {
    current: period,
    previous,
    rows: [
      row("tasksCompleted", currentTasks.completedInPeriod, previousTasks.completedInPeriod),
      row("executions", currentExec.inPeriod, previousExec.inPeriod),
      row("executionSuccessRate", currentExec.successRate, previousExec.successRate),
      row(
        "executionCost",
        currentExec.inPeriod ? currentExec.totalCost : null,
        previousExec.inPeriod ? previousExec.totalCost : null,
      ),
      row("improvementsCompleted", currentImp.completedInPeriod, previousImp.completedInPeriod),
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export interface DashboardData {
  health: HealthScore;
  upcoming: CalendarEntry[];
  overdueTasks: OperationalTask[];
  /** Activities needing attention: at-risk/critical or with active work. */
  activeActivities: { activity: Activity; health: ActivityHealth }[];
  bottlenecks: BottleneckAnalytics;
  recentHistory: TimelineEntry[];
  roadmap: RoadmapAnalytics;
  improvements: ImprovementAnalytics;
  tasks: TaskAnalytics;
  fiveS: { total: number; completed: number; percentage: number | null };
}

/**
 * Dashboard aggregation (§5): KPIs and actionable lists derived from
 * the same source records as every other tab. Upcoming entries come
 * from the unified calendar collector — the Dashboard stores nothing.
 */
export function dashboardData(
  state: AppState,
  fiveSState: FiveSState,
  today: string,
  upcomingDays: number,
): DashboardData {
  const limit = ANALYTICS.dashboardListLimit;
  const healthById = new Map(activityHealthReport(state).map((entry) => [entry.activityId, entry]));
  const activeActivityIds = new Set<string>();
  for (const activity of state.activities) {
    if (
      activity.warning !== "green" ||
      activity.subtasks.some((subtask) => subtask.status === "active")
    ) {
      activeActivityIds.add(activity.id);
    }
  }
  for (const task of state.tasks) {
    if (task.status === "in-progress" && task.activityId) activeActivityIds.add(task.activityId);
  }
  const fiveS = summarizeFiveS(fiveSState);
  return {
    health: operationalHealthScore(state, fiveSState, today),
    upcoming: collectCalendarEntries(state, fiveSState, today, addDays(today, upcomingDays), today)
      .filter((entry) => !entry.completed)
      .slice(0, limit),
    overdueTasks: sortTasks(
      state.tasks.filter((task) => isTaskOverdue(task, today)),
      today,
    ).slice(0, limit),
    activeActivities: state.activities
      .filter((activity) => activeActivityIds.has(activity.id))
      .map((activity) => ({
        activity,
        health: healthById.get(activity.id) as ActivityHealth,
      }))
      .sort((a, b) => a.health.score - b.health.score)
      .slice(0, limit),
    bottlenecks: bottleneckAnalytics(state),
    recentHistory: startupTimeline(state)
      .filter((entry) => !entry.incomplete)
      .slice(0, limit),
    roadmap: roadmapAnalytics(state, today),
    improvements: improvementAnalytics(state, ALL_TIME, today),
    tasks: taskAnalytics(state, ALL_TIME, today),
    fiveS: {
      total: fiveS.total,
      completed: fiveS.completed,
      percentage: fiveS.total === 0 ? null : fiveS.percentage,
    },
  };
}
