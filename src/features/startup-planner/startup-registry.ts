import {
  LEGACY_WORKSPACE_KEYS,
  STARTUP_KEY_PREFIX,
  STARTUP_REGISTRY,
  STORAGE_KEYS,
  startupWorkspaceKeys,
} from "../../config/app-config";
import { writeRawVerified, type SaveResult, type StorageLike } from "./envelope";
import { uid } from "./helpers";

/**
 * Multi-startup registry (M12, docs/STORAGE_SCHEMA.md).
 *
 * The registry is only an index: which startups exist on this device
 * and which is active. Each startup's documents live under namespaced
 * keys (`startupWorkspaceKeys`), so isolation is structural — a
 * startup's storage service physically cannot address another
 * startup's keys.
 *
 * Migration from the pre-M12 single workspace copies the legacy
 * documents (planner, 5S, backup slots) into the first startup's
 * namespace with verified writes and keeps the legacy keys untouched
 * as a pre-migration backup. If the copy cannot complete (quota),
 * nothing is half-migrated: the app keeps running on the legacy keys
 * and retries on next load.
 */

export interface StartupRecord {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface StartupRegistry {
  version: typeof STARTUP_REGISTRY.version;
  activeStartupId: string;
  startups: StartupRecord[];
}

export type RegistryResult =
  | {
      status: "ready";
      registry: StartupRegistry;
      /** True when this load migrated the legacy single workspace. */
      migrated: boolean;
      /** True when the registry was rebuilt from namespaced keys. */
      recovered: boolean;
    }
  | {
      /** Migration/recovery could not complete safely; run on the
       *  legacy single-workspace keys and retry next load. */
      status: "legacy-fallback";
      reason: "unavailable" | "quota" | "unknown" | "corrupt-registry";
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Parse + sanitize a registry payload; null when it is not one. */
export function parseRegistry(raw: string): StartupRegistry | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== STARTUP_REGISTRY.version) return null;
  if (!Array.isArray(parsed.startups)) return null;
  const startups: StartupRecord[] = [];
  const seen = new Set<string>();
  for (const entry of parsed.startups) {
    if (!isRecord(entry)) return null;
    const { id, name, createdAt, updatedAt } = entry;
    if (typeof id !== "string" || !id || seen.has(id)) return null;
    if (typeof name !== "string" || !name.trim()) return null;
    seen.add(id);
    startups.push({
      id,
      name: name.trim(),
      createdAt: typeof createdAt === "string" ? createdAt : new Date(0).toISOString(),
      updatedAt: typeof updatedAt === "string" ? updatedAt : new Date(0).toISOString(),
    });
  }
  if (startups.length === 0) return null;
  const activeStartupId =
    typeof parsed.activeStartupId === "string" &&
    startups.some((startup) => startup.id === parsed.activeStartupId)
      ? parsed.activeStartupId
      : startups[0].id;
  return { version: STARTUP_REGISTRY.version, activeStartupId, startups };
}

export function saveRegistry(storage: StorageLike, registry: StartupRegistry): SaveResult {
  return writeRawVerified(storage, STORAGE_KEYS.startupRegistry, JSON.stringify(registry));
}

function readKey(storage: StorageLike, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/** All keys in the store, or null when enumeration is unavailable. */
function allKeys(storage: StorageLike): string[] | null {
  if (typeof storage.length !== "number" || typeof storage.key !== "function") return null;
  const keys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key) keys.push(key);
    }
  } catch {
    return null;
  }
  return keys;
}

/** Startup IDs that have namespaced documents in the store. */
export function discoverStartupIds(storage: StorageLike): string[] | null {
  const keys = allKeys(storage);
  if (!keys) return null;
  const ids = new Set<string>();
  for (const key of keys) {
    if (!key.startsWith(STARTUP_KEY_PREFIX)) continue;
    const rest = key.slice(STARTUP_KEY_PREFIX.length);
    const separator = rest.indexOf(":");
    if (separator > 0) ids.add(rest.slice(0, separator));
  }
  return [...ids];
}

