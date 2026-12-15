import { describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "./constants";
import {
  activitiesWithoutAccountable,
  createActivity,
  metricTotalsByPeriod,
  raciIssues,
  roleDistribution,
  subtaskCompletion,
} from "./domain";
import type { AppState } from "./types";

const state = (): AppState => structuredClone(DEFAULT_STATE);

describe("raciIssues", () => {
  it("flags missing accountable and missing responsible", () => {
    const activity = createActivity({ id: "a1", name: "A", typeId: "t1" });
    expect(raciIssues(activity).map((issue) => issue.code)).toEqual([
      "missing-accountable",
      "missing-responsible",
    ]);
  });

  it("flags multiple accountable but accepts exactly one plus responsible", () => {
    const multi = createActivity({
      id: "a1",
      name: "A",
      typeId: "t1",
      roles: [
        { roleId: "r1", responsibility: "accountable" },
        { roleId: "r2", responsibility: "accountable" },
        { roleId: "r3", responsibility: "responsible" },
      ],
    });
    expect(raciIssues(multi)).toEqual([{ code: "multiple-accountable", count: 2 }]);

    const ok = createActivity({
      id: "a2",
      name: "B",
      typeId: "t1",
      roles: [
        { roleId: "r1", responsibility: "accountable" },
        { roleId: "r2", responsibility: "responsible" },
        { roleId: "r3", responsibility: "responsible" },
      ],
    });
    expect(raciIssues(ok)).toEqual([]);
  });
});

describe("unassigned + role distribution", () => {
  it("lists activities without accountable and counts per role", () => {
    const planner = state();
    planner.activities = [
      createActivity({
        id: "a1",
        name: "Owned",
        typeId: "t1",
        roles: [
          { roleId: "r1", responsibility: "accountable" },
          { roleId: "r2", responsibility: "responsible" },
        ],
        subtasks: [
          {
            id: "s1",
            title: "Step",
            ownerRoleId: "r2",
            status: "done",
            expectedOutput: "",
            notes: "",
          },
        ],
      }),
      createActivity({ id: "a2", name: "Ownerless", typeId: "t1" }),
    ];
    expect(activitiesWithoutAccountable(planner).map((a) => a.id)).toEqual(["a2"]);
    const distribution = roleDistribution(planner);
    const founder = distribution.find((entry) => entry.role.id === "r1");
    const product = distribution.find((entry) => entry.role.id === "r2");
    expect(founder?.byLevel.accountable).toBe(1);
    expect(product?.byLevel.responsible).toBe(1);
    expect(product?.subtasksOwned).toBe(1);
    expect(distribution.find((entry) => entry.role.id === "r3")?.activities).toBe(0);
  });
});

describe("subtaskCompletion", () => {
  it("reports percent, and null with no subtasks", () => {
    const activity = createActivity({
      id: "a1",
      name: "A",
      typeId: "t1",
      subtasks: [
        {
          id: "s1",
          title: "One",
          ownerRoleId: null,
          status: "done",
          expectedOutput: "",
          notes: "",
        },
        {
          id: "s2",
          title: "Two",
          ownerRoleId: null,
          status: "active",
          expectedOutput: "",
          notes: "",
        },
        {
          id: "s3",
          title: "Three",
          ownerRoleId: null,
          status: "planned",
          expectedOutput: "",
          notes: "",
        },
      ],
    });
    expect(subtaskCompletion(activity)).toEqual({ done: 1, total: 3, percent: 33 });
    expect(
      subtaskCompletion(createActivity({ id: "a2", name: "B", typeId: "t1" })).percent,
    ).toBeNull();
  });
});

describe("metricTotalsByPeriod", () => {
  it("never sums unlike periods and loads only frequency-tracked activities", () => {
    const weekly = createActivity({
      id: "a1",
      name: "Weekly",
      typeId: "t1",
      metrics: {
        time: 2,
        expectedTime: 1,
        cost: 100,
        efficiency: 50,
        frequency: 3,
        measurementPeriod: "weekly",
      },
    });
    const weeklyUntracked = createActivity({
      id: "a2",
      name: "Weekly untracked",
      typeId: "t1",
      metrics: {
        time: 1,
        expectedTime: null,
        cost: 50,
        efficiency: 90,
        frequency: null,
        measurementPeriod: "weekly",
      },
    });
    const monthly = createActivity({
      id: "a3",
      name: "Monthly",
      typeId: "t1",
      metrics: {
        time: 10,
        expectedTime: null,
        cost: 900,
        efficiency: 80,
        frequency: 1,
        measurementPeriod: "monthly",
      },
    });
    const totals = metricTotalsByPeriod([weekly, weeklyUntracked, monthly]);
    expect(totals.map((t) => t.period)).toEqual(["weekly", "monthly"]);
    expect(totals[0]).toMatchObject({
      activities: 2,
      timePerRun: 3,
      costPerRun: 150,
      frequencyTracked: 1,
      periodTimeLoad: 6,
      periodCostLoad: 300,
    });
    expect(totals[1]).toMatchObject({ activities: 1, timePerRun: 10, periodTimeLoad: 10 });
  });

  it("returns no groups for no activities", () => {
    expect(metricTotalsByPeriod([])).toEqual([]);
  });
});
