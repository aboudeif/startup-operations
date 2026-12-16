import { describe, expect, it } from "vitest";
import { LEGACY_WORKSPACE_KEYS, STORAGE_KEYS, startupWorkspaceKeys } from "../../config/app-config";
import { createEmptyFiveSState } from "./5sService";
import { DEFAULT_STATE } from "./constants";
import { serializeEnvelope } from "./envelope";
import {
  addStartup,
  deleteStartupDocuments,
  ensureStartupRegistry,
  parseRegistry,
  removeStartup,
  renameStartup,
  saveRegistry,
  setActiveStartup,
} from "./startup-registry";
import { createStorageService } from "./storage-service";
import { createMemoryStorage, quotaError } from "./test-storage";

const plannerWithProfile = (name: string) =>
  serializeEnvelope({
    ...structuredClone(DEFAULT_STATE),
    profile: { ...structuredClone(DEFAULT_STATE).profile, name },
  });

describe("multi-startup registry + migration (M12)", () => {
  it("migrates the legacy workspace into the first startup, keeping legacy keys", () => {
    const plannerRaw = plannerWithProfile("Acme");
    const storage = createMemoryStorage({
      [STORAGE_KEYS.planner]: plannerRaw,
      [STORAGE_KEYS.fiveS]: serializeEnvelope(createEmptyFiveSState()),
      [STORAGE_KEYS.plannerBackup]: "old-backup",
    });
    const result = ensureStartupRegistry(storage, "My Startup");
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.migrated).toBe(true);
    expect(result.registry.startups).toHaveLength(1);
    expect(result.registry.startups[0].name).toBe("Acme");
    const keys = startupWorkspaceKeys(result.registry.activeStartupId);
    expect(storage.dump()[keys.planner]).toBe(plannerRaw);
    expect(storage.dump()[keys.plannerBackup]).toBe("old-backup");
    // Legacy keys remain as the pre-migration backup.
    expect(storage.dump()[STORAGE_KEYS.planner]).toBe(plannerRaw);
    // Second load reads the registry, no re-migration.
    const again = ensureStartupRegistry(storage, "My Startup");
    expect(again.status === "ready" && again.migrated).toBe(false);
  });

  it("fresh device gets one empty startup; corrupt planner still migrates", () => {
    const fresh = ensureStartupRegistry(createMemoryStorage(), "My Startup");
    expect(fresh.status === "ready" && fresh.registry.startups[0].name).toBe("My Startup");

    const storage = createMemoryStorage({ [STORAGE_KEYS.planner]: "{corrupt" });
    const result = ensureStartupRegistry(storage, "My Startup");
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    const keys = startupWorkspaceKeys(result.registry.activeStartupId);
    // Corrupt payload copied verbatim so the recovery flow sees it.
    expect(storage.dump()[keys.planner]).toBe("{corrupt");
  });

  it("quota failure during migration falls back to legacy, nothing half-copied", () => {
    const plannerRaw = plannerWithProfile("Acme");
    const storage = createMemoryStorage(
      { [STORAGE_KEYS.planner]: plannerRaw },
      { failSetItem: (key) => (key.includes(":planner") ? quotaError() : null) },
    );
    const result = ensureStartupRegistry(storage, "My Startup");
    expect(result).toEqual({ status: "legacy-fallback", reason: "quota" });
    expect(storage.dump()[STORAGE_KEYS.startupRegistry]).toBeUndefined();
    expect(storage.dump()[STORAGE_KEYS.planner]).toBe(plannerRaw);
  });

  it("rebuilds a corrupt registry from namespaced documents, preserving the corrupt copy", () => {
    const keysA = startupWorkspaceKeys("startup-a");
    const keysB = startupWorkspaceKeys("startup-b");
    const storage = createMemoryStorage({
      [STORAGE_KEYS.startupRegistry]: "{broken",
      [keysA.planner]: plannerWithProfile("Alpha"),
      [keysB.planner]: plannerWithProfile("Beta"),
    });
    const result = ensureStartupRegistry(storage, "My Startup");
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.recovered).toBe(true);
    expect(result.registry.startups.map((s) => s.name).sort()).toEqual(["Alpha", "Beta"]);
    expect(storage.dump()[STORAGE_KEYS.startupRegistryBackup]).toBe("{broken");
  });

  it("startups are isolated: services cannot see each other's documents", () => {
    const storage = createMemoryStorage();
    const serviceA = createStorageService(storage, startupWorkspaceKeys("a"));
    const serviceB = createStorageService(storage, startupWorkspaceKeys("b"));
    const stateA = structuredClone(DEFAULT_STATE);
    stateA.profile.name = "Alpha";
    expect(serviceA.savePlanner(stateA).ok).toBe(true);
    expect(serviceB.load().planner.status).toBe("none");
    const loadedA = serviceA.load().planner;
    expect(loadedA.status === "valid" && loadedA.state.profile.name).toBe("Alpha");
    // Legacy keys untouched by namespaced saves.
    expect(storage.dump()[LEGACY_WORKSPACE_KEYS.planner]).toBeUndefined();
  });

  it("registry operations: add/rename/switch/remove/delete documents", () => {
    const storage = createMemoryStorage();
    const first = ensureStartupRegistry(storage, "One");
    if (first.status !== "ready") throw new Error("registry must be ready");
    const { registry: withTwo, record } = addStartup(first.registry, "Two");
    expect(withTwo.activeStartupId).toBe(record.id);
    const renamed = renameStartup(withTwo, record.id, "Two Renamed");
    expect(renamed.startups.find((s) => s.id === record.id)?.name).toBe("Two Renamed");
    const switched = setActiveStartup(renamed, first.registry.activeStartupId);
    expect(switched.activeStartupId).toBe(first.registry.activeStartupId);
    expect(saveRegistry(storage, switched).ok).toBe(true);
    expect(parseRegistry(storage.dump()[STORAGE_KEYS.startupRegistry])).toEqual(switched);

    const keys = startupWorkspaceKeys(record.id);
    storage.setItem(keys.planner, "data");
    const { registry: afterRemove, nextActiveId } = removeStartup(switched, record.id);
    expect(afterRemove.startups).toHaveLength(1);
    expect(nextActiveId).toBe(first.registry.activeStartupId);
    expect(deleteStartupDocuments(storage, record.id)).toBe(true);
    expect(storage.dump()[keys.planner]).toBeUndefined();
    // Removing the last startup reports no next active.
    expect(removeStartup(afterRemove, first.registry.activeStartupId).nextActiveId).toBeNull();
  });

  it("parseRegistry rejects malformed payloads", () => {
    expect(parseRegistry("nope")).toBeNull();
    expect(parseRegistry(JSON.stringify({ version: 99, startups: [] }))).toBeNull();
    expect(
      parseRegistry(
        JSON.stringify({
          version: 1,
          activeStartupId: "x",
          startups: [
            { id: "x", name: "X" },
            { id: "x", name: "Dup" },
          ],
        }),
      ),
    ).toBeNull();
  });
});