/** Best-effort startup name from a stored planner payload's profile. */
function profileNameFromPlanner(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const data = isRecord(parsed) && isRecord(parsed.data) ? parsed.data : parsed;
    if (isRecord(data) && isRecord(data.profile) && typeof data.profile.name === "string") {
      const name = data.profile.name.trim();
      if (name) return name;
    }
  } catch {
    // A corrupt planner still migrates; the recovery flow handles it.
  }
  return null;
}

function newRecord(name: string, id: string = uid()): StartupRecord {
  const now = new Date().toISOString();
  return { id, name, createdAt: now, updatedAt: now };
}

/**
 * Ensure a usable registry exists, migrating the legacy workspace or
 * rebuilding from namespaced keys when needed. Never destroys data:
 * corrupt registry payloads are preserved in the registry backup
 * slot, legacy keys are kept after migration, and any failure falls
 * back to the legacy single workspace instead of guessing.
 */
export function ensureStartupRegistry(
  storage: StorageLike | null,
  defaultName: string,
): RegistryResult {
  if (!storage) return { status: "legacy-fallback", reason: "unavailable" };

  const rawRegistry = readKey(storage, STORAGE_KEYS.startupRegistry);
  if (rawRegistry !== null) {
    const registry = parseRegistry(rawRegistry);
    if (registry) return { status: "ready", registry, migrated: false, recovered: false };
    // Corrupt registry: preserve it, then rebuild from the documents
    // themselves. Without key enumeration we cannot prove which
    // startups exist, so fall back rather than orphan them.
    const existingBackup = readKey(storage, STORAGE_KEYS.startupRegistryBackup);
    if (existingBackup === null) {
      writeRawVerified(storage, STORAGE_KEYS.startupRegistryBackup, rawRegistry);
    }
    const discovered = discoverStartupIds(storage);
    if (!discovered) return { status: "legacy-fallback", reason: "corrupt-registry" };
    if (discovered.length > 0) {
      const startups = discovered.map((id) =>
        newRecord(
          profileNameFromPlanner(readKey(storage, startupWorkspaceKeys(id).planner)) ?? defaultName,
          id,
        ),
      );
      const registry: StartupRegistry = {
        version: STARTUP_REGISTRY.version,
        activeStartupId: startups[0].id,
        startups,
      };
      const saved = saveRegistry(storage, registry);
      if (!saved.ok) return { status: "legacy-fallback", reason: saved.reason };
      return { status: "ready", registry, migrated: false, recovered: true };
    }
    // No namespaced documents: fall through to legacy migration; the
    // corrupt registry stays preserved in the backup slot.
  } else {
    // No registry: namespaced documents without an index (registry
    // key lost) are rebuilt the same way before migrating legacy.
    const discovered = discoverStartupIds(storage);
    if (discovered && discovered.length > 0) {
      const startups = discovered.map((id) =>
        newRecord(
          profileNameFromPlanner(readKey(storage, startupWorkspaceKeys(id).planner)) ?? defaultName,
          id,
        ),
      );
      const registry: StartupRegistry = {
        version: STARTUP_REGISTRY.version,
        activeStartupId: startups[0].id,
        startups,
      };
      const saved = saveRegistry(storage, registry);
      if (!saved.ok) return { status: "legacy-fallback", reason: saved.reason };
      return { status: "ready", registry, migrated: false, recovered: true };
    }
  }

  // Migrate the legacy single workspace into the first startup.
  const record = newRecord(
    profileNameFromPlanner(
      readKey(storage, LEGACY_WORKSPACE_KEYS.planner) ??
        LEGACY_WORKSPACE_KEYS.legacyPlanner
          .map((key) => readKey(storage, key))
          .find((value) => value !== null) ??
        null,
    ) ?? defaultName,
  );
  const keys = startupWorkspaceKeys(record.id);
  const copies: { from: string; to: string }[] = [
    { from: LEGACY_WORKSPACE_KEYS.planner, to: keys.planner },
    { from: LEGACY_WORKSPACE_KEYS.fiveS, to: keys.fiveS },
    { from: LEGACY_WORKSPACE_KEYS.plannerBackup, to: keys.plannerBackup },
    { from: LEGACY_WORKSPACE_KEYS.fiveSBackup, to: keys.fiveSBackup },
  ];
  // A pre-envelope workspace may exist only under a legacy key.
  if (readKey(storage, LEGACY_WORKSPACE_KEYS.planner) === null) {
    const legacyKey = LEGACY_WORKSPACE_KEYS.legacyPlanner.find(
      (key) => readKey(storage, key) !== null,
    );
    if (legacyKey) copies[0] = { from: legacyKey, to: keys.planner };
  }
  const written: string[] = [];
  for (const copy of copies) {
    const value = readKey(storage, copy.from);
    if (value === null) continue;
    const result = writeRawVerified(storage, copy.to, value);
    if (!result.ok) {
      // Roll the partial namespace back; legacy data is untouched and
      // the app runs on it until migration can complete.
      for (const key of written) writeRawVerified(storage, key, null);
      return { status: "legacy-fallback", reason: result.reason };
    }
    written.push(copy.to);
  }
  const registry: StartupRegistry = {
    version: STARTUP_REGISTRY.version,
    activeStartupId: record.id,
    startups: [record],
  };
  const saved = saveRegistry(storage, registry);
  if (!saved.ok) {
    for (const key of written) writeRawVerified(storage, key, null);
    return { status: "legacy-fallback", reason: saved.reason };
  }
  return { status: "ready", registry, migrated: true, recovered: false };
}

