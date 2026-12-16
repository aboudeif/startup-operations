import { describe, expect, it } from "vitest";
import { METRIC_LIMITS } from "../../config/app-config";
import { createActivity } from "./domain";
import {
  hasValidationErrors,
  sanitizeMetric,
  sanitizeMetrics,
  sanitizeName,
  sanitizeNullableMetric,
  validateActivity,
} from "./validation";

/** M8 coverage: metric sanitizers and editor validation boundaries. */

describe("sanitizeMetric", () => {
  const limits = { min: 0, max: 100, default: 80 };
  it("falls back to the default for missing or non-finite values", () => {
    for (const value of [null, undefined, "", "abc", Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(sanitizeMetric(value, limits)).toBe(80);
    }
  });
  it("clamps to [min, max] and coerces numeric strings", () => {
    expect(sanitizeMetric(-5, limits)).toBe(0);
    expect(sanitizeMetric(250, limits)).toBe(100);
    expect(sanitizeMetric("42", limits)).toBe(42);
    expect(sanitizeMetric(0, limits)).toBe(0);
  });
  it("applies no ceiling when max is not configured", () => {
    expect(sanitizeMetric(10_000, { min: 0, default: 1 })).toBe(10_000);
  });
});

describe("sanitizeNullableMetric", () => {
  it("keeps unset values null instead of inventing a number", () => {
    for (const value of [null, undefined, "", "abc", Number.NaN]) {
      expect(sanitizeNullableMetric(value, { min: 0 })).toBeNull();
    }
  });
  it("clamps present values to the minimum", () => {
    expect(sanitizeNullableMetric(-2, { min: 0 })).toBe(0);
    expect(sanitizeNullableMetric("3.5", { min: 0 })).toBe(3.5);
  });
});

describe("sanitizeMetrics", () => {
  it("defaults a missing metrics object entirely", () => {
    expect(sanitizeMetrics(undefined)).toEqual({
      time: METRIC_LIMITS.time.default,
      expectedTime: null,
      cost: METRIC_LIMITS.cost.default,
      efficiency: METRIC_LIMITS.efficiency.default,
      frequency: null,
      measurementPeriod: "per-run",
    });
  });
  it("rejects unknown measurement periods but keeps valid ones", () => {
    expect(sanitizeMetrics({ measurementPeriod: "yearly" }).measurementPeriod).toBe("per-run");
    expect(sanitizeMetrics({ measurementPeriod: "weekly" }).measurementPeriod).toBe("weekly");
  });
});

describe("sanitizeName", () => {
  it("trims real names and falls back for blank/non-string values", () => {
    expect(sanitizeName("  Ops  ", "Fallback")).toBe("Ops");
    expect(sanitizeName("   ", "Fallback")).toBe("Fallback");
    expect(sanitizeName(42, "Fallback")).toBe("Fallback");
    expect(sanitizeName(null, "Fallback")).toBe("Fallback");
  });
});

describe("validateActivity boundaries", () => {
  const draft = () => createActivity({ id: "a1", name: "Activity", typeId: "t1" });

  it("accepts efficiency at both ends of the range", () => {
    for (const efficiency of [0, 100]) {
      const activity = draft();
      activity.metrics = { ...activity.metrics, efficiency };
      expect(hasValidationErrors(validateActivity(activity))).toBe(false);
    }
  });

  it("flags each invalid field independently", () => {
    const activity = draft();
    activity.name = "  ";
    activity.metrics = {
      time: -1,
      expectedTime: -1,
      cost: Number.NaN,
      efficiency: 101,
      frequency: -1,
      measurementPeriod: "per-run",
    };
    const errors = validateActivity(activity);
    expect(Object.keys(errors).sort()).toEqual([
      "cost",
      "efficiency",
      "expectedTime",
      "frequency",
      "name",
      "time",
    ]);
  });

  it("reports blank subtask titles by subtask ID and only those", () => {
    const activity = draft();
    activity.subtasks = [
      {
        id: "s1",
        title: "Real step",
        ownerRoleId: null,
        status: "planned",
        expectedOutput: "",
        notes: "",
      },
      {
        id: "s2",
        title: "   ",
        ownerRoleId: null,
        status: "planned",
        expectedOutput: "",
        notes: "",
      },
    ];
    const errors = validateActivity(activity);
    expect(Object.keys(errors.subtasks ?? {})).toEqual(["s2"]);
    expect(hasValidationErrors(errors)).toBe(true);
  });

  it("accepts null expected time and frequency (not tracked)", () => {
    const activity = draft();
    activity.metrics = { ...activity.metrics, expectedTime: null, frequency: null };
    expect(validateActivity(activity)).toEqual({});
  });
});
