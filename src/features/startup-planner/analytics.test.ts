import { describe, expect, it } from "vitest";
import {
  actualVsExpected,
  handoffSummary,
  operationalHealth,
  roleLoad,
  wasteFrequency,
} from "./analytics";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";
import type { AppState } from "./types";

/**
 * M8 coverage: Reports calculations that bottleneck.test.ts did not
 * already pin down (role load, waste shares, handoff summary,
 * operational health, actual-vs-expected edge cases).
 */

function stateWith(activities: AppState["activities"]): AppState {
  return { ...structuredClone(DEFAULT_STATE), activities };
}

const documented = (id: string) =>
  createActivity({
    id,
    name: id,
    typeId: "t1",
    description: "Purpose",
    executionSteps: "Steps",
    expectedOutcome: "Outcome",
    roles: [
      { roleId: "r1", responsibility: "accountable" },
      { roleId: "r2", responsibility: "responsible" },
    ],
    subtasks: [
      {
        id: `${id}-s1`,
        title: "Step",
        ownerRoleId: "r2",
        status: "done",
        expectedOutput: "Out",
        notes: "Note",
      },
    ],
  });

describe("roleLoad", () => {
  it("counts assignments and open subtasks per role, most loaded first", () => {
    const state = stateWith([
      documented("a1"),
      createActivity({
        id: "a2",
        name: "a2",
        typeId: "t1",
        roles: [{ roleId: "r1", responsibility: "responsible" }],
        subtasks: [
          {
            id: "a2-s1",
            title: "Open",
            ownerRoleId: "r1",
            status: "active",
            expectedOutput: "",
            notes: "",
          },
          {
            id: "a2-s2",
            title: "Done",
            ownerRoleId: "r1",
            status: "done",
            expectedOutput: "",
            notes: "",
          },
        ],
      }),
    ]);
    const load = roleLoad(state);
    expect(load[0]).toMatchObject({
      roleId: "r1",
      activities: 2,
      accountable: 1,
      responsible: 1,
      subtasksOwned: 2,
      openSubtasksOwned: 1,
    });
    expect(load.find((entry) => entry.roleId === "r2")).toMatchObject({
      activities: 1,
      responsible: 1,
      subtasksOwned: 1,
      openSubtasksOwned: 0,
    });
    // Roles with no work are still listed with zeros.
    expect(load.find((entry) => entry.roleId === "r3")?.activities).toBe(0);
  });

  it("returns zeroed entries for an empty workspace", () => {
    expect(roleLoad(stateWith([])).every((entry) => entry.activities === 0)).toBe(true);
  });
});

describe("wasteFrequency", () => {
  it("reports counts and percent of activities, sorted descending", () => {
    const state = stateWith([
      createActivity({ id: "a1", name: "a1", typeId: "t1", wastes: ["waiting", "defects"] }),
      createActivity({ id: "a2", name: "a2", typeId: "t1", wastes: ["waiting"] }),
      createActivity({ id: "a3", name: "a3", typeId: "t1" }),
      createActivity({ id: "a4", name: "a4", typeId: "t1" }),
    ]);
    const wastes = wasteFrequency(state);
    expect(wastes[0]).toEqual({ waste: "waiting", count: 2, percentOfActivities: 50 });
    expect(wastes[1]).toEqual({ waste: "defects", count: 1, percentOfActivities: 25 });
    expect(wastes).toHaveLength(7);
  });

  it("is all zeros (never NaN) with no activities", () => {
    expect(
      wasteFrequency(stateWith([])).every(
        (entry) => entry.count === 0 && entry.percentOfActivities === 0,
      ),
    ).toBe(true);
  });
});

describe("handoffSummary", () => {
  it("averages scores and lists lowest first", () => {
    const summary = handoffSummary(
      stateWith([
        documented("a1"),
        createActivity({
          id: "a2",
          name: "a2",
          typeId: "t1",
        }),
      ]),
    );
    expect(summary.scores.map((score) => score.activityId)).toEqual(["a2", "a1"]);
    expect(summary.scores[1].score).toBe(100);
    expect(summary.averageScore).toBe(
      Math.round((summary.scores[0].score + summary.scores[1].score) / 2),
    );
  });

  it("reports a null average with no activities", () => {
    expect(handoffSummary(stateWith([]))).toEqual({ averageScore: null, scores: [] });
  });
});

describe("actualVsExpected", () => {
  it("handles a zero expected time without dividing by zero", () => {
    const activity = createActivity({ id: "a1", name: "a1", typeId: "t1" });
    activity.metrics = { ...activity.metrics, time: 2, expectedTime: 0 };
    expect(actualVsExpected(stateWith([activity]))).toEqual([
      {
        activityId: "a1",
        actualTime: 2,
        expectedTime: 0,
        varianceHours: 2,
        variancePercent: null,
      },
    ]);
  });
});

describe("operationalHealth", () => {
  it("summarizes an empty workspace without inventing a top waste or role", () => {
    expect(operationalHealth(stateWith([]))).toEqual({
      activities: 0,
      manualRisk: { healthy: 0, atRisk: 0, critical: 0 },
      detectedBottleneckActivities: 0,
      highSeverityFindings: 0,
      missingAccountable: 0,
      averageHandoffScore: null,
      topWaste: null,
      mostLoadedRoleId: null,
    });
  });

  it("separates manual risk from detected bottlenecks and names the top waste/role", () => {
    const critical = documented("a1");
    critical.warning = "red";
    critical.wastes = ["waiting"];
    const ownerless = createActivity({
      id: "a2",
      name: "a2",
      typeId: "t1",
      wastes: ["waiting"],
    });
    ownerless.metrics = { ...ownerless.metrics, efficiency: 10 };
    const health = operationalHealth(stateWith([critical, ownerless]));
    expect(health.manualRisk).toEqual({ healthy: 1, atRisk: 0, critical: 1 });
    expect(health.missingAccountable).toBe(1);
    expect(health.detectedBottleneckActivities).toBe(1);
    expect(health.topWaste).toMatchObject({ waste: "waiting", count: 2 });
    expect(health.mostLoadedRoleId).toBe("r1");
    expect(health.averageHandoffScore).not.toBeNull();
  });
});
