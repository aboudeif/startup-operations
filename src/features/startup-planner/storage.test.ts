import { describe, expect, it } from "vitest";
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
    expect(state.roles[0]).toEqual({ id: "r1", name: "Founder", summary: "Owns it." });
    expect(state.pillars).toEqual(["Quality"]);
    const activity = state.activities[0];
    expect(activity.name).toBe("Ship orders");
    expect(activity.warning).toBe("green");
    expect(activity.wastes).toEqual(["waiting"]);
    expect(activity.metrics).toEqual({ time: 0, cost: 0, efficiency: 100 });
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
      metrics: { time: 0, cost: 0, efficiency: 100 },
    });
    expect(hasValidationErrors(errors)).toBe(false);
  });

  it("rejects blank names and out-of-range metrics", () => {
    const errors = validateActivity({
      name: "  ",
      metrics: { time: -1, cost: Number.NaN, efficiency: 101 },
    });
    expect(errors.name).toBeTruthy();
    expect(errors.time).toBeTruthy();
    expect(errors.cost).toBeTruthy();
    expect(errors.efficiency).toBeTruthy();
    expect(hasValidationErrors(errors)).toBe(true);
  });
});
