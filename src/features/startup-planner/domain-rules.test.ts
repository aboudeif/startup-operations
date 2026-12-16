import { describe, expect, it } from "vitest";
import { DEFAULT_ACTIVITY_METRICS, STORAGE_SCHEMA } from "../../config/app-config";
import { assignmentsFor, createActivity, hasAccountable } from "./domain";
import { isQuotaError, parsePayload } from "./envelope";
import { isPlannerShape } from "./storage";

/**
 * M8 coverage: domain factory/RACI helpers and envelope payload
 * classification branches not pinned by the M1 storage tests.
 */

describe("createActivity", () => {
  it("fills every documentation field and metric default", () => {
    const activity = createActivity({ id: "a1", name: "A", typeId: "t1" });
    expect(activity).toMatchObject({
      description: "",
      trigger: "",
      inputs: "",
      outputs: "",
      expectedOutcome: "",
      executionSteps: "",
      warning: "green",
      wastes: [],
      flow: [],
      roles: [],
      subtasks: [],
      metrics: { ...DEFAULT_ACTIVITY_METRICS },
    });
  });

  it("does not share the metrics object between activities", () => {
    const first = createActivity({ id: "a1", name: "A", typeId: "t1" });
    const second = createActivity({ id: "a2", name: "B", typeId: "t1" });
    first.metrics.time = 99;
    expect(second.metrics.time).toBe(DEFAULT_ACTIVITY_METRICS.time);
  });

  it("lets explicit fields override defaults", () => {
    const activity = createActivity({
      id: "a1",
      name: "A",
      typeId: "t1",
      warning: "red",
      wastes: ["waiting"],
    });
    expect(activity.warning).toBe("red");
    expect(activity.wastes).toEqual(["waiting"]);
  });
});

describe("assignmentsFor / hasAccountable", () => {
  it("filters by RACI level", () => {
    const activity = createActivity({
      id: "a1",
      name: "A",
      typeId: "t1",
      roles: [
        { roleId: "r1", responsibility: "accountable" },
        { roleId: "r2", responsibility: "responsible" },
        { roleId: "r3", responsibility: "responsible" },
      ],
    });
    expect(assignmentsFor(activity, "responsible").map((a) => a.roleId)).toEqual(["r2", "r3"]);
    expect(assignmentsFor(activity, "informed")).toEqual([]);
    expect(hasAccountable(activity)).toBe(true);
    expect(hasAccountable(createActivity({ id: "a2", name: "B", typeId: "t1" }))).toBe(false);
  });
});

describe("parsePayload classification", () => {
  const legacy = JSON.stringify({ types: [], roles: [], activities: [] });

  it("accepts legacy raw data as schema v1, migrated", () => {
    expect(parsePayload(legacy, isPlannerShape)).toMatchObject({
      status: "valid",
      schemaVersion: STORAGE_SCHEMA.legacy,
      migrated: true,
    });
  });

  it("accepts the current envelope without migration", () => {
    const raw = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA.current,
      data: { types: [], activities: [] },
    });
    expect(parsePayload(raw, isPlannerShape)).toMatchObject({
      status: "valid",
      migrated: false,
    });
  });

  it("classifies malformed envelopes as corrupt, never valid", () => {
    const cases = [
      JSON.stringify({ schemaVersion: "5", data: { types: [] } }),
      JSON.stringify({ schemaVersion: 0, data: { types: [] } }),
      JSON.stringify({ schemaVersion: 2.5, data: { types: [] } }),
      JSON.stringify({ schemaVersion: STORAGE_SCHEMA.current }),
      JSON.stringify({ schemaVersion: STORAGE_SCHEMA.current, data: { nope: true } }),
      JSON.stringify({ schemaVersion: STORAGE_SCHEMA.current, data: null }),
      "[1,2,3]",
      "42",
      '"text"',
      "null",
      "{broken",
      "",
    ];
    for (const raw of cases) {
      expect(parsePayload(raw, isPlannerShape).status, raw).toBe("corrupt");
    }
  });

  it("classifies a newer schema as unsupported with its version", () => {
    const raw = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA.current + 1,
      data: { types: [] },
    });
    expect(parsePayload(raw, isPlannerShape)).toMatchObject({
      status: "unsupported",
      schemaVersion: STORAGE_SCHEMA.current + 1,
    });
  });
});

describe("isQuotaError", () => {
  it("recognizes the browser quota signals and nothing else", () => {
    expect(isQuotaError(Object.assign(new Error("x"), { name: "QuotaExceededError" }))).toBe(true);
    expect(
      isQuotaError(Object.assign(new Error("x"), { name: "NS_ERROR_DOM_QUOTA_REACHED" })),
    ).toBe(true);
    expect(isQuotaError(new Error("boom"))).toBe(false);
    expect(isQuotaError(null)).toBe(false);
    expect(isQuotaError("QuotaExceededError")).toBe(false);
  });
});
