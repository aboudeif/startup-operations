import { HANDOFF_WEIGHTS } from "../../config/app-config";
import { summarizeBottlenecks } from "./bottleneck";
import { WASTE_LABELS } from "./constants";
import { assignmentsFor, roleDistribution, subtaskCompletion } from "./domain";
import type { Activity, AppState, WasteKey } from "./types";

/**
 * Operational analytics for Reports (M3): handoff readiness, actual vs
 * expected, waste frequency, role load, and the operational health /
 * risk summaries. React-free; formulas are documented in
 * docs/HANDOFF_READINESS.md and docs/BOTTLENECK_RULES.md and shown to
 * the user in the UI.
 */

export type HandoffCriterion = keyof typeof HANDOFF_WEIGHTS;

export interface HandoffScore {
  activityId: string;
  /** 0-100 weighted score. */
  score: number;
  /** Points earned per criterion (max = HANDOFF_WEIGHTS[criterion]). */
  earned: Record<HandoffCriterion, number>;
}

const hasText = (value: string) => value.trim().length > 0;

/**
 * Handoff readiness for one activity. Criteria (weights in app-config):
 * - accountable: exactly one Accountable = full, several = half, none = 0
 * - responsible: at least one Responsible = full
 * - description: purpose/description written
 * - instructions: execution steps written, or any subtask has notes
 * - expectedOutputs: expected outcome or outputs written
 * - subtaskDocumentation: share of subtasks with BOTH expected output
 *   and notes (0 when there are no subtasks)
 * - statusClarity: risk status and subtask progress do not contradict
 *   (not critical-with-everything-done, not healthy-with-nothing-started)
 */
export function handoffReadiness(activity: Activity): HandoffScore {
  const accountableCount = assignmentsFor(activity, "accountable").length;
  const completion = subtaskCompletion(activity);
  const documentedSubtasks = activity.subtasks.filter(
    (subtask) => hasText(subtask.expectedOutput) && hasText(subtask.notes),
  ).length;
  const statusContradiction =
    (activity.warning === "red" && completion.percent === 100) ||
    (activity.warning === "green" &&
      completion.total > 0 &&
      completion.done === 0 &&
      activity.subtasks.every((subtask) => subtask.status === "planned"));

  const earned: Record<HandoffCriterion, number> = {
    accountable:
      accountableCount === 1
        ? HANDOFF_WEIGHTS.accountable
        : accountableCount > 1
          ? HANDOFF_WEIGHTS.accountable / 2
          : 0,
    responsible:
      assignmentsFor(activity, "responsible").length > 0 ? HANDOFF_WEIGHTS.responsible : 0,
    description: hasText(activity.description) ? HANDOFF_WEIGHTS.description : 0,
    instructions:
      hasText(activity.executionSteps) ||
      activity.subtasks.some((subtask) => hasText(subtask.notes))
        ? HANDOFF_WEIGHTS.instructions
        : 0,
    expectedOutputs:
      hasText(activity.expectedOutcome) || hasText(activity.outputs)
        ? HANDOFF_WEIGHTS.expectedOutputs
        : 0,
    subtaskDocumentation:
      completion.total === 0
        ? 0
        : (documentedSubtasks / completion.total) * HANDOFF_WEIGHTS.subtaskDocumentation,
    statusClarity: statusContradiction ? 0 : HANDOFF_WEIGHTS.statusClarity,
  };

  return {
    activityId: activity.id,
    score: Math.round(Object.values(earned).reduce((sum, value) => sum + value, 0)),
    earned,
  };
}

export interface HandoffSummary {
  /** Mean score across activities (null when there are none). */
  averageScore: number | null;
  scores: HandoffScore[];
}

export function handoffSummary(state: AppState): HandoffSummary {
  const scores = state.activities.map(handoffReadiness).sort((a, b) => a.score - b.score);
  return {
    averageScore:
      scores.length === 0
        ? null
        : Math.round(scores.reduce((sum, entry) => sum + entry.score, 0) / scores.length),
    scores,
  };
}

