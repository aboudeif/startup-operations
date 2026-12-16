import { describe, expect, it } from "vitest";
import { STORAGE_KEYS, STORAGE_SCHEMA } from "../../config/app-config";
import { createStorageService } from "./storage-service";
import { createMemoryStorage } from "./test-storage";

/**
 * M8: explicit migration tests for every supported schema version
 * (docs/STORAGE_SCHEMA.md). Each older payload must load losslessly —
 * entities preserved, newer fields defaulted — and report `migrated`.
 * CI runs these with the unit suite (see .github/workflows/ci.yml).
 */

const legacyPlanner = {
  types: [{ id: "t1", name: "Operations", color: "#10b981" }],
  roles: [{ id: "r1", name: "Founder", summary: "Owns it" }],
  pillars: ["Reliability"],
  activities: [
    {
      id: "a1",
      name: "Fulfil order",
      typeId: "t1",
      description: "Ship it",
      warning: "yellow",
      wastes: ["waiting"],
      metrics: { time: 2, cost: 100, efficiency: 70 },
      flow: [],
      roles: [{ roleId: "r1", responsibility: "accountable" }],
      subtasks: [{ id: "s1", title: "Pack", ownerRoleId: "r1", status: "active", notes: "Box" }],
    },
  ],
};

const legacyFiveS = {
  sort: [
    {
      id: "task1",
      title: "Clear bench",
      completed: true,
      createdAt: "2026-12-01T09:00:00.000Z",
      updatedAt: "2026-12-02T09:00:00.000Z",
    },
  ],
  setInOrder: [],
  shine: [],
  standardize: [],
  sustain: [],
};

function envelope(schemaVersion: number, data: unknown): string {
  return JSON.stringify({
    schemaVersion,
    appVersion: "1.0.0",
    exportedAt: "2026-12-01T00:00:00.000Z",
    data,
  });
}

function loadWith(plannerRaw: string, fiveSRaw: string) {
  const storage = createMemoryStorage({
    [STORAGE_KEYS.planner]: plannerRaw,
    [STORAGE_KEYS.fiveS]: fiveSRaw,
  });
  return createStorageService(storage).load();
}

describe("schema migrations v1 -> v14 (M8-M20, final verification)", () => {
  it("current schema is v14", () => {
    expect(STORAGE_SCHEMA.current).toBe(14);
  });

  it("v1 raw planner + 5S (pre-envelope) migrate losslessly with defaults", () => {
    const { planner, fiveS } = loadWith(JSON.stringify(legacyPlanner), JSON.stringify(legacyFiveS));
    expect(planner.status).toBe("valid");
    expect(fiveS.status).toBe("valid");
    if (planner.status !== "valid" || fiveS.status !== "valid") return;
    expect(planner.migrated).toBe(true);
    expect(fiveS.migrated).toBe(true);
    const activity = planner.state.activities[0];
    expect(activity.name).toBe("Fulfil order");
    // v3 documentation + extended metrics default in.
    expect(activity.trigger).toBe("");
    expect(activity.expectedOutcome).toBe("");
    expect(activity.metrics).toMatchObject({
      time: 2,
      cost: 100,
      efficiency: 70,
      expectedTime: null,
      frequency: null,
      measurementPeriod: "per-run",
    });
    expect(activity.subtasks[0]).toMatchObject({ title: "Pack", expectedOutput: "" });
    // v3 currency + v4 bottleneck thresholds default in.
    expect(planner.state.settings.currency).toBe("EGP");
    expect(planner.state.settings.bottleneck.lowEfficiencyPercent).toBeGreaterThan(0);
    // v6 startup context defaults in empty; old work is untouched.
    expect(planner.state.profile.name).toBe("");
    expect(planner.state.products).toEqual([]);
    expect(activity.customerOutcomeIds).toEqual([]);
    expect(activity.productPillarIds).toEqual([]);
    // v5 completedAt estimated from updatedAt; owner/due/priority default.
    expect(fiveS.state.sort[0]).toMatchObject({
      title: "Clear bench",
      completed: true,
      completedAt: "2026-12-02T09:00:00.000Z",
      ownerRoleId: null,
      dueDate: null,
      priority: "medium",
    });
  });

  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])(
    "v%i envelope migrates and preserves entities",
    (version) => {
      const { planner, fiveS } = loadWith(
        envelope(version, legacyPlanner),
        envelope(version, legacyFiveS),
      );
      expect(planner.status).toBe("valid");
      expect(fiveS.status).toBe("valid");
      if (planner.status !== "valid" || fiveS.status !== "valid") return;
      expect(planner.migrated).toBe(true);
      expect(planner.state.activities.map((a) => a.id)).toEqual(["a1"]);
      expect(planner.state.roles.map((r) => r.id)).toEqual(["r1"]);
      expect(fiveS.state.sort.map((t) => t.id)).toEqual(["task1"]);
    },
  );

  it("v13 improvement without rootCause migrates to unrecorded cause (M20)", () => {
    const v13Planner = {
      ...legacyPlanner,
      improvements: [
        {
          id: "imp1",
          title: "Speed up packing",
          sourceKind: "activity",
          sourceActivityId: "a1",
          sourceActivityNameSnapshot: "Fulfil order",
          problem: "Slow",
          proposedAction: "Automate labels",
          status: "in-progress",
          createdAt: "2026-12-01T09:00:00.000Z",
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
      ],
    };
    const { planner } = loadWith(envelope(13, v13Planner), envelope(13, legacyFiveS));
    expect(planner.status).toBe("valid");
    if (planner.status !== "valid") return;
    expect(planner.migrated).toBe(true);
    expect(planner.state.improvements[0]).toMatchObject({
      title: "Speed up packing",
      problem: "Slow",
      rootCause: "",
    });
  });

  it("current envelope loads without migration and round-trips exactly", () => {
    const storage = createMemoryStorage();
    const service = createStorageService(storage);
    const first = loadWith(JSON.stringify(legacyPlanner), JSON.stringify(legacyFiveS));
    if (first.planner.status !== "valid" || first.fiveS.status !== "valid") {
      throw new Error("fixture must load");
    }
    expect(service.savePlanner(first.planner.state).ok).toBe(true);
    expect(service.saveFiveS(first.fiveS.state).ok).toBe(true);
    const reloaded = service.load();
    expect(reloaded.planner.status).toBe("valid");
    expect(reloaded.fiveS.status).toBe("valid");
    if (reloaded.planner.status !== "valid" || reloaded.fiveS.status !== "valid") return;
    expect(reloaded.planner.migrated).toBe(false);
    expect(reloaded.fiveS.migrated).toBe(false);
    expect(reloaded.planner.state).toEqual(first.planner.state);
    expect(reloaded.fiveS.state).toEqual(first.fiveS.state);
  });

  it("a newer-than-current schema is unsupported, never mangled", () => {
    const { planner } = loadWith(
      envelope(STORAGE_SCHEMA.current + 1, legacyPlanner),
      JSON.stringify(legacyFiveS),
    );
    expect(planner.status).toBe("unsupported");
    if (planner.status === "unsupported") {
      expect(planner.schemaVersion).toBe(STORAGE_SCHEMA.current + 1);
    }
  });
});
