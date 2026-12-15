import {
  DEFAULT_MEASUREMENT_PERIOD,
  MEASUREMENT_PERIODS,
  METRIC_LIMITS,
} from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import type { Activity } from "./types";

export interface ActivityValidationErrors {
  name?: string;
  time?: string;
  expectedTime?: string;
  cost?: string;
  efficiency?: string;
  frequency?: string;
  /** Subtask ID -> message (blank titles block saving, B-09). */
  subtasks?: Record<string, string>;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Validate an activity draft from the editor form. Returns a map of
 * field -> message; an empty map means the draft can be saved.
 */
export function validateActivity(
  draft: Pick<Activity, "name" | "metrics" | "subtasks">,
): ActivityValidationErrors {
  const errors: ActivityValidationErrors = {};
  if (!draft.name.trim()) errors.name = STRINGS.validation.activityNameRequired;
  if (!isFiniteNumber(draft.metrics.time) || draft.metrics.time < METRIC_LIMITS.time.min) {
    errors.time = STRINGS.validation.timeInvalid;
  }
  if (
    draft.metrics.expectedTime !== null &&
    (!isFiniteNumber(draft.metrics.expectedTime) ||
      draft.metrics.expectedTime < METRIC_LIMITS.expectedTime.min)
  ) {
    errors.expectedTime = STRINGS.validation.expectedTimeInvalid;
  }
  if (!isFiniteNumber(draft.metrics.cost) || draft.metrics.cost < METRIC_LIMITS.cost.min) {
    errors.cost = STRINGS.validation.costInvalid;
  }
  if (
    !isFiniteNumber(draft.metrics.efficiency) ||
    draft.metrics.efficiency < METRIC_LIMITS.efficiency.min ||
    draft.metrics.efficiency > METRIC_LIMITS.efficiency.max
  ) {
    errors.efficiency = STRINGS.validation.efficiencyInvalid;
  }
  if (
    draft.metrics.frequency !== null &&
    (!isFiniteNumber(draft.metrics.frequency) ||
      draft.metrics.frequency < METRIC_LIMITS.frequency.min)
  ) {
    errors.frequency = STRINGS.validation.frequencyInvalid;
  }
  const subtaskErrors: Record<string, string> = {};
  for (const subtask of draft.subtasks) {
    if (!subtask.title.trim()) {
      subtaskErrors[subtask.id] = STRINGS.validation.subtaskTitleRequired;
    }
  }
  if (Object.keys(subtaskErrors).length > 0) errors.subtasks = subtaskErrors;
  return errors;
}

export function hasValidationErrors(errors: ActivityValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}

/**
 * Coerce an untrusted metric value (imported JSON, old storage) into the
 * valid range: non-finite values fall back to the default, the rest are
 * clamped to [min, max] when a max is configured.
 */
export function sanitizeMetric(
  value: unknown,
  limits: { min: number; max?: number; default: number },
): number {
  if (value === null || value === undefined || value === "") return limits.default;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return limits.default;
  const floored = Math.max(limits.min, numeric);
  return limits.max === undefined ? floored : Math.min(limits.max, floored);
}

/**
 * Nullable metric (expected time, frequency): missing/blank/non-finite
 * stays null ("not set") instead of inventing a number; present values
 * are clamped to the valid range.
 */
export function sanitizeNullableMetric(value: unknown, limits: { min: number }): number | null {
  if (value === null || value === undefined || value === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return null;
  return Math.max(limits.min, numeric);
}

export function sanitizeMetrics(metrics: unknown): Activity["metrics"] {
  const raw = (metrics ?? {}) as Partial<Activity["metrics"]>;
  return {
    time: sanitizeMetric(raw.time, METRIC_LIMITS.time),
    expectedTime: sanitizeNullableMetric(raw.expectedTime, METRIC_LIMITS.expectedTime),
    cost: sanitizeMetric(raw.cost, METRIC_LIMITS.cost),
    efficiency: sanitizeMetric(raw.efficiency, METRIC_LIMITS.efficiency),
    frequency: sanitizeNullableMetric(raw.frequency, METRIC_LIMITS.frequency),
    measurementPeriod: MEASUREMENT_PERIODS.includes(
      raw.measurementPeriod as (typeof MEASUREMENT_PERIODS)[number],
    )
      ? (raw.measurementPeriod as Activity["metrics"]["measurementPeriod"])
      : DEFAULT_MEASUREMENT_PERIOD,
  };
}

/** Trim an untrusted string, falling back when it is missing or blank. */
export function sanitizeName(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}
