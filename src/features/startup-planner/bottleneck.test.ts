import { describe, expect, it } from "vitest";
import { actualVsExpected, handoffReadiness, operationalHealth, wasteFrequency } from "./analytics";
import { detectBottlenecks, sanitizeBottleneckSettings, summarizeBottlenecks } from "./bottleneck";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";
import type { Activity, AppState } from "./types";

const owned = (activity: Activity): Activity => ({
  ...activity,
  roles: [
    { roleId: "r1", responsibility: "accountable" },
    { roleId: "r2", responsibility: "responsible" },
  ],
});

const stateWith = (activities: Activity[]): AppState => ({
  ...structuredClone(DEFAULT_STATE),
  activities,
});

describe("detectBottlenecks", () => {
  it("separates manual critical status from detected findings", () => {
    const state = stateWith([
      owned(
        createActivity({
          id: "a1",
          name: "Critical but efficient",
          typeId: "t1",
          warning: "red",
          metrics: {
            time: 1,
            expectedTime: null,
            cost: 0,
            efficiency: 90,
            frequency: null,
            measurementPeriod: "per-run",
          },
        }),
      ),
    ]);
    const summary = summarizeBottlenecks(state);
    expect(summary.manual.map((f) => f.rule)).toEqual(["critical-status"]);
    expect(summary.detected).toEqual([]);
  });

  it("flags low efficiency with value, threshold, and severity", () => {
    const state = stateWith([
      owned(
        createActivity({
          id: "a1",
          name: "Weak",
          typeId: "t1",
          metrics: {
            time: 1,
            expectedTime: null,
            cost: 0,
            efficiency: 20,
            frequency: null,
            measurementPeriod: "per-run",
          },
        }),
      ),
      owned(
        createActivity({
          id: "a2",
          name: "Borderline",
          typeId: "t1",
          metrics: {
            time: 1,
            expectedTime: null,
            cost: 0,
            efficiency: 40,
            frequency: null,
            measurementPeriod: "per-run",
          },
        }),
      ),
    ]);
    const findings = detectBottlenecks(state).filter((f) => f.rule === "low-efficiency");
    expect(findings).toHaveLength(2);
    expect(findings.find((f) => f.activityId === "a1")).toMatchObject({
      severity: "high",
      metricValue: 20,
      threshold: 50,
    });
    expect(findings.find((f) => f.activityId === "a2")?.severity).toBe("medium");
  });

  it("uses expected duration as the time baseline before lane median", () => {
    const slow = owned(
      createActivity({
        id: "a1",
        name: "Over target",
        typeId: "t1",
        metrics: {
          time: 4,
          expectedTime: 2,
          cost: 0,
          efficiency: 90,
          frequency: null,
          measurementPeriod: "per-run",
        },
      }),
    );
    const peers = ["a2", "a3"].map((id) =>
      owned(
        createActivity({
          id,
          name: id,
          typeId: "t1",
          metrics: {
            time: 10,
            expectedTime: null,
            cost: 0,
            efficiency: 90,
            frequency: null,
            measurementPeriod: "per-run",
          },
        }),
      ),
    );
    const finding = detectBottlenecks(stateWith([slow, ...peers])).find(
      (f) => f.activityId === "a1" && f.rule === "high-execution-time",
    );
    expect(finding).toMatchObject({
      baseline: "expected",
      baselineValue: 2,
      threshold: 3,
      metricValue: 4,
    });
  });

  it("falls back to lane median and never compares across lanes or globally", () => {
    const mk = (id: string, typeId: string, time: number) =>
      owned(
        createActivity({
          id,
          name: id,
          typeId,
          metrics: {
            time,
            expectedTime: null,
            cost: 0,
            efficiency: 90,
            frequency: null,
            measurementPeriod: "per-run",
          },
        }),
      );
    // Lane t1 median of peers (1, 1) = 1 -> 3h exceeds 1.5x.
    // Lane t2 has a single 100h activity with no peers -> no baseline, no finding.
    const state = stateWith([
      mk("a1", "t1", 3),
      mk("a2", "t1", 1),
      mk("a3", "t1", 1),
      mk("a4", "t2", 100),
    ]);
    const findings = detectBottlenecks(state).filter((f) => f.rule === "high-execution-time");
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      activityId: "a1",
      baseline: "lane-median",
      baselineValue: 1,
      threshold: 1.5,
    });
  });

  it("honours user thresholds including the absolute ceiling", () => {
    const state = stateWith([
      owned(
        createActivity({
          id: "a1",
          name: "Long",
          typeId: "t1",
          metrics: {
            time: 8,
            expectedTime: null,
            cost: 0,
            efficiency: 60,
            frequency: null,
            measurementPeriod: "per-run",
          },
        }),
      ),
    ]);
    state.settings.bottleneck = {
      lowEfficiencyPercent: 70,
      highTimeFactor: 1.5,
      absoluteTimeHours: 6,
    };
    const findings = detectBottlenecks(state);
    expect(findings.map((f) => f.rule).sort()).toEqual(["high-execution-time", "low-efficiency"]);
    expect(findings.find((f) => f.rule === "high-execution-time")).toMatchObject({
      baseline: "user-absolute",
      threshold: 6,
    });
  });

  it("flags missing accountable", () => {
    const state = stateWith([createActivity({ id: "a1", name: "Ownerless", typeId: "t1" })]);
    expect(detectBottlenecks(state)).toContainEqual(
      expect.objectContaining({ rule: "missing-accountable", metricValue: 0, threshold: 1 }),
    );
  });

  it("sanitizes threshold settings", () => {
    expect(sanitizeBottleneckSettings(null)).toEqual({
      lowEfficiencyPercent: 50,
      highTimeFactor: 1.5,
      absoluteTimeHours: null,
    });
    expect(
      sanitizeBottleneckSettings({
        lowEfficiencyPercent: 250,
        highTimeFactor: 0.5,
        absoluteTimeHours: -3,
      }),
    ).toEqual({ lowEfficiencyPercent: 100, highTimeFactor: 1, absoluteTimeHours: 0 });
  });
});

