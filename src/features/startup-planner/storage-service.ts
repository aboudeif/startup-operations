import {
  EXPORT_FILENAMES,
  STORAGE_KEYS,
  STORAGE_SCHEMA,
  WORKSPACE_BACKUP,
} from "../../config/app-config";
import {
  buildFiveSExport,
  clearFiveSStorage,
  isFiveSShape,
  loadFiveS,
  loadFiveSBackup,
  saveFiveSState,
  toFiveSState,
  type FiveSLoadResult,
} from "./5sService";
import {
  defaultStorage,
  makeEnvelope,
  preserveRawBackup,
  serializeEnvelope,
  type PayloadParseResult,
  type SaveResult,
  type StorageLike,
} from "./envelope";
import { repairWorkspace, type Workspace } from "./integrity";
import {
  clearPlannerStorage,
  isPlannerShape,
  loadPlanner,
  loadPlannerBackup,
  parsePlannerPayload,
  savePlanner,
  toPlannerState,
  type PlannerLoadResult,
} from "./storage";
import type { FiveSState } from "./five-s-types";
import type { AppState } from "./types";

/**
 * Storage service abstraction (M7, plan Phase 7).
 *
 * Components never touch localStorage (or the document-level storage
 * modules) directly; they go through this interface, which owns:
 * load, save, import, export, backup, restore, and migration for the
 * planner document, the 5S board, the theme, and the full workspace.
 * The underlying store is injectable (`StorageLike`) so every path —
 * including quota failure, corrupt payloads, and large workspaces —
 * is testable without a browser. The default store is the browser /
 * Tauri-webview localStorage; there is no backend.
 */

export type ThemePreference = "dark" | "light";

export interface WorkspaceLoadResult {
  planner: PlannerLoadResult;
  fiveS: FiveSLoadResult;
  theme: ThemePreference;
}

export interface WorkspaceSaveResult {
  planner: SaveResult;
  fiveS: SaveResult;
  ok: boolean;
}

/** Planner-only import classification (header Import, back-compatible). */
export type PlannerImportResult =
  | { status: "valid"; state: AppState; issueCount: number; migrated: boolean }
  | { status: "invalid" }
  | { status: "unsupported"; schemaVersion: number };

/** Full-workspace backup validation (docs/BACKUP_RESTORE.md). */
export type WorkspaceBackupResult =
  | {
      status: "valid";
      workspace: Workspace;
      theme: ThemePreference | null;
      schemaVersion: number;
      appVersion: string | null;
      exportedAt: string | null;
      /** True when the backup predates the current schema and was migrated. */
      migrated: boolean;
      /** Integrity issues repaired while validating. */
      issueCount: number;
    }
  | { status: "invalid" }
  | { status: "unsupported"; schemaVersion: number };

export interface StorageService {
  /** Load both documents + theme; corrupt/unsupported are reported, never overwritten. */
  load(): WorkspaceLoadResult;
  loadPlannerBackup(): PlannerLoadResult | null;
  loadFiveSBackup(): FiveSLoadResult | null;
  savePlanner(state: AppState): SaveResult;
  saveFiveS(state: FiveSState): SaveResult;
  saveWorkspace(workspace: Workspace): WorkspaceSaveResult;
  loadTheme(): ThemePreference;
  saveTheme(theme: ThemePreference): void;
  /** Serialize the planner document alone (header Export). */
  exportPlanner(state: AppState): string;
  /** Serialize the 5S report export (board + report block). */
  exportFiveS(state: FiveSState): string;
  /** Serialize planner + 5S + theme in one envelope (full workspace). */
  exportWorkspace(workspace: Workspace, theme: ThemePreference): string;
  /** Validate + migrate a planner-only import file. Changes nothing. */
  importPlanner(raw: string): PlannerImportResult;
  /** Validate + migrate a full-workspace backup file. Changes nothing. */
  validateWorkspaceBackup(raw: string): WorkspaceBackupResult;
  /**
   * Restore a validated backup: current documents are preserved in the
   * backup slots first, then both documents (and theme) are saved.
   */
  restoreWorkspaceBackup(
    backup: Extract<WorkspaceBackupResult, { status: "valid" }>,
    current: Workspace,
  ): WorkspaceSaveResult;
  /** Preserve a raw payload in a document's backup slot before overwrite. */
  preservePlannerBackup(raw: string): boolean;
  preserveFiveSBackup(raw: string): boolean;
  clearPlanner(options?: { includeBackup?: boolean }): void;
  clearFiveS(options?: { includeBackup?: boolean }): void;
  /** Approximate bytes used by this app's keys (quota awareness). */
  usageBytes(): number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validate a full-workspace backup file without changing anything:
 * JSON must parse, the envelope schema must be supported (older
 * schemas migrate through the sanitizers), the `kind` discriminator
 * must match, and both documents must have the right shape. The
 * returned workspace is sanitized + integrity-repaired.
 */
export function validateWorkspaceBackup(raw: string): WorkspaceBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "invalid" };
  }
  if (!isRecord(parsed) || !("schemaVersion" in parsed) || !("data" in parsed)) {
    return { status: "invalid" };
  }
  const { schemaVersion, data } = parsed;
  if (
    typeof schemaVersion !== "number" ||
    !Number.isInteger(schemaVersion) ||
    schemaVersion < STORAGE_SCHEMA.legacy
  ) {
    return { status: "invalid" };
  }
  if (schemaVersion > STORAGE_SCHEMA.current) {
    return { status: "unsupported", schemaVersion };
  }
  if (!isRecord(data) || data.kind !== WORKSPACE_BACKUP.kind) return { status: "invalid" };
  if (!isPlannerShape(data.planner) || !isFiveSShape(data.fiveS)) return { status: "invalid" };

  const planner = toPlannerState(data.planner);
  const fiveS = toFiveSState(data.fiveS);
  const repaired = repairWorkspace(planner.state, fiveS.state);
  return {
    status: "valid",
    workspace: { planner: repaired.planner, fiveS: repaired.fiveS ?? fiveS.state },
    theme: data.theme === "dark" || data.theme === "light" ? data.theme : null,
    schemaVersion,
    appVersion: typeof parsed.appVersion === "string" ? parsed.appVersion : null,
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : null,
    migrated: schemaVersion < STORAGE_SCHEMA.current,
    issueCount: planner.issueCount + fiveS.issueCount + repaired.issues.length,
  };
}