export interface ActualVsExpectedRow {
  activityId: string;
  actualTime: number;
  expectedTime: number;
  /** actual - expected, hours (positive = over target). */
  varianceHours: number;
  /** Variance as percent of expected (null when expected is 0). */
  variancePercent: number | null;
}

/** Only activities with an expected duration can be compared honestly. */
export function actualVsExpected(state: AppState): ActualVsExpectedRow[] {
  return state.activities
    .filter((activity) => activity.metrics.expectedTime !== null)
    .map((activity) => {
      const expectedTime = activity.metrics.expectedTime ?? 0;
      const varianceHours = activity.metrics.time - expectedTime;
      return {
        activityId: activity.id,
        actualTime: activity.metrics.time,
        expectedTime,
        varianceHours,
        variancePercent:
          expectedTime === 0 ? null : Math.round((varianceHours / expectedTime) * 100),
      };
    })
    .sort((a, b) => b.varianceHours - a.varianceHours);
}

export interface WasteFrequencyEntry {
  waste: WasteKey;
  count: number;
  /** Percent of activities carrying this waste tag. */
  percentOfActivities: number;
}

export function wasteFrequency(state: AppState): WasteFrequencyEntry[] {
  const total = state.activities.length;
  return (Object.keys(WASTE_LABELS) as WasteKey[])
    .map((waste) => {
      const count = state.activities.filter((activity) => activity.wastes.includes(waste)).length;
      return {
        waste,
        count,
        percentOfActivities: total === 0 ? 0 : Math.round((count / total) * 100),
      };
    })
    .sort((a, b) => b.count - a.count);
}

export interface RoleLoadEntry {
  roleId: string;
  activities: number;
  accountable: number;
  responsible: number;
  subtasksOwned: number;
  openSubtasksOwned: number;
}

export function roleLoad(state: AppState): RoleLoadEntry[] {
  return roleDistribution(state)
    .map((entry) => ({
      roleId: entry.role.id,
      activities: entry.activities,
      accountable: entry.byLevel.accountable,
      responsible: entry.byLevel.responsible,
      subtasksOwned: entry.subtasksOwned,
      openSubtasksOwned: state.activities
        .flatMap((activity) => activity.subtasks)
        .filter((subtask) => subtask.ownerRoleId === entry.role.id && subtask.status !== "done")
        .length,
    }))
    .sort((a, b) => b.activities - a.activities || b.openSubtasksOwned - a.openSubtasksOwned);
}

export interface OperationalHealth {
  activities: number;
  /** Manual risk status counts (user judgement). */
  manualRisk: { healthy: number; atRisk: number; critical: number };
  /** Distinct activities with detected bottlenecks (computed). */
  detectedBottleneckActivities: number;
  highSeverityFindings: number;
  missingAccountable: number;
  averageHandoffScore: number | null;
  topWaste: WasteFrequencyEntry | null;
  mostLoadedRoleId: string | null;
}

export function operationalHealth(state: AppState): OperationalHealth {
  const bottlenecks = summarizeBottlenecks(state);
  const wastes = wasteFrequency(state);
  const load = roleLoad(state);
  return {
    activities: state.activities.length,
    manualRisk: {
      healthy: state.activities.filter((activity) => activity.warning === "green").length,
      atRisk: state.activities.filter((activity) => activity.warning === "yellow").length,
      critical: state.activities.filter((activity) => activity.warning === "red").length,
    },
    detectedBottleneckActivities: bottlenecks.detectedActivityIds.length,
    highSeverityFindings: bottlenecks.findings.filter((finding) => finding.severity === "high")
      .length,
    missingAccountable: bottlenecks.detected.filter(
      (finding) => finding.rule === "missing-accountable",
    ).length,
    averageHandoffScore: handoffSummary(state).averageScore,
    topWaste: wastes[0] && wastes[0].count > 0 ? wastes[0] : null,
    mostLoadedRoleId: load[0] && load[0].activities > 0 ? load[0].roleId : null,
  };
}
