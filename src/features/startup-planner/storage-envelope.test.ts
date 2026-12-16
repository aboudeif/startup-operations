import { describe, expect, it } from "vitest";
import { APP_CONFIG, STORAGE_KEYS, STORAGE_SCHEMA } from "../../config/app-config";
import { createEmptyFiveSState, loadFiveS, loadFiveSBackup, saveFiveSState } from "./5sService";
import { DEFAULT_STATE } from "./constants";
import { createRole } from "./documentation";
import { serializeEnvelope } from "./envelope";
import sampleWorkspace from "./fixtures/sample-workspace.json";
import {
  clearPlannerStorage,
  loadPlanner,
  loadPlannerBackup,
  parsePlannerPayload,
  savePlanner,
  toPlannerState,
} from "./storage";
import { createMemoryStorage, quotaError } from "./test-storage";
import type { AppState } from "./types";

const legacyPlannerRaw = JSON.stringify(sampleWorkspace.planner);
const legacyFiveSRaw = JSON.stringify(sampleWorkspace.fiveS);

describe("planner storage envelope + migration (M1)", () => {
  it("reports none when nothing is stored", () => {
    expect(loadPlanner(createMemoryStorage()).status).toBe("none");
  });

  it("migrates v1.0.0 raw data losslessly and preserves the original as backup", () => {
    const storage = createMemoryStorage({ [STORAGE_KEYS.planner]: legacyPlannerRaw });
    const result = loadPlanner(storage);
    expect(result.status).toBe("valid");
    if (result.status !== "valid") return;
    expect(result.migrated).toBe(true);
    expect(result.issueCount).toBe(0);
    expect(result.state.activities).toHaveLength(sampleWorkspace.planner.activities.length);
    expect(result.state.activities.map((a) => a.id)).toEqual(
      sampleWorkspace.planner.activities.map((a) => a.id),
    );
    expect(result.state.types).toEqual(sampleWorkspace.planner.types);
    expect(result.state.roles).toEqual(
      sampleWorkspace.planner.roles.map((role) => createRole(role.id, role.name, role.summary)),
    );
    // Original raw payload preserved before autosave upgrades it.
    expect(storage.dump()[STORAGE_KEYS.plannerBackup]).toBe(legacyPlannerRaw);
    // Main key untouched by load itself.
    expect(storage.dump()[STORAGE_KEYS.planner]).toBe(legacyPlannerRaw);
  });

  it("migrates from the legacy key when the current key is absent", () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.legacyPlanner[0]]: legacyPlannerRaw,
    });
    const result = loadPlanner(storage);
    expect(result.status).toBe("valid");
    if (result.status === "valid") {
      expect(result.sourceKey).toBe(STORAGE_KEYS.legacyPlanner[0]);
      expect(result.migrated).toBe(true);
    }
  });

  it("saves in the current envelope and loads it back without migration", () => {
    const storage = createMemoryStorage();
    const state = toPlannerState(sampleWorkspace.planner).state;
    expect(savePlanner(state, storage)).toEqual({ ok: true });
    const stored = JSON.parse(storage.dump()[STORAGE_KEYS.planner]);
    expect(stored.schemaVersion).toBe(STORAGE_SCHEMA.current);
    expect(stored.appVersion).toBe(APP_CONFIG.version);
    expect(typeof stored.exportedAt).toBe("string");
    expect(stored.data).toEqual(state);

    const result = loadPlanner(storage);
    expect(result.status).toBe("valid");
    if (result.status === "valid") {
      expect(result.migrated).toBe(false);
      expect(result.state).toEqual(state);
    }
  });

  it("classifies corrupt JSON as corrupt, preserves it, and never substitutes defaults", () => {
    const corrupt = "{not json!!";
    const storage = createMemoryStorage({ [STORAGE_KEYS.planner]: corrupt });
    const result = loadPlanner(storage);
    expect(result.status).toBe("corrupt");
    if (result.status === "corrupt") {
      expect(result.raw).toBe(corrupt);
      expect(result.backupPreserved).toBe(true);
    }
    // Load must not overwrite the user's payload.
    expect(storage.dump()[STORAGE_KEYS.planner]).toBe(corrupt);
    expect(storage.dump()[STORAGE_KEYS.plannerBackup]).toBe(corrupt);
  });

  it("classifies wrong-shape JSON as corrupt (import safety)", () => {
    for (const raw of ["{}", "42", '"hello"', "[]", '{"unrelated":true}']) {
      expect(parsePlannerPayload(raw).status).toBe("corrupt");
    }
  });

  it("classifies a newer schema version as unsupported and preserves it", () => {
    const future = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA.current + 1,
      appVersion: "9.9.9",
      exportedAt: "2030-01-01T00:00:00.000Z",
      data: sampleWorkspace.planner,
    });
    const storage = createMemoryStorage({ [STORAGE_KEYS.planner]: future });
    const result = loadPlanner(storage);
    expect(result.status).toBe("unsupported");
    if (result.status === "unsupported") {
      expect(result.schemaVersion).toBe(STORAGE_SCHEMA.current + 1);
      expect(result.backupPreserved).toBe(true);
    }
    expect(storage.dump()[STORAGE_KEYS.planner]).toBe(future);
  });

  it("accepts a schema v1 envelope and an old raw export on import", () => {
    const v1Envelope = JSON.stringify({
      schemaVersion: 1,
      appVersion: "1.0.0",
      exportedAt: "2026-12-01T00:00:00.000Z",
      data: sampleWorkspace.planner,
    });
    const fromEnvelope = parsePlannerPayload(v1Envelope);
    expect(fromEnvelope.status).toBe("valid");
    if (fromEnvelope.status === "valid") expect(fromEnvelope.migrated).toBe(true);

    const fromRaw = parsePlannerPayload(legacyPlannerRaw);
    expect(fromRaw.status).toBe("valid");
    if (fromRaw.status === "valid") {
      expect(toPlannerState(fromRaw.data).state.activities).toHaveLength(
        sampleWorkspace.planner.activities.length,
      );
    }
  });

  it("repairs broken references on load and preserves the original", () => {
    const broken: AppState = {
      ...structuredClone(DEFAULT_STATE),
      activities: [
        {
          id: "a1",
          name: "Broken refs",
          typeId: "missing-lane",
          description: "",
          objective: "",
          trigger: "",
          inputs: "",
          outputs: "",
          expectedOutcome: "",
          executionSteps: "",
          warning: "green",
          wastes: [],
          metrics: {
            time: 1,
            expectedTime: null,
            cost: 0,
            efficiency: 80,
            frequency: null,
            measurementPeriod: "per-run",
          },
          flow: ["ghost-activity", "a1"],
          roles: [{ roleId: "ghost-role", responsibility: "accountable" }],
          subtasks: [
            {
              id: "s1",
              title: "Sub",
              ownerRoleId: "ghost-role",
              status: "planned",
              expectedOutput: "",
              notes: "",
            },
          ],
          customerOutcomeIds: [],
          productPillarIds: [],
          productIds: [],
          sopIds: [],
          flowSteps: [],
          nextExecutionDate: "",
          reviewDate: "",
        },
      ],
    };
    const raw = serializeEnvelope(broken);
    const storage = createMemoryStorage({ [STORAGE_KEYS.planner]: raw });
    const result = loadPlanner(storage);
    expect(result.status).toBe("valid");
    if (result.status !== "valid") return;
    expect(result.issueCount).toBeGreaterThan(0);
    const activity = result.state.activities[0];
    expect(result.state.types.some((t) => t.id === activity.typeId)).toBe(true);
    expect(activity.flow).toEqual([]);
    expect(activity.roles).toEqual([]);
    expect(activity.subtasks[0].ownerRoleId).toBeNull();
    expect(storage.dump()[STORAGE_KEYS.plannerBackup]).toBe(raw);
  });

  it("restores a valid backup and reports an unusable one honestly", () => {
    const good = createMemoryStorage({ [STORAGE_KEYS.plannerBackup]: legacyPlannerRaw });
    const restored = loadPlannerBackup(good);
    expect(restored?.status).toBe("valid");
    if (restored?.status === "valid") {
      expect(restored.state.activities.length).toBeGreaterThan(0);
    }

    const bad = createMemoryStorage({ [STORAGE_KEYS.plannerBackup]: "{broken" });
    expect(loadPlannerBackup(bad)?.status).toBe("corrupt");
    expect(loadPlannerBackup(createMemoryStorage())).toBeNull();
  });

  it("reports quota failures instead of throwing or pretending success", () => {
    const storage = createMemoryStorage({}, { failWritesWith: quotaError() });
    const result = savePlanner(structuredClone(DEFAULT_STATE), storage);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("quota");
  });

  it("clearPlannerStorage keeps the backup unless explicitly included", () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.planner]: legacyPlannerRaw,
      [STORAGE_KEYS.legacyPlanner[0]]: legacyPlannerRaw,
      [STORAGE_KEYS.plannerBackup]: legacyPlannerRaw,
    });
    clearPlannerStorage(storage);
    expect(storage.dump()[STORAGE_KEYS.planner]).toBeUndefined();
    expect(storage.dump()[STORAGE_KEYS.legacyPlanner[0]]).toBeUndefined();
    expect(storage.dump()[STORAGE_KEYS.plannerBackup]).toBe(legacyPlannerRaw);
    clearPlannerStorage(storage, { includeBackup: true });
    expect(storage.dump()[STORAGE_KEYS.plannerBackup]).toBeUndefined();
  });
});

