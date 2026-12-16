import { describe, expect, it } from "vitest";
import { createRole } from "./documentation";
import { sanitizeState } from "./storage";
import { hasValidationErrors, validateActivity } from "./validation";

describe("sanitizeState", () => {
  it("trims names and clamps invalid imported metrics", () => {
    const state = sanitizeState({
      types: [{ id: "t1", name: "  Operations  ", color: "#10b981" }],
      roles: [{ id: "r1", name: "  Founder ", summary: "  Owns it. " }],
      pillars: ["Quality", 42, ""],
      activities: [
        {
          id: "a1",
          name: "  Ship orders ",
          typeId: "t1",
          warning: "purple",
          wastes: ["waiting", "nonsense"],
          metrics: { time: -3, cost: "not-a-number", efficiency: 250 },
          flow: ["a1", "a2", "a2", 7],
          roles: [
            { roleId: "r1", responsibility: "accountable" },
            { roleId: "r1", responsibility: "boss" },
          ],
          subtasks: [{ id: "s1", title: "  Pack  ", status: "doing", ownerRoleId: "" }],
        },
      ],
    });

    expect(state.types[0].name).toBe("Operations");
    expect(state.roles[0]).toEqual(createRole("r1", "Founder", "Owns it."));
    expect(state.pillars).toEqual(["Quality"]);
    const activity = state.activities[0];
    expect(activity.name).toBe("Ship orders");
    expect(activity.warning).toBe("green");
    expect(activity.wastes).toEqual(["waiting"]);
    expect(activity.metrics).toEqual({
      time: 0,
      expectedTime: null,
      cost: 0,
      efficiency: 100,
      frequency: null,
      measurementPeriod: "per-run",
    });
    // Schema v3 fields migrate to empty/defaults; currency defaults to EGP.
    expect(activity.trigger).toBe("");
    expect(activity.expectedOutcome).toBe("");
    expect(activity.subtasks[0].expectedOutput).toBe("");
    expect(state.settings.currency).toBe("EGP");
    expect(state.settings.bottleneck.lowEfficiencyPercent).toBe(50);
    expect(activity.flow).toEqual(["a2"]);
    expect(activity.roles).toEqual([{ roleId: "r1", responsibility: "accountable" }]);
    expect(activity.subtasks[0].title).toBe("Pack");
    expect(activity.subtasks[0].status).toBe("planned");
    expect(activity.subtasks[0].ownerRoleId).toBeNull();
  });

  it("falls back to defaults for missing or malformed data", () => {
    const state = sanitizeState(null);
    expect(state.types.length).toBeGreaterThan(0);
    expect(state.roles.length).toBeGreaterThan(0);
    expect(state.activities).toEqual([]);

    const withBlankActivity = sanitizeState({
      activities: [{ name: "   ", metrics: { efficiency: -20 } }],
    });
    expect(withBlankActivity.activities[0].name).toBe("Untitled Activity");
    expect(withBlankActivity.activities[0].metrics.efficiency).toBe(0);
    expect(withBlankActivity.activities[0].metrics.time).toBe(1);
  });

  it("respects intentionally empty lanes and roles", () => {
    const state = sanitizeState({ types: [], roles: [], activities: [] });
    expect(state.types).toEqual([]);
    expect(state.roles).toEqual([]);
  });
});

describe("validateActivity", () => {
  it("accepts a valid draft", () => {
    const errors = validateActivity({
      name: "Ship orders",
      metrics: {
        time: 0,
        expectedTime: null,
        cost: 0,
        efficiency: 100,
        frequency: null,
        measurementPeriod: "per-run",
      },
      subtasks: [
        {
          id: "s1",
          title: "Pack",
          ownerRoleId: null,
          status: "planned",
          expectedOutput: "",
          notes: "",
        },
      ],
    });
    expect(hasValidationErrors(errors)).toBe(false);
  });

  it("rejects blank names and out-of-range metrics", () => {
    const errors = validateActivity({
      name: "  ",
      metrics: {
        time: -1,
        expectedTime: -2,
        cost: Number.NaN,
        efficiency: 101,
        frequency: -1,
        measurementPeriod: "weekly",
      },
      subtasks: [
        {
          id: "s1",
          title: "  ",
          ownerRoleId: null,
          status: "planned",
          expectedOutput: "",
          notes: "",
        },
      ],
    });
    expect(errors.name).toBeTruthy();
    expect(errors.time).toBeTruthy();
    expect(errors.expectedTime).toBeTruthy();
    expect(errors.cost).toBeTruthy();
    expect(errors.efficiency).toBeTruthy();
    expect(errors.frequency).toBeTruthy();
    expect(errors.subtasks?.s1).toBeTruthy();
    expect(hasValidationErrors(errors)).toBe(true);
  });
});

describe("schema v3 migration (M2)", () => {
  it("loads pre-v3 data with documentation defaults and EGP currency", () => {
    const state = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000" }],
      roles: [],
      pillars: [],
      activities: [
        {
          id: "a1",
          name: "Old activity",
          typeId: "t1",
          description: "Purpose",
          warning: "green",
          wastes: [],
          metrics: { time: 2, cost: 100, efficiency: 70 },
          flow: [],
          roles: [],
          subtasks: [{ id: "s1", title: "Step", ownerRoleId: null, status: "planned", notes: "n" }],
        },
      ],
    });
    const activity = state.activities[0];
    expect(activity.trigger).toBe("");
    expect(activity.inputs).toBe("");
    expect(activity.outputs).toBe("");
    expect(activity.executionSteps).toBe("");
    expect(activity.metrics.expectedTime).toBeNull();
    expect(activity.metrics.frequency).toBeNull();
    expect(activity.metrics.measurementPeriod).toBe("per-run");
    expect(activity.subtasks[0].expectedOutput).toBe("");
    expect(state.settings.currency).toBe("EGP");
  });

  it("keeps a valid currency and rejects unknown ones", () => {
    expect(sanitizeState({ activities: [], settings: { currency: "USD" } }).settings.currency).toBe(
      "USD",
    );
    expect(sanitizeState({ activities: [], settings: { currency: "XXX" } }).settings.currency).toBe(
      "EGP",
    );
    expect(sanitizeState({ activities: [], settings: "junk" }).settings.currency).toBe("EGP");
  });

  it("sanitizes extended metrics", () => {
    const state = sanitizeState({
      activities: [
        {
          name: "A",
          metrics: {
            time: 1,
            expectedTime: "3",
            cost: 5,
            efficiency: 50,
            frequency: -4,
            measurementPeriod: "yearly",
          },
        },
        { name: "B", metrics: { expectedTime: "junk", frequency: 2, measurementPeriod: "weekly" } },
      ],
    });
    expect(state.activities[0].metrics.expectedTime).toBe(3);
    expect(state.activities[0].metrics.frequency).toBe(0);
    expect(state.activities[0].metrics.measurementPeriod).toBe("per-run");
    expect(state.activities[1].metrics.expectedTime).toBeNull();
    expect(state.activities[1].metrics.frequency).toBe(2);
    expect(state.activities[1].metrics.measurementPeriod).toBe("weekly");
  });
});
