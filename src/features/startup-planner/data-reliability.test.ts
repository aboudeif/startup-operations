import { describe, expect, it } from "vitest";
import { STORAGE_KEYS, WORKSPACE_RESTORE } from "../../config/app-config";
import { createEmptyFiveSState, createFiveSTask } from "./5sService";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";
import { preserveRawBackupResult, type StorageLike } from "./envelope";
import type { Workspace } from "./integrity";
import {
  aggregateSaveState,
  initialSaveState,
  recordRecovery,
  recordSaveResult,
} from "./save-state";
import { createStorageService, type WorkspaceBackupResult } from "./storage-service";
import { createMemoryStorage, quotaError } from "./test-storage";

/**
 * M10-D data-reliability regressions:
 * - B-27 backup preservation: never overwrite the original when the
 *   backup save fails; recovery state is explicit and preserved.
 * - B-28 partial workspace restore: transaction-like protocol
 *   (save current first, staging + manifest, rollback/recovery),
 *   with a failure injected at every phase and per document.
 * - B-29 per-document save state: never "Saved" when any required
 *   document's latest save failed.
 * (B-26 hydration is covered by e2e/hydration.spec.ts.)
 */

function workspaceFixture(activityName: string): Workspace {
  const planner = structuredClone(DEFAULT_STATE);
  const activity = createActivity({
    id: "a1",
    name: activityName,
    typeId: planner.types[0].id,
    roles: [{ roleId: planner.roles[0].id, responsibility: "accountable" }],
  });
  planner.activities = [activity];
  const fiveS = createEmptyFiveSState();
  fiveS.sort = [createFiveSTask(`Task for ${activityName}`, { sourceActivityId: activity.id })];
  return { planner, fiveS };
}

type ValidBackup = Extract<WorkspaceBackupResult, { status: "valid" }>;

function validatedBackup(workspace: Workspace, theme: "dark" | "light" = "light"): ValidBackup {
  const service = createStorageService(createMemoryStorage());
  const result = service.validateWorkspaceBackup(service.exportWorkspace(workspace, theme));
  if (result.status !== "valid") throw new Error("fixture backup must validate");
  return result;
}

/** Exact stored payloads for a saved current workspace + older backups. */
function seededDump(current: Workspace, older: Workspace): Record<string, string> {
  const storage = createMemoryStorage();
  const service = createStorageService(storage);
  service.saveWorkspace(current);
  service.preservePlannerBackup(service.exportPlanner(older.planner));
  // 5S backup slot holds a plain board envelope, as restore writes it.
  const fiveSBackup = createMemoryStorage();
  createStorageService(fiveSBackup).saveFiveS(older.fiveS);
  storage.setItem(STORAGE_KEYS.fiveSBackup, fiveSBackup.dump()[STORAGE_KEYS.fiveS]);
  storage.setItem(STORAGE_KEYS.theme, "dark");
  return storage.dump();
}

const TRANSACTION_KEYS = [
  STORAGE_KEYS.restoreManifest,
  STORAGE_KEYS.restoreStagingPlanner,
  STORAGE_KEYS.restoreStagingFiveS,
  STORAGE_KEYS.restoreRollbackPlanner,
  STORAGE_KEYS.restoreRollbackFiveS,
  STORAGE_KEYS.restoreRollbackPlannerBackup,
  STORAGE_KEYS.restoreRollbackFiveSBackup,
];

function expectNoTransactionKeys(dump: Record<string, string>) {
  for (const key of TRANSACTION_KEYS) expect(dump[key], key).toBeUndefined();
}

/** Fail only the first matching write (transient/quota-freed failure). */
function failOnce(predicate: (key: string) => boolean, error: unknown = quotaError()) {
  let failed = false;
  return (key: string) => {
    if (!failed && predicate(key)) {
      failed = true;
      return error;
    }
    return null;
  };
}

