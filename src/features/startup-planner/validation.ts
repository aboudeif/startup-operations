import { METRIC_LIMITS } from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import type { Activity } from "./types";

export interface ActivityValidationErrors {
  name?: string;
  time?: string;
  cost?: string;
  efficiency?: string;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Validate an activity draft from the editor form. Returns a map of
 * field -> message; an empty map means the draft can be saved.
 */
export function validateActivity(
  draft: Pick<Activity, "name" | "metrics">,
): ActivityValidationErrors {
  const errors: ActivityValidationErrors = {};
  if (!draft.name.trim()) errors.name = STRINGS.validation.activityNameRequired;
  if (!isFiniteNumber(draft.metrics.time) || draft.metrics.time < METRIC_LIMITS.time.min) {
    errors.time = STRINGS.validation.timeInvalid;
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

export function sanitizeMetrics(metrics: unknown): Activity["metrics"] {
  const raw = (metrics ?? {}) as Partial<Activity["metrics"]>;
  return {
    time: sanitizeMetric(raw.time, METRIC_LIMITS.time),
    cost: sanitizeMetric(raw.cost, METRIC_LIMITS.cost),
    efficiency: sanitizeMetric(raw.efficiency, METRIC_LIMITS.efficiency),
  };
}

/** Trim an untrusted string, falling back when it is missing or blank. */
export function sanitizeName(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}