/** Classify a planner-only import payload (any supported schema). */
export function importPlannerPayload(raw: string): PlannerImportResult {
  const parsed: PayloadParseResult = parsePlannerPayload(raw);
  if (parsed.status === "unsupported") {
    return { status: "unsupported", schemaVersion: parsed.schemaVersion };
  }
  if (parsed.status !== "valid") return { status: "invalid" };
  const { state, issueCount } = toPlannerState(parsed.data);
  return { status: "valid", state, issueCount, migrated: parsed.migrated };
}

/** Backup download filename with the ISO date, e.g. …-backup-2026-12-16.json. */
export function backupFilename(now: Date = new Date()): string {
  return `${EXPORT_FILENAMES.backupPrefix}${now.toISOString().slice(0, 10)}.json`;
}

export function createStorageService(
  storage: StorageLike | null = defaultStorage(),
): StorageService {
  const loadTheme = (): ThemePreference => {
    try {
      return storage?.getItem(STORAGE_KEYS.theme) === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  };

  return {
    load: () => ({
      planner: loadPlanner(storage),
      fiveS: loadFiveS(storage),
      theme: loadTheme(),
    }),
    loadPlannerBackup: () => loadPlannerBackup(storage),
    loadFiveSBackup: () => loadFiveSBackup(storage),
    savePlanner: (state) => savePlanner(state, storage),
    saveFiveS: (state) => saveFiveSState(state, storage),
    saveWorkspace: (workspace) => {
      const planner = savePlanner(workspace.planner, storage);
      const fiveS = saveFiveSState(workspace.fiveS, storage);
      return { planner, fiveS, ok: planner.ok && fiveS.ok };
    },
    loadTheme,
    saveTheme: (theme) => {
      try {
        storage?.setItem(STORAGE_KEYS.theme, theme);
      } catch {
        // Theme persistence is best-effort.
      }
    },
    exportPlanner: (state) => serializeEnvelope(state),
    exportFiveS: (state) => serializeEnvelope(buildFiveSExport(state)),
    exportWorkspace: (workspace, theme) =>
      JSON.stringify(
        makeEnvelope({
          kind: WORKSPACE_BACKUP.kind,
          planner: workspace.planner,
          fiveS: workspace.fiveS,
          theme,
        }),
        null,
        2,
      ),
    importPlanner: importPlannerPayload,
    validateWorkspaceBackup,
    restoreWorkspaceBackup: (backup, current) => {
      // Keep the replaced documents restorable from the backup slots.
      preserveRawBackup(storage, STORAGE_KEYS.plannerBackup, serializeEnvelope(current.planner));
      preserveRawBackup(storage, STORAGE_KEYS.fiveSBackup, serializeEnvelope(current.fiveS));
      const planner = savePlanner(backup.workspace.planner, storage);
      const fiveS = saveFiveSState(backup.workspace.fiveS, storage);
      if (backup.theme) {
        try {
          storage?.setItem(STORAGE_KEYS.theme, backup.theme);
        } catch {
          // Theme persistence is best-effort.
        }
      }
      return { planner, fiveS, ok: planner.ok && fiveS.ok };
    },
    preservePlannerBackup: (raw) => preserveRawBackup(storage, STORAGE_KEYS.plannerBackup, raw),
    preserveFiveSBackup: (raw) => preserveRawBackup(storage, STORAGE_KEYS.fiveSBackup, raw),
    clearPlanner: (options) => clearPlannerStorage(storage, options),
    clearFiveS: (options) => clearFiveSStorage(storage, options),
    usageBytes: () => {
      if (!storage) return 0;
      let total = 0;
      for (const key of [
        STORAGE_KEYS.planner,
        ...STORAGE_KEYS.legacyPlanner,
        STORAGE_KEYS.fiveS,
        STORAGE_KEYS.plannerBackup,
        STORAGE_KEYS.fiveSBackup,
        STORAGE_KEYS.theme,
      ]) {
        try {
          const value = storage.getItem(key);
          if (value) total += key.length + value.length;
        } catch {
          // Unreadable storage reports as empty rather than throwing.
        }
      }
      // localStorage stores UTF-16 code units.
      return total * 2;
    },
  };
}

/** Shared instance for the app (browser / desktop webview storage). */
export const storageService: StorageService = createStorageService();