describe("B-29 per-document save state", () => {
  it("starts pending, never saved", () => {
    expect(aggregateSaveState(initialSaveState()).status).toBe("pending");
  });

  it("one document saved and the other pending is not Saved", () => {
    const state = recordSaveResult(initialSaveState(), "planner", { ok: true });
    expect(aggregateSaveState(state).status).toBe("pending");
    expect(aggregateSaveState(state).pendingDocuments).toEqual(["fiveS"]);
  });

  it("a later success on one document never masks the other's failure", () => {
    let state = initialSaveState();
    state = recordSaveResult(state, "planner", {
      ok: false,
      reason: "quota",
      error: quotaError(),
    });
    state = recordSaveResult(state, "fiveS", { ok: true });
    const aggregate = aggregateSaveState(state);
    expect(aggregate.status).toBe("error");
    expect(aggregate.failedDocuments).toEqual(["planner"]);
    expect(aggregate.lastSavedAt).toBeNull();
  });

  it("Saved requires both documents, with the latest save time", () => {
    const earlier = new Date("2026-12-16T10:00:00Z");
    const later = new Date("2026-12-16T10:01:00Z");
    let state = initialSaveState();
    state = recordSaveResult(state, "planner", { ok: true }, earlier);
    state = recordSaveResult(state, "fiveS", { ok: true }, later);
    const aggregate = aggregateSaveState(state);
    expect(aggregate.status).toBe("saved");
    expect(aggregate.lastSavedAt).toEqual(later);
  });

  it("recovery overrides saved, and clearing recovery returns to pending", () => {
    let state = initialSaveState();
    state = recordSaveResult(state, "planner", { ok: true });
    state = recordSaveResult(state, "fiveS", { ok: true });
    state = recordRecovery(state, "fiveS", true);
    expect(aggregateSaveState(state).status).toBe("recovery");
    state = recordRecovery(state, "fiveS", false);
    expect(aggregateSaveState(state).status).toBe("pending");
    state = recordSaveResult(state, "fiveS", { ok: true });
    expect(aggregateSaveState(state).status).toBe("saved");
  });
});