describe("handoffReadiness", () => {
  it("scores a fully documented activity at 100", () => {
    const activity = owned(
      createActivity({
        id: "a1",
        name: "Documented",
        typeId: "t1",
        description: "Purpose",
        executionSteps: "Steps",
        expectedOutcome: "Outcome",
        subtasks: [
          {
            id: "s1",
            title: "Step",
            ownerRoleId: "r2",
            status: "active",
            expectedOutput: "Out",
            notes: "How",
          },
        ],
      }),
    );
    expect(handoffReadiness(activity).score).toBe(100);
  });

  it("scores an undocumented ownerless activity near zero and halves multiple accountable", () => {
    const bare = createActivity({ id: "a1", name: "Bare", typeId: "t1" });
    // Only status clarity (healthy, no subtasks) is earned.
    expect(handoffReadiness(bare).score).toBe(5);

    const multi = createActivity({
      id: "a2",
      name: "Multi",
      typeId: "t1",
      roles: [
        { roleId: "r1", responsibility: "accountable" },
        { roleId: "r2", responsibility: "accountable" },
      ],
    });
    expect(handoffReadiness(multi).earned.accountable).toBe(10);
  });
});

describe("analytics summaries", () => {
  it("compares actual vs expected only where expected exists", () => {
    const state = stateWith([
      owned(
        createActivity({
          id: "a1",
          name: "Over",
          typeId: "t1",
          metrics: {
            time: 6,
            expectedTime: 4,
            cost: 0,
            efficiency: 80,
            frequency: null,
            measurementPeriod: "per-run",
          },
        }),
      ),
      owned(createActivity({ id: "a2", name: "No target", typeId: "t1" })),
    ]);
    expect(actualVsExpected(state)).toEqual([
      { activityId: "a1", actualTime: 6, expectedTime: 4, varianceHours: 2, variancePercent: 50 },
    ]);
  });

  it("computes waste frequency and operational health", () => {
    const state = stateWith([
      owned(
        createActivity({
          id: "a1",
          name: "A",
          typeId: "t1",
          warning: "red",
          wastes: ["waiting", "defects"],
        }),
      ),
      owned(
        createActivity({
          id: "a2",
          name: "B",
          typeId: "t1",
          warning: "yellow",
          wastes: ["waiting"],
        }),
      ),
    ]);
    const wastes = wasteFrequency(state);
    expect(wastes[0]).toEqual({ waste: "waiting", count: 2, percentOfActivities: 100 });
    const health = operationalHealth(state);
    expect(health.manualRisk).toEqual({ healthy: 0, atRisk: 1, critical: 1 });
    expect(health.missingAccountable).toBe(0);
    expect(health.topWaste?.waste).toBe("waiting");
  });
});
