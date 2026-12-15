import {
  BOTTLENECK_SETTING_LIMITS,
  BOTTLENECK_THRESHOLDS,
  DEFAULT_BOTTLENECK_SETTINGS,
} from "../../config/app-config";
import { assignmentsFor } from "./domain";
import type { Activity, AppState, BottleneckSettings } from "./types";

/**
 * Bottleneck engine (M3, docs/BOTTLENECK_RULES.md). Independent of React:
 * it takes the planner state and returns findings; the UI only renders
 * them (reason/investigation text lives in i18n-en.ts keyed by rule).
 *
 * Manual risk (the user's red/yellow/green status) and automatically
 * detected bottlenecks are kept separate via `source`, so Reports never
 * merges a human judgement with a computed flag.
 */

export type BottleneckRule =
  | "critical-status"
  | "low-efficiency"
  | "high-execution-time"
  | "missing-accountable";

export type BottleneckSeverity = "high" | "medium";
export type TimeBaseline = "expected" | "lane-median" | "user-absolute";

export interface BottleneckFinding {
  activityId: string;
  rule: BottleneckRule;
  /** manual = user-set risk status; detected = computed by a rule. */
  source: "manual" | "detected";
  severity: BottleneckSeverity;
  /** Measured value that triggered the rule (null for status/ownership). */
  metricValue: number | null;
  /** Threshold the metric was compared against (null when not numeric). */
  threshold: number | null;
  /** For high-execution-time: which baseline the threshold came from. */
  baseline?: TimeBaseline;
  /** Baseline value before the factor (expected hours / lane median). */
  baselineValue?: number;
}

/** Clamp untrusted/user-entered thresholds into their valid ranges. */
export function sanitizeBottleneckSettings(settings: unknown): BottleneckSettings {
  const raw = (
    settings && typeof settings === "object" ? settings : {}
  ) as Partial<BottleneckSettings>;
  const clamp = (value: unknown, limits: { min: number; max?: number }, fallback: number) => {
    const numeric = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(numeric)) return fallback;
    const floored = Math.max(limits.min, numeric);
    return limits.max === undefined ? floored : Math.min(limits.max, floored);
  };
  return {
    lowEfficiencyPercent: clamp(
      raw.lowEfficiencyPercent,
      BOTTLENECK_SETTING_LIMITS.lowEfficiencyPercent,
      DEFAULT_BOTTLENECK_SETTINGS.lowEfficiencyPercent,
    ),
    highTimeFactor: clamp(
      raw.highTimeFactor,
      BOTTLENECK_SETTING_LIMITS.highTimeFactor,
      DEFAULT_BOTTLENECK_SETTINGS.highTimeFactor,
    ),
    absoluteTimeHours:
      raw.absoluteTimeHours === null || raw.absoluteTimeHours === undefined
        ? null
        : clamp(
            raw.absoluteTimeHours,
            BOTTLENECK_SETTING_LIMITS.absoluteTimeHours,
            DEFAULT_BOTTLENECK_SETTINGS.absoluteTimeHours ?? 0,
          ),
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * High-execution-time check, baseline-aware. Priority:
 * 1. the activity's own expected duration, when set;
 * 2. the median time of same-lane peers (enough peers required);
 * 3. no baseline -> no finding. Unlike activities are never compared
 *    against a global average.
 * A user-defined absolute ceiling, when set, is checked independently.
 */
function highTimeFindings(
  activity: Activity,
  state: AppState,
  settings: BottleneckSettings,
): BottleneckFinding[] {
  const findings: BottleneckFinding[] = [];
  const time = activity.metrics.time;
  const severityFor = (threshold: number): BottleneckSeverity =>
    time > threshold * BOTTLENECK_THRESHOLDS.highSeverityTimeFactor ? "high" : "medium";

  let baseline: TimeBaseline | null = null;
  let baselineValue: number | null = null;
  if (activity.metrics.expectedTime !== null && activity.metrics.expectedTime > 0) {
    baseline = "expected";
    baselineValue = activity.metrics.expectedTime;
  } else {
    const peers = state.activities.filter(
      (peer) => peer.typeId === activity.typeId && peer.id !== activity.id,
    );
    if (peers.length >= BOTTLENECK_THRESHOLDS.minLanePeers) {
      baseline = "lane-median";
      baselineValue = median(peers.map((peer) => peer.metrics.time));
    }
  }

  if (baseline && baselineValue !== null && baselineValue > 0) {
    const threshold = baselineValue * settings.highTimeFactor;
    if (time > threshold) {
      findings.push({
        activityId: activity.id,
        rule: "high-execution-time",
        source: "detected",
        severity: severityFor(threshold),
        metricValue: time,
        threshold,
        baseline,
        baselineValue,
      });
    }
  }

  if (settings.absoluteTimeHours !== null && time > settings.absoluteTimeHours) {
    findings.push({
      activityId: activity.id,
      rule: "high-execution-time",
      source: "detected",
      severity: severityFor(settings.absoluteTimeHours),
      metricValue: time,
      threshold: settings.absoluteTimeHours,
      baseline: "user-absolute",
      baselineValue: settings.absoluteTimeHours,
    });
  }

  return findings;
}

/** Run every rule over the workspace. Findings are severity-sorted. */
export function detectBottlenecks(
  state: AppState,
  settings: BottleneckSettings = state.settings.bottleneck,
): BottleneckFinding[] {
  const findings: BottleneckFinding[] = [];

  for (const activity of state.activities) {
    if (activity.warning === "red") {
      findings.push({
        activityId: activity.id,
        rule: "critical-status",
        source: "manual",
        severity: "high",
        metricValue: null,
        threshold: null,
      });
    }

    if (activity.metrics.efficiency < settings.lowEfficiencyPercent) {
      findings.push({
        activityId: activity.id,
        rule: "low-efficiency",
        source: "detected",
        severity:
          activity.metrics.efficiency <
          settings.lowEfficiencyPercent * BOTTLENECK_THRESHOLDS.highSeverityEfficiencyFactor
            ? "high"
            : "medium",
        metricValue: activity.metrics.efficiency,
        threshold: settings.lowEfficiencyPercent,
      });
    }

    findings.push(...highTimeFindings(activity, state, settings));

    if (assignmentsFor(activity, "accountable").length === 0) {
      findings.push({
        activityId: activity.id,
        rule: "missing-accountable",
        source: "detected",
        severity: "medium",
        metricValue: 0,
        threshold: 1,
      });
    }
  }

  const severityRank: Record<BottleneckSeverity, number> = { high: 0, medium: 1 };
  return findings.sort(
    (a, b) =>
      severityRank[a.severity] - severityRank[b.severity] ||
      a.activityId.localeCompare(b.activityId) ||
      a.rule.localeCompare(b.rule),
  );
}

export interface BottleneckSummary {
  findings: BottleneckFinding[];
  manual: BottleneckFinding[];
  detected: BottleneckFinding[];
  /** Distinct activities with at least one detected finding. */
  detectedActivityIds: string[];
  /** Distinct activities the user marked critical. */
  manualActivityIds: string[];
}

export function summarizeBottlenecks(state: AppState): BottleneckSummary {
  const findings = detectBottlenecks(state);
  const manual = findings.filter((finding) => finding.source === "manual");
  const detected = findings.filter((finding) => finding.source === "detected");
  return {
    findings,
    manual,
    detected,
    detectedActivityIds: [...new Set(detected.map((finding) => finding.activityId))],
    manualActivityIds: [...new Set(manual.map((finding) => finding.activityId))],
  };
}
