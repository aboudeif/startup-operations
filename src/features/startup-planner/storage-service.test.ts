import { describe, expect, it } from "vitest";
import { STORAGE_KEYS, STORAGE_SCHEMA, WORKSPACE_BACKUP } from "../../config/app-config";
import { createEmptyFiveSState, createFiveSTask } from "./5sService";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";
import { validateWorkspace } from "./integrity";
import { backupFilename, createStorageService, validateWorkspaceBackup } from "./storage-service";
import { createMemoryStorage, quotaError } from "./test-storage";
import type { Workspace } from "./integrity";

function workspaceFixture(): Workspace {
  const planner = structuredClone(DEFAULT_STATE);
  planner.pillars = ["Reliability"];
  const activity = createActivity({
    id: "a1",
    name: "Receive order",
    typeId: planner.types[0].id,
    roles: [{ roleId: planner.roles[0].id, responsibility: "accountable" }],
  });
  planner.activities = [activity];
  const fiveS = createEmptyFiveSState();
  fiveS.sort = [
    createFiveSTask("Tidy intake", {
      ownerRoleId: planner.roles[0].id,
      sourceActivityId: activity.id,
    }),
  ];
  return { planner, fiveS };
}

describe("storage service (M7)", () => {
  it("round-trips a full workspace backup exactly", () => {
    const service = createStorageService(createMemoryStorage());
    const workspace = workspaceFixture();
    const raw = service.exportWorkspace(workspace, "dark");
    const result = service.validateWorkspaceBackup(raw);
    expect(result.status).toBe("valid");
    if (result.status !== "valid") return;
    expect(result.workspace).toEqual(workspace);
    expect(result.theme).toBe("dark");
    expect(result.schemaVersion).toBe(STORAGE_SCHEMA.current);
    expect(result.migrated).toBe(false);
    expect(result.issueCount).toBe(0);
  });

  it("rejects invalid JSON, wrong shapes, and single-document exports", () => {
    const service = createStorageService(createMemoryStorage());
    expect(service.validateWorkspaceBackup("not json {").status).toBe("invalid");
    expect(service.validateWorkspaceBackup("{}").status).toBe("invalid");
    expect(service.validateWorkspaceBackup("[]").status).toBe("invalid");
    // A planner-only export is not a workspace backup.
    const plannerOnly = service.exportPlanner(workspaceFixture().planner);
    expect(service.validateWorkspaceBackup(plannerOnly).status).toBe("invalid");
    // Right envelope, wrong kind discriminator.
    const wrongKind = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA.current,
      appVersion: "1.0.0",
      exportedAt: new Date().toISOString(),
      data: { kind: "something-else", planner: {}, fiveS: {} },
    });
    expect(service.validateWorkspaceBackup(wrongKind).status).toBe("invalid");
  });

  it("reports newer-schema backups as unsupported without touching data", () => {
    const workspace = workspaceFixture();
    const raw = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA.current + 1,
      appVersion: "9.9.9",
      exportedAt: new Date().toISOString(),
      data: { kind: WORKSPACE_BACKUP.kind, planner: workspace.planner, fiveS: workspace.fiveS },
    });
    expect(validateWorkspaceBackup(raw)).toEqual({
      status: "unsupported",
      schemaVersion: STORAGE_SCHEMA.current + 1,
    });
  });

  it("migrates an older-schema workspace backup through the sanitizers", () => {
    const workspace = workspaceFixture();
    // Simulate a v2-era planner: no settings, no documentation fields.
    const legacyPlanner = structuredClone(workspace.planner) as unknown as Record<string, unknown>;
    delete legacyPlanner.settings;
    const raw = JSON.stringify({
      schemaVersion: 2,
      appVersion: "1.0.0",
      exportedAt: "2026-12-01T00:00:00.000Z",
      data: { kind: WORKSPACE_BACKUP.kind, planner: legacyPlanner, fiveS: workspace.fiveS },
    });
    const result = validateWorkspaceBackup(raw);
    expect(result.status).toBe("valid");
    if (result.status !== "valid") return;
    expect(result.migrated).toBe(true);
    expect(result.workspace.planner.settings.currency).toBe("EGP");
    expect(result.workspace.planner.activities[0].name).toBe("Receive order");
  });

  it("restore preserves the replaced documents in the backup slots", () => {
    const storage = createMemoryStorage();
    const service = createStorageService(storage);
    const current = workspaceFixture();
    service.saveWorkspace(current);
    const incoming = workspaceFixture();
    incoming.planner.activities[0].name = "Restored activity";
    const validated = service.validateWorkspaceBackup(service.exportWorkspace(incoming, "light"));
    expect(validated.status).toBe("valid");
    if (validated.status !== "valid") return;
    const result = service.restoreWorkspaceBackup(validated, current);
    expect(result.ok).toBe(true);
    const loaded = service.load();
    expect(loaded.planner.status).toBe("valid");
    if (loaded.planner.status === "valid") {
      expect(loaded.planner.state.activities[0].name).toBe("Restored activity");
    }
    // The replaced planner is still restorable from its backup slot.
    const backup = service.loadPlannerBackup();
    expect(backup?.status).toBe("valid");
    if (backup?.status === "valid") {
      expect(backup.state.activities[0].name).toBe("Receive order");
    }
    expect(storage.dump()[STORAGE_KEYS.fiveSBackup]).toBeTruthy();
  });

  it("persists across a reload (new service, same store) including theme", () => {
    const storage = createMemoryStorage();
    const workspace = workspaceFixture();
    const first = createStorageService(storage);
    expect(first.saveWorkspace(workspace).ok).toBe(true);
    first.saveTheme("dark");
    // A fresh service over the same store simulates reload/restart.
    const second = createStorageService(storage);
    const loaded = second.load();
    expect(loaded.theme).toBe("dark");
    expect(loaded.planner.status).toBe("valid");
    expect(loaded.fiveS.status).toBe("valid");
    if (loaded.planner.status === "valid" && loaded.fiveS.status === "valid") {
      expect(loaded.planner.state).toEqual(workspace.planner);
      expect(loaded.fiveS.state).toEqual(workspace.fiveS);
    }
  });

  it("surfaces quota failures as results, never throws", () => {
    const service = createStorageService(createMemoryStorage({}, { failWritesWith: quotaError() }));
    const workspace = workspaceFixture();
    expect(service.savePlanner(workspace.planner)).toMatchObject({
      ok: false,
      reason: "quota",
    });
    expect(service.saveWorkspace(workspace).ok).toBe(false);
  });

  it("classifies planner imports: legacy valid, wrong-shape invalid, newer unsupported", () => {
    const service = createStorageService(createMemoryStorage());
    const legacy = JSON.stringify(workspaceFixture().planner);
    expect(service.importPlanner(legacy).status).toBe("valid");
    expect(service.importPlanner("{}").status).toBe("invalid");
    expect(service.importPlanner("nope").status).toBe("invalid");
    const newer = JSON.stringify({
      schemaVersion: STORAGE_SCHEMA.current + 1,
      data: workspaceFixture().planner,
    });
    expect(service.importPlanner(newer).status).toBe("unsupported");
  });

  it("handles a large workspace (500 activities, 1000 5S tasks)", () => {
    const planner = structuredClone(DEFAULT_STATE);
    planner.activities = Array.from({ length: 500 }, (_, index) => {
      const activity = createActivity({
        id: `a${index}`,
        name: `Activity ${index}`,
        typeId: planner.types[index % planner.types.length].id,
        roles: [{ roleId: planner.roles[0].id, responsibility: "accountable" }],
      });
      activity.subtasks = Array.from({ length: 4 }, (_, sub) => ({
        id: `a${index}-s${sub}`,
        title: `Step ${sub}`,
        ownerRoleId: planner.roles[0].id,
        status: "planned" as const,
        expectedOutput: "Done",
        notes: "Notes ".repeat(20),
      }));
      activity.flow = index + 1 < 500 ? [`a${index + 1}`] : [];
      return activity;
    });
    const fiveS = createEmptyFiveSState();
    fiveS.sort = Array.from({ length: 1000 }, (_, index) =>
      createFiveSTask(`Task ${index}`, { ownerRoleId: planner.roles[0].id }),
    );
    const workspace: Workspace = { planner, fiveS };
    const storage = createMemoryStorage();
    const service = createStorageService(storage);
    expect(service.saveWorkspace(workspace).ok).toBe(true);
    expect(service.usageBytes()).toBeGreaterThan(100_000);
    const loaded = createStorageService(storage).load();
    expect(loaded.planner.status).toBe("valid");
    expect(loaded.fiveS.status).toBe("valid");
    if (loaded.planner.status === "valid" && loaded.fiveS.status === "valid") {
      expect(loaded.planner.state.activities).toHaveLength(500);
      expect(loaded.fiveS.state.sort).toHaveLength(1000);
      expect(validateWorkspace(loaded.planner.state, loaded.fiveS.state)).toEqual([]);
    }
    const backup = service.validateWorkspaceBackup(service.exportWorkspace(workspace, "light"));
    expect(backup.status).toBe("valid");
  });

  it("names backup downloads with the ISO date", () => {
    expect(backupFilename(new Date("2026-12-16T12:00:00.000Z"))).toBe(
      "startup-operations-backup-2026-12-16.json",
    );
  });
});