describe("5S storage envelope + migration (M1)", () => {
  it("migrates v1.0.0 raw board losslessly and preserves the original", () => {
    const storage = createMemoryStorage({ [STORAGE_KEYS.fiveS]: legacyFiveSRaw });
    const result = loadFiveS(storage);
    expect(result.status).toBe("valid");
    if (result.status !== "valid") return;
    expect(result.migrated).toBe(true);
    expect(result.state.sort).toHaveLength(sampleWorkspace.fiveS.sort.length);
    expect(result.state.sort[0].sourceActivityId).toBe("act-receive-stock");
    expect(storage.dump()[STORAGE_KEYS.fiveSBackup]).toBe(legacyFiveSRaw);
  });

  it("classifies corrupt 5S data and preserves it instead of emptying the board", () => {
    const storage = createMemoryStorage({ [STORAGE_KEYS.fiveS]: "not-json" });
    const result = loadFiveS(storage);
    expect(result.status).toBe("corrupt");
    expect(storage.dump()[STORAGE_KEYS.fiveS]).toBe("not-json");
    expect(storage.dump()[STORAGE_KEYS.fiveSBackup]).toBe("not-json");
  });

  it("saves in the envelope, loads back, and reports quota failures", () => {
    const storage = createMemoryStorage();
    expect(saveFiveSState(createEmptyFiveSState(), storage)).toEqual({ ok: true });
    const stored = JSON.parse(storage.dump()[STORAGE_KEYS.fiveS]);
    expect(stored.schemaVersion).toBe(STORAGE_SCHEMA.current);
    expect(loadFiveS(storage).status).toBe("valid");

    const full = createMemoryStorage({}, { failWritesWith: quotaError() });
    const result = saveFiveSState(createEmptyFiveSState(), full);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("quota");
  });

  it("restores a valid 5S backup", () => {
    const storage = createMemoryStorage({ [STORAGE_KEYS.fiveSBackup]: legacyFiveSRaw });
    const backup = loadFiveSBackup(storage);
    expect(backup?.status).toBe("valid");
    if (backup?.status === "valid") expect(backup.state.sustain).toHaveLength(1);
  });
});