describe("B-27 backup preservation failures", () => {
  it("migration load reports failed backup preservation and leaves the original untouched", () => {
    const legacyRaw = JSON.stringify(workspaceFixture("Legacy").planner);
    const storage = createMemoryStorage(
      { [STORAGE_KEYS.planner]: legacyRaw },
      { failSetItem: (key) => (key === STORAGE_KEYS.plannerBackup ? quotaError() : null) },
    );
    const loaded = createStorageService(storage).load();
    expect(loaded.planner.status).toBe("valid");
    if (loaded.planner.status === "valid") {
      expect(loaded.planner.migrated).toBe(true);
      expect(loaded.planner.backupPreserved).toBe(false);
      expect(loaded.planner.raw).toBe(legacyRaw);
    }
    // The original is exactly where it was; nothing overwrote it.
    expect(storage.dump()[STORAGE_KEYS.planner]).toBe(legacyRaw);
    expect(storage.dump()[STORAGE_KEYS.plannerBackup]).toBeUndefined();
  });

  it("corrupt load with a failing backup write keeps the original in the main key", () => {
    const storage = createMemoryStorage(
      { [STORAGE_KEYS.fiveS]: "{damaged" },
      { failSetItem: (key) => (key === STORAGE_KEYS.fiveSBackup ? quotaError() : null) },
    );
    const loaded = createStorageService(storage).load();
    expect(loaded.fiveS.status).toBe("corrupt");
    if (loaded.fiveS.status === "corrupt") expect(loaded.fiveS.backupPreserved).toBe(false);
    expect(storage.dump()[STORAGE_KEYS.fiveS]).toBe("{damaged");
  });

  it("preserve results classify quota and verify the readback", () => {
    const quota = createMemoryStorage({}, { failWritesWith: quotaError() });
    expect(preserveRawBackupResult(quota, STORAGE_KEYS.plannerBackup, "raw")).toMatchObject({
      ok: false,
      reason: "quota",
    });
    // A store that silently drops writes must not report preservation.
    const dropping: StorageLike = {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(preserveRawBackupResult(dropping, STORAGE_KEYS.plannerBackup, "raw").ok).toBe(false);
  });
});

describe("B-28 workspace restore transaction", () => {
  const current = workspaceFixture("Current");
  const older = workspaceFixture("Older");
  const incoming = workspaceFixture("Incoming");

  it("commits both documents, preserves current in backup slots, cleans up", () => {
    const storage = createMemoryStorage(seededDump(current, older));
    const service = createStorageService(storage);
    const result = service.restoreWorkspaceBackup(validatedBackup(incoming), current);
    expect(result).toMatchObject({ ok: true, phase: "complete", recoveryPending: false });
    expect(result.backupPreserved).toEqual({ planner: true, fiveS: true });
    const loaded = service.load();
    expect(loaded.restoreRecovery.action).toBe("none");
    if (loaded.planner.status === "valid") {
      expect(loaded.planner.state.activities[0].name).toBe("Incoming");
    } else throw new Error("planner must load after restore");
    const plannerBackup = service.loadPlannerBackup();
    if (plannerBackup?.status === "valid") {
      expect(plannerBackup.state.activities[0].name).toBe("Current");
    } else throw new Error("planner backup must hold the replaced document");
    expect(storage.dump()[STORAGE_KEYS.theme]).toBe("light");
    expectNoTransactionKeys(storage.dump());
  });

  it("staging quota failure aborts before touching mains or backup slots", () => {
    const prior = seededDump(current, older);
    const storage = createMemoryStorage(prior, {
      failSetItem: (key) => (key === STORAGE_KEYS.restoreStagingFiveS ? quotaError() : null),
    });
    const result = createStorageService(storage).restoreWorkspaceBackup(
      validatedBackup(incoming),
      current,
    );
    expect(result).toMatchObject({
      ok: false,
      phase: "staging",
      failedDocument: "fiveS",
      rolledBack: true,
      recoveryPending: false,
    });
    expect(storage.dump()).toEqual(prior);
  });

  it("backup-preservation failure aborts and rolls the backup slots back (B-27)", () => {
    const prior = seededDump(current, older);
    const storage = createMemoryStorage(prior, {
      failSetItem: failOnce((key) => key === STORAGE_KEYS.fiveSBackup),
    });
    const result = createStorageService(storage).restoreWorkspaceBackup(
      validatedBackup(incoming),
      current,
    );
    expect(result).toMatchObject({
      ok: false,
      phase: "backup",
      failedDocument: "fiveS",
      rolledBack: true,
      recoveryPending: false,
    });
    // Mains never overwritten; the planner backup slot that was
    // already replaced is rolled back to the exact prior payload.
    expect(storage.dump()).toEqual(prior);
  });

  it("planner apply failure rolls everything back to the exact prior payloads", () => {
    const prior = seededDump(current, older);
    const storage = createMemoryStorage(prior, {
      failSetItem: failOnce((key) => key === STORAGE_KEYS.planner),
    });
    const result = createStorageService(storage).restoreWorkspaceBackup(
      validatedBackup(incoming),
      current,
    );
    expect(result).toMatchObject({
      ok: false,
      phase: "apply",
      failedDocument: "planner",
      rolledBack: true,
      recoveryPending: false,
    });
    expect(storage.dump()).toEqual(prior);
  });

  it("5S apply failure after planner applied rolls the planner back too", () => {
    const prior = seededDump(current, older);
    const storage = createMemoryStorage(prior, {
      failSetItem: failOnce((key) => key === STORAGE_KEYS.fiveS),
    });
    const result = createStorageService(storage).restoreWorkspaceBackup(
      validatedBackup(incoming),
      current,
    );
    expect(result).toMatchObject({
      ok: false,
      phase: "apply",
      failedDocument: "fiveS",
      rolledBack: true,
      recoveryPending: false,
    });
    // No half-restored workspace: exact prior mains, backups, theme.
    expect(storage.dump()).toEqual(prior);
  });

  it("snapshot read failure writes nothing", () => {
    const prior = seededDump(current, older);
    const storage = createMemoryStorage(prior, {
      failGetItem: (key) => (key === STORAGE_KEYS.planner ? new Error("storage blocked") : null),
    });
    const result = createStorageService(storage).restoreWorkspaceBackup(
      validatedBackup(incoming),
      current,
    );
    expect(result).toMatchObject({ ok: false, phase: "snapshot", rolledBack: true });
    expect(storage.dump()).toEqual(prior);
  });

  it("theme failure is reported but does not roll back the documents", () => {
    const storage = createMemoryStorage(seededDump(current, older), {
      failSetItem: (key) => (key === STORAGE_KEYS.theme ? quotaError() : null),
    });
    const service = createStorageService(storage);
    const result = service.restoreWorkspaceBackup(validatedBackup(incoming), current);
    expect(result.ok).toBe(true);
    expect(result.theme).toMatchObject({ ok: false, reason: "quota" });
    const loaded = service.load();
    if (loaded.planner.status === "valid") {
      expect(loaded.planner.state.activities[0].name).toBe("Incoming");
    } else throw new Error("planner must load after restore");
  });

  it("recovery options preserve the damaged payload and keep a valid backup", () => {
    const prior = seededDump(current, older);
    prior[STORAGE_KEYS.planner] = "{damaged planner";
    prior[STORAGE_KEYS.fiveS] = "{damaged 5s";
    delete prior[STORAGE_KEYS.fiveSBackup];
    const storage = createMemoryStorage(prior);
    const service = createStorageService(storage);
    const result = service.restoreWorkspaceBackup(validatedBackup(incoming), current, {
      preservePlannerRaw: "{damaged planner",
      preserveFiveSRaw: "{damaged 5s",
      keepExistingPlannerBackup: true,
    });
    expect(result.ok).toBe(true);
    // Valid planner backup kept; damaged 5S payload preserved.
    expect(storage.dump()[STORAGE_KEYS.plannerBackup]).toBe(prior[STORAGE_KEYS.plannerBackup]);
    expect(storage.dump()[STORAGE_KEYS.fiveSBackup]).toBe("{damaged 5s");
    expectNoTransactionKeys(storage.dump());
  });

  it("unavailable storage fails without claiming success", () => {
    const result = createStorageService(null).restoreWorkspaceBackup(
      validatedBackup(incoming),
      current,
    );
    expect(result).toMatchObject({ ok: false, phase: "snapshot", recoveryPending: false });
  });
});

describe("B-28 interrupted-restore recovery on load", () => {
  const current = workspaceFixture("Current");
  const older = workspaceFixture("Older");
  const incoming = workspaceFixture("Incoming");

  function manifest(phase: "prepared" | "applying"): string {
    return JSON.stringify({
      kind: WORKSPACE_RESTORE.kind,
      version: WORKSPACE_RESTORE.manifestVersion,
      phase,
      startedAt: new Date().toISOString(),
      priorTheme: "dark",
      prior: {
        plannerMain: true,
        fiveSMain: true,
        plannerBackup: true,
        fiveSBackup: true,
        plannerBackupOverwritten: true,
        fiveSBackupOverwritten: true,
      },
    });
  }

  it("rolls back a crash mid-apply to the exact prior workspace", () => {
    const prior = seededDump(current, older);
    const incomingDump = seededDump(incoming, older);
    const storage = createMemoryStorage({
      ...prior,
      // Crash after the planner main was applied, theme flipped,
      // backup slots already replaced with the current documents.
      [STORAGE_KEYS.planner]: incomingDump[STORAGE_KEYS.planner],
      [STORAGE_KEYS.theme]: "light",
      [STORAGE_KEYS.plannerBackup]: prior[STORAGE_KEYS.planner],
      [STORAGE_KEYS.restoreManifest]: manifest("applying"),
      [STORAGE_KEYS.restoreStagingPlanner]: incomingDump[STORAGE_KEYS.planner],
      [STORAGE_KEYS.restoreStagingFiveS]: incomingDump[STORAGE_KEYS.fiveS],
      [STORAGE_KEYS.restoreRollbackPlanner]: prior[STORAGE_KEYS.planner],
      [STORAGE_KEYS.restoreRollbackFiveS]: prior[STORAGE_KEYS.fiveS],
      [STORAGE_KEYS.restoreRollbackPlannerBackup]: prior[STORAGE_KEYS.plannerBackup],
      [STORAGE_KEYS.restoreRollbackFiveSBackup]: prior[STORAGE_KEYS.fiveSBackup],
    });
    const loaded = createStorageService(storage).load();
    expect(loaded.restoreRecovery).toEqual({ action: "rolled-back", recoveryPending: false });
    expect(storage.dump()).toEqual(prior);
    if (loaded.planner.status === "valid") {
      expect(loaded.planner.state.activities[0].name).toBe("Current");
    } else throw new Error("planner must load after rollback");
  });

  it("rolls back only backup slots for a crash before apply", () => {
    const prior = seededDump(current, older);
    const storage = createMemoryStorage({
      ...prior,
      [STORAGE_KEYS.plannerBackup]: prior[STORAGE_KEYS.planner],
      [STORAGE_KEYS.restoreManifest]: manifest("prepared"),
      [STORAGE_KEYS.restoreRollbackPlanner]: prior[STORAGE_KEYS.planner],
      [STORAGE_KEYS.restoreRollbackFiveS]: prior[STORAGE_KEYS.fiveS],
      [STORAGE_KEYS.restoreRollbackPlannerBackup]: prior[STORAGE_KEYS.plannerBackup],
      [STORAGE_KEYS.restoreRollbackFiveSBackup]: prior[STORAGE_KEYS.fiveSBackup],
    });
    const loaded = createStorageService(storage).load();
    expect(loaded.restoreRecovery.action).toBe("rolled-back");
    expect(storage.dump()).toEqual(prior);
  });

  it("cleans orphan staging keys when no manifest exists (committed restore)", () => {
    const prior = seededDump(current, older);
    const storage = createMemoryStorage({
      ...prior,
      [STORAGE_KEYS.restoreStagingPlanner]: "staged",
      [STORAGE_KEYS.restoreRollbackPlanner]: "rollback",
    });
    const loaded = createStorageService(storage).load();
    expect(loaded.restoreRecovery).toEqual({ action: "orphan-cleanup", recoveryPending: false });
    expect(storage.dump()).toEqual(prior);
  });

  it("a corrupt manifest blocks restore and overwrites nothing", () => {
    const prior = seededDump(current, older);
    const storage = createMemoryStorage({
      ...prior,
      [STORAGE_KEYS.restoreManifest]: "{not a manifest",
      [STORAGE_KEYS.restoreRollbackPlanner]: prior[STORAGE_KEYS.planner],
    });
    const service = createStorageService(storage);
    const loaded = service.load();
    expect(loaded.restoreRecovery).toEqual({ action: "failed", recoveryPending: true });
    const result = service.restoreWorkspaceBackup(validatedBackup(incoming), current);
    expect(result).toMatchObject({ ok: false, phase: "recovery", recoveryPending: true });
    expect(storage.dump()[STORAGE_KEYS.planner]).toBe(prior[STORAGE_KEYS.planner]);
    expect(storage.dump()[STORAGE_KEYS.restoreManifest]).toBe("{not a manifest");
  });

  it("failed rollback stays recovery-pending until a retry succeeds", () => {
    const prior = seededDump(current, older);
    const incomingDump = seededDump(incoming, older);
    let blockPlannerWrites = true;
    const storage = createMemoryStorage(
      {
        ...prior,
        [STORAGE_KEYS.planner]: incomingDump[STORAGE_KEYS.planner],
        [STORAGE_KEYS.restoreManifest]: manifest("applying"),
        [STORAGE_KEYS.restoreRollbackPlanner]: prior[STORAGE_KEYS.planner],
        [STORAGE_KEYS.restoreRollbackFiveS]: prior[STORAGE_KEYS.fiveS],
        [STORAGE_KEYS.restoreRollbackPlannerBackup]: prior[STORAGE_KEYS.plannerBackup],
        [STORAGE_KEYS.restoreRollbackFiveSBackup]: prior[STORAGE_KEYS.fiveSBackup],
      },
      {
        failSetItem: (key) =>
          blockPlannerWrites && key === STORAGE_KEYS.planner ? quotaError() : null,
      },
    );
    const service = createStorageService(storage);
    expect(service.load().restoreRecovery).toEqual({ action: "failed", recoveryPending: true });
    // Manifest + rollback snapshot survive for the retry.
    expect(storage.dump()[STORAGE_KEYS.restoreManifest]).toBeTruthy();
    expect(storage.dump()[STORAGE_KEYS.restoreRollbackPlanner]).toBe(prior[STORAGE_KEYS.planner]);

    blockPlannerWrites = false;
    expect(service.recoverPendingRestore()).toEqual({
      action: "rolled-back",
      recoveryPending: false,
    });
    expect(storage.dump()).toEqual(prior);
  });
});