/** Add a startup record (documents are created by first save). */
export function addStartup(
  registry: StartupRegistry,
  name: string,
): { registry: StartupRegistry; record: StartupRecord } {
  const record = newRecord(name.trim());
  return {
    registry: {
      ...registry,
      activeStartupId: record.id,
      startups: [...registry.startups, record],
    },
    record,
  };
}

export function renameStartup(
  registry: StartupRegistry,
  startupId: string,
  name: string,
): StartupRegistry {
  return {
    ...registry,
    startups: registry.startups.map((startup) =>
      startup.id === startupId
        ? { ...startup, name: name.trim(), updatedAt: new Date().toISOString() }
        : startup,
    ),
  };
}

export function setActiveStartup(registry: StartupRegistry, startupId: string): StartupRegistry {
  if (!registry.startups.some((startup) => startup.id === startupId)) return registry;
  return { ...registry, activeStartupId: startupId };
}

/**
 * Remove a startup from the registry. Returns the next registry and
 * the startup that becomes active (the first remaining one), or null
 * when it was the last startup — the caller creates a fresh one.
 * Document/vault deletion is separate (deleteStartupDocuments).
 */
export function removeStartup(
  registry: StartupRegistry,
  startupId: string,
): { registry: StartupRegistry; nextActiveId: string | null } {
  const startups = registry.startups.filter((startup) => startup.id !== startupId);
  if (startups.length === 0) {
    return { registry: { ...registry, startups, activeStartupId: "" }, nextActiveId: null };
  }
  const activeStartupId =
    registry.activeStartupId === startupId ? startups[0].id : registry.activeStartupId;
  return { registry: { ...registry, startups, activeStartupId }, nextActiveId: activeStartupId };
}

/** Delete every document key belonging to a startup (verified). */
export function deleteStartupDocuments(storage: StorageLike, startupId: string): boolean {
  const keys = startupWorkspaceKeys(startupId);
  let deleted = true;
  for (const key of Object.values(keys).flat()) {
    if (!writeRawVerified(storage, key, null).ok) deleted = false;
  }
  return deleted;
}
