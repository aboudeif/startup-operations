import { DEFAULT_ACTIVITY_METRICS, MEASUREMENT_PERIODS } from "../../config/app-config";
import type { Activity, AppState, MeasurementPeriod, ResponsibilityLevel, Role } from "./types";

/**
 * Core domain operations for the planner (M2): RACI rules, subtask
 * completion, and metric aggregation. React-free and storage-free so the
 * rules are unit-testable and shared by the editor, Setup, and Reports.
 */

/** A blank activity with every documentation field present (schema v3). */
export function createActivity(
  partial: Partial<Activity> & Pick<Activity, "id" | "name" | "typeId">,
): Activity {
  return {
    description: "",
    objective: "",
    trigger: "",
    inputs: "",
    outputs: "",
    expectedOutcome: "",
    executionSteps: "",
    warning: "green",
    wastes: [],
    metrics: { ...DEFAULT_ACTIVITY_METRICS },
    flow: [],
    roles: [],
    subtasks: [],
    customerOutcomeIds: [],
    productPillarIds: [],
    productIds: [],
    sopIds: [],
    flowSteps: [],
    nextExecutionDate: "",
    reviewDate: "",
    ...partial,
  };
}

export function assignmentsFor(activity: Activity, level: ResponsibilityLevel) {
  return activity.roles.filter((assignment) => assignment.responsibility === level);
}

export type RaciIssueCode = "missing-accountable" | "multiple-accountable" | "missing-responsible";

export interface RaciIssue {
  code: RaciIssueCode;
  /** Number of assignments at the level the issue is about. */
  count: number;
}

/**
 * RACI invariants for one activity: exactly one Accountable (owns the
 * outcome) and at least one Responsible (executes). Violations are
 * warnings, not save blockers — a half-modelled activity is still data —
 * but the editor, Setup, and Reports all surface them.
 */
export function raciIssues(activity: Activity): RaciIssue[] {
  const issues: RaciIssue[] = [];
  const accountable = assignmentsFor(activity, "accountable").length;
  if (accountable === 0) issues.push({ code: "missing-accountable", count: 0 });
  if (accountable > 1) issues.push({ code: "multiple-accountable", count: accountable });
  const responsible = assignmentsFor(activity, "responsible").length;
  if (responsible === 0) issues.push({ code: "missing-responsible", count: 0 });
  return issues;
}

export function hasAccountable(activity: Activity): boolean {
  return assignmentsFor(activity, "accountable").length > 0;
}

/** Activities nobody owns: no Accountable assignment at all. */
export function activitiesWithoutAccountable(state: AppState): Activity[] {
  return state.activities.filter((activity) => !hasAccountable(activity));
}

export interface RoleDistributionEntry {
  role: Role;
  /** Activities the role is assigned to at any RACI level. */
  activities: number;
  byLevel: Record<ResponsibilityLevel, number>;
  /** Subtasks whose owner role is this role. */
  subtasksOwned: number;
}

/** How responsibilities are spread across roles (Setup + Reports). */
export function roleDistribution(state: AppState): RoleDistributionEntry[] {
  return state.roles.map((role) => {
    const byLevel: Record<ResponsibilityLevel, number> = {
      accountable: 0,
      responsible: 0,
      consulted: 0,
      informed: 0,
    };
    let activities = 0;
    let subtasksOwned = 0;
    for (const activity of state.activities) {
      const assignment = activity.roles.find((item) => item.roleId === role.id);
      if (assignment) {
        activities += 1;
        byLevel[assignment.responsibility] += 1;
      }
      subtasksOwned += activity.subtasks.filter(
        (subtask) => subtask.ownerRoleId === role.id,
      ).length;
    }
    return { role, activities, byLevel, subtasksOwned };
  });
}

export interface SubtaskCompletion {
  done: number;
  total: number;
  /** 0-100, or null when the activity has no subtasks. */
  percent: number | null;
}

export function subtaskCompletion(activity: Activity): SubtaskCompletion {
  const total = activity.subtasks.length;
  const done = activity.subtasks.filter((subtask) => subtask.status === "done").length;
  return { done, total, percent: total === 0 ? null : Math.round((done / total) * 100) };
}

export interface PeriodMetricTotals {
  period: MeasurementPeriod;
  activities: number;
  /** Sum of per-run actual time for activities in this period. */
  timePerRun: number;
  /** Sum of per-run cost for activities in this period. */
  costPerRun: number;
  /** Activities in this period whose frequency is tracked. */
  frequencyTracked: number;
  /**
   * Period load: sum of time x frequency (and cost x frequency) over
   * frequency-tracked activities only. Null when none are tracked, so a
   * partial load is never presented as a complete one without its count.
   */
  periodTimeLoad: number | null;
  periodCostLoad: number | null;
}

/**
 * Aggregate metrics WITHOUT mixing unlike units: activities are grouped
 * by measurement period and only totalled within their group. Efficiency
 * is deliberately not aggregated here (a mean of self-assessments across
 * unlike activities is not a meaningful total; Reports shows it per
 * activity).
 */
export function metricTotalsByPeriod(activities: Activity[]): PeriodMetricTotals[] {
  return MEASUREMENT_PERIODS.flatMap((period) => {
    const group = activities.filter((activity) => activity.metrics.measurementPeriod === period);
    if (group.length === 0) return [];
    const tracked = group.filter((activity) => activity.metrics.frequency !== null);
    return [
      {
        period,
        activities: group.length,
        timePerRun: group.reduce((sum, activity) => sum + activity.metrics.time, 0),
        costPerRun: group.reduce((sum, activity) => sum + activity.metrics.cost, 0),
        frequencyTracked: tracked.length,
        periodTimeLoad:
          tracked.length === 0
            ? null
            : tracked.reduce(
                (sum, activity) => sum + activity.metrics.time * (activity.metrics.frequency ?? 0),
                0,
              ),
        periodCostLoad:
          tracked.length === 0
            ? null
            : tracked.reduce(
                (sum, activity) => sum + activity.metrics.cost * (activity.metrics.frequency ?? 0),
                0,
              ),
      },
    ];
  });
}
