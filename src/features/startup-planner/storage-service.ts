import {
  EXPORT_FILENAMES,
  STORAGE_KEYS,
  STORAGE_SCHEMA,
  WORKSPACE_BACKUP,
  WORKSPACE_RESTORE,
  type RequiredDocument,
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
  preserveRawBackupResult,
  serializeEnvelope,
  writeRawVerified,
  type PayloadParseResult,
  type SaveResult,
  type StorageLike,
} from "./envelope";
import { repairWorkspace, type Workspace } from "./integrity";
import {
  clearLegacyPlannerStorage,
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
  /** Interrupted-restore recovery run before loading (B-28). */
  restoreRecovery: RestoreRecoveryResult;
}

export interface WorkspaceSaveResult {
  planner: SaveResult;
  fiveS: SaveResult;
  ok: boolean;
}

/** Outcome of checking for an interrupted workspace restore (B-28). */
export interface RestoreRecoveryResult {
  action: "none" | "rolled-back" | "orphan-cleanup" | "failed";
  /**
   * True when a restore manifest exists but rollback could not be
   * completed: mains/rollback data must not be overwritten (autosave
   * stays blocked) until recovery succeeds.
   */
  recoveryPending: boolean;
}

export type RestorePhase =
  "recovery" | "snapshot" | "staging" | "backup" | "apply" | "commit" | "complete";

/**
 * Result of the transaction-like workspace restore (B-27/B-28).
 * On failure neither document was restored: `planner`/`fiveS` both
 * carry the aborting failure, `rolledBack` says whether the exact
 * prior payloads are back in place, and `recoveryPending` says a
 * manifest + rollback snapshot remain for recovery on next load
 * (autosave must stay blocked meanwhile). Theme is a best-effort
 * preference: its result is reported separately and never rolls back
 * the documents.
 */
export interface RestoreWorkspaceResult extends WorkspaceSaveResult {
  theme: SaveResult | null;
  phase: RestorePhase;
  failedDocument: RequiredDocument | null;
  rolledBack: boolean;
  recoveryPending: boolean;
  /** Whether each replaced document reached its backup slot. */
  backupPreserved: Record<RequiredDocument, boolean>;
}

export interface RestoreWorkspaceOptions {
  /**
   * Raw payload to preserve in the backup slot instead of the
   * in-memory current document — the damaged payload during recovery
   * (B-21), which the in-memory defaults do not represent.
   */
  preservePlannerRaw?: string;
  preserveFiveSRaw?: string;
  /**
   * Keep the existing backup slot untouched because it already holds
   * a valid restorable copy worth more than the payload being
   * replaced (B-20 rule).
   */
  keepExistingPlannerBackup?: boolean;
  keepExistingFiveSBackup?: boolean;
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
   * Restore a validated backup as a transaction-like protocol
   * (B-27/B-28): stage the incoming documents and snapshot the exact
   * prior payloads under a manifest, preserve the current documents
   * in the backup slots, then apply both documents with verified
   * writes. Any failure rolls back to the prior payloads (or leaves a
   * recoverable manifest) — a half-restored workspace is never the
   * final state, and the original is never overwritten when its
   * backup preservation failed.
   */
  restoreWorkspaceBackup(
    backup: Extract<WorkspaceBackupResult, { status: "valid" }>,
    current: Workspace,
    options?: RestoreWorkspaceOptions,
  ): RestoreWorkspaceResult;
  /**
   * Roll back an interrupted restore, if one is recorded. Run by
   * `load()`; also callable to retry while recovery is pending.
   */
  recoverPendingRestore(): RestoreRecoveryResult;
  /** Preserve a raw payload in a document's backup slot before overwrite. */
  preservePlannerBackup(raw: string): boolean;
  preserveFiveSBackup(raw: string): boolean;
  /** Same, with the failure classification (quota etc.) for the UI. */
  preservePlannerBackupResult(raw: string): SaveResult;
  preserveFiveSBackupResult(raw: string): SaveResult;
  clearPlanner(options?: { includeBackup?: boolean }): boolean;
  clearFiveS(options?: { includeBackup?: boolean }): boolean;
  /** Remove legacy planner keys after a verified replacement save. */
  clearLegacyPlanner(): boolean;
  /** Remove both backup slots + legacy keys (explicit full reset). */
  clearBackups(): boolean;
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

/**
 * --- Workspace-restore transaction (B-27/B-28) -------------------------
 *
 * localStorage has no multi-key transactions, and the old restore
 * (preserve backups, then save planner, then save 5S, ignoring backup
 * failures) could leave a half-restored workspace or overwrite the
 * original when its backup write failed. The protocol below makes the
 * restore atomic-or-rolled-back:
 *
 * 1. Snapshot the exact prior raw payloads (mains, backup slots,
 *    theme). Any read failure aborts before a single write.
 * 2. Stage the incoming documents and the rollback snapshots under
 *    dedicated keys, then write the manifest (`prepared`) last. A
 *    failure here (typically quota: staging duplicates the workspace)
 *    aborts with mains and backup slots untouched — preservation of
 *    the original outranks completing the restore.
 * 3. Preserve the current documents in the backup slots (verified).
 *    If that fails, abort and roll the backup slots back; the mains
 *    were never touched, so the original survives (B-27).
 * 4. Mark the manifest `applying`, then apply both mains from the
 *    staged bytes with verified writes. A failure on either document
 *    rolls BOTH mains (and backup slots/theme) back to the exact
 *    prior payloads.
 * 5. Commit by removing the manifest, then the staging/rollback keys.
 *    A crash before the manifest is removed is recovered on next load
 *    by rolling back (an unacknowledged restore does not stand); a
 *    crash after it leaves only orphan staging keys, cleaned on load.
 *
 * If rollback itself fails, the manifest and rollback snapshots are
 * left in place, `recoveryPending` is reported, and the caller blocks
 * autosave until `recoverPendingRestore()` succeeds — nothing may
 * overwrite the data recovery still needs.
 */

interface RestoreManifest {
  kind: typeof WORKSPACE_RESTORE.kind;
  version: typeof WORKSPACE_RESTORE.manifestVersion;
  phase: "prepared" | "applying";
  startedAt: string;
  priorTheme: string | null;
  /** Presence flags: rollback keys hold the values, these say if absent. */
  prior: {
    plannerMain: boolean;
    fiveSMain: boolean;
    plannerBackup: boolean;
    fiveSBackup: boolean;
    plannerBackupOverwritten: boolean;
    fiveSBackupOverwritten: boolean;
  };
}

const TRANSACTION_KEYS = [
  STORAGE_KEYS.restoreManifest,
  STORAGE_KEYS.restoreStagingPlanner,
  STORAGE_KEYS.restoreStagingFiveS,
  STORAGE_KEYS.restoreRollbackPlanner,
  STORAGE_KEYS.restoreRollbackFiveS,
  STORAGE_KEYS.restoreRollbackPlannerBackup,
  STORAGE_KEYS.restoreRollbackFiveSBackup,
] as const;

function parseRestoreManifest(raw: string): RestoreManifest | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  if (parsed.kind !== WORKSPACE_RESTORE.kind) return null;
  if (parsed.version !== WORKSPACE_RESTORE.manifestVersion) return null;
  if (parsed.phase !== "prepared" && parsed.phase !== "applying") return null;
  if (typeof parsed.startedAt !== "string") return null;
  if (parsed.priorTheme !== null && typeof parsed.priorTheme !== "string") return null;
  if (!isRecord(parsed.prior)) return null;
  const flags = [
    "plannerMain",
    "fiveSMain",
    "plannerBackup",
    "fiveSBackup",
    "plannerBackupOverwritten",
    "fiveSBackupOverwritten",
  ] as const;
  if (
    !flags.every((flag) => typeof (parsed.prior as Record<string, unknown>)[flag] === "boolean")
  ) {
    return null;
  }
  return parsed as unknown as RestoreManifest;
}

type RawRead = { ok: true; value: string | null } | { ok: false; result: SaveResult };

function readRaw(storage: StorageLike, key: string): RawRead {
  try {
    return { ok: true, value: storage.getItem(key) };
  } catch (error) {
    return {
      ok: false,
      result: {
        ok: false,
        reason:
          error &&
          typeof error === "object" &&
          (error as { name?: unknown }).name === "QuotaExceededError"
            ? "quota"
            : "unknown",
        error,
      },
    };
  }
}

/** Remove transaction keys; manifest order decides the commit point. */
function cleanupTransactionKeys(
  storage: StorageLike,
  order: "manifest-first" | "manifest-last",
): boolean {
  const keys =
    order === "manifest-first"
      ? TRANSACTION_KEYS
      : [...TRANSACTION_KEYS.slice(1), STORAGE_KEYS.restoreManifest];
  let cleaned = true;
  for (const key of keys) {
    if (!writeRawVerified(storage, key, null).ok) cleaned = false;
  }
  return cleaned;
}

/**
 * Roll back to the exact prior payloads recorded by the manifest.
 * `prepared` means the mains were never touched, so only the backup
 * slots are restored; `applying` restores mains and theme too.
 * Staging keys are dropped first to free quota for the rollback
 * writes. On failure the manifest + rollback snapshots stay in place.
 */
function rollbackFromManifest(storage: StorageLike, manifest: RestoreManifest): boolean {
  writeRawVerified(storage, STORAGE_KEYS.restoreStagingPlanner, null);
  writeRawVerified(storage, STORAGE_KEYS.restoreStagingFiveS, null);

  const restoreKey = (targetKey: string, rollbackKey: string, wasPresent: boolean): boolean => {
    if (!wasPresent) return writeRawVerified(storage, targetKey, null).ok;
    const snapshot = readRaw(storage, rollbackKey);
    if (!snapshot.ok || snapshot.value === null) return false;
    return writeRawVerified(storage, targetKey, snapshot.value).ok;
  };

  let rolledBack = true;
  if (manifest.prior.plannerBackupOverwritten) {
    rolledBack =
      restoreKey(
        STORAGE_KEYS.plannerBackup,
        STORAGE_KEYS.restoreRollbackPlannerBackup,
        manifest.prior.plannerBackup,
      ) && rolledBack;
  }
  if (manifest.prior.fiveSBackupOverwritten) {
    rolledBack =
      restoreKey(
        STORAGE_KEYS.fiveSBackup,
        STORAGE_KEYS.restoreRollbackFiveSBackup,
        manifest.prior.fiveSBackup,
      ) && rolledBack;
  }
  if (manifest.phase === "applying") {
    rolledBack =
      restoreKey(
        STORAGE_KEYS.planner,
        STORAGE_KEYS.restoreRollbackPlanner,
        manifest.prior.plannerMain,
      ) && rolledBack;
    rolledBack =
      restoreKey(STORAGE_KEYS.fiveS, STORAGE_KEYS.restoreRollbackFiveS, manifest.prior.fiveSMain) &&
      rolledBack;
    // Theme is best-effort, including on rollback.
    writeRawVerified(storage, STORAGE_KEYS.theme, manifest.priorTheme);
  }
  if (!rolledBack) return false;
  return cleanupTransactionKeys(storage, "manifest-last");
}

export function recoverPendingRestore(
  storage: StorageLike | null = defaultStorage(),
): RestoreRecoveryResult {
  if (!storage) return { action: "none", recoveryPending: false };
  const manifestRaw = readRaw(storage, STORAGE_KEYS.restoreManifest);
  if (!manifestRaw.ok) return { action: "failed", recoveryPending: true };
  if (manifestRaw.value === null) {
    // No manifest: any staging/rollback keys are orphans of a restore
    // that either committed (manifest removed first) or never reached
    // the manifest write (mains untouched). Safe to clean.
    let orphans = false;
    for (const key of TRANSACTION_KEYS.slice(1)) {
      const value = readRaw(storage, key);
      if (value.ok && value.value !== null) {
        orphans = true;
        writeRawVerified(storage, key, null);
      }
    }
    return { action: orphans ? "orphan-cleanup" : "none", recoveryPending: false };
  }
  const manifest = parseRestoreManifest(manifestRaw.value);
  if (!manifest) {
    // An unreadable manifest must not be guessed at: leave every key
    // in place and block overwrites until a human/export intervenes.
    return { action: "failed", recoveryPending: true };
  }
  const rolledBack = rollbackFromManifest(storage, manifest);
  return rolledBack
    ? { action: "rolled-back", recoveryPending: false }
    : { action: "failed", recoveryPending: true };
}

function restoreWorkspaceTransaction(
  storage: StorageLike | null,
  backup: Extract<WorkspaceBackupResult, { status: "valid" }>,
  current: Workspace,
  options: RestoreWorkspaceOptions,
): RestoreWorkspaceResult {
  const failure = (
    phase: RestorePhase,
    failedDocument: RequiredDocument | null,
    result: SaveResult,
    extra: Partial<RestoreWorkspaceResult> = {},
  ): RestoreWorkspaceResult => ({
    planner: result,
    fiveS: result,
    theme: null,
    ok: false,
    phase,
    failedDocument,
    rolledBack: true,
    recoveryPending: false,
    backupPreserved: { planner: false, fiveS: false },
    ...extra,
  });

  if (!storage) {
    return failure("snapshot", null, { ok: false, reason: "unavailable", error: null });
  }

  // A previous interrupted restore must be recovered first; starting a
  // new one would overwrite the rollback data it still needs.
  const priorRecovery = recoverPendingRestore(storage);
  if (priorRecovery.recoveryPending) {
    return failure(
      "recovery",
      null,
      { ok: false, reason: "unknown", error: new Error("A previous restore is awaiting recovery") },
      { rolledBack: false, recoveryPending: true },
    );
  }

  // 1. Snapshot exact prior payloads. Nothing has been written yet.
  const snapshotKeys = {
    plannerMain: STORAGE_KEYS.planner,
    fiveSMain: STORAGE_KEYS.fiveS,
    plannerBackup: STORAGE_KEYS.plannerBackup,
    fiveSBackup: STORAGE_KEYS.fiveSBackup,
    theme: STORAGE_KEYS.theme,
  } as const;
  const prior = {} as Record<keyof typeof snapshotKeys, string | null>;
  for (const [name, key] of Object.entries(snapshotKeys) as [keyof typeof snapshotKeys, string][]) {
    const read = readRaw(storage, key);
    if (!read.ok) return failure("snapshot", null, read.result);
    prior[name] = read.value;
  }

  const backupTargets: Record<RequiredDocument, string | null> = {
    planner: options.keepExistingPlannerBackup
      ? null
      : (options.preservePlannerRaw ?? serializeEnvelope(current.planner)),
    fiveS: options.keepExistingFiveSBackup
      ? null
      : (options.preserveFiveSRaw ?? serializeEnvelope(current.fiveS)),
  };
  const backupOverwritten: Record<RequiredDocument, boolean> = {
    planner: backupTargets.planner !== null && backupTargets.planner !== prior.plannerBackup,
    fiveS: backupTargets.fiveS !== null && backupTargets.fiveS !== prior.fiveSBackup,
  };
  const backupPreserved: Record<RequiredDocument, boolean> = {
    planner: !backupOverwritten.planner,
    fiveS: !backupOverwritten.fiveS,
  };

  const manifest: RestoreManifest = {
    kind: WORKSPACE_RESTORE.kind,
    version: WORKSPACE_RESTORE.manifestVersion,
    phase: "prepared",
    startedAt: new Date().toISOString(),
    priorTheme: prior.theme,
    prior: {
      plannerMain: prior.plannerMain !== null,
      fiveSMain: prior.fiveSMain !== null,
      plannerBackup: prior.plannerBackup !== null,
      fiveSBackup: prior.fiveSBackup !== null,
      plannerBackupOverwritten: backupOverwritten.planner,
      fiveSBackupOverwritten: backupOverwritten.fiveS,
    },
  };

  // 2. Stage incoming documents + rollback snapshots, manifest last.
  const stagedPlanner = serializeEnvelope(backup.workspace.planner);
  const stagedFiveS = serializeEnvelope(backup.workspace.fiveS);
  const stagingWrites: { key: string; value: string | null; document: RequiredDocument | null }[] =
    [
      { key: STORAGE_KEYS.restoreStagingPlanner, value: stagedPlanner, document: "planner" },
      { key: STORAGE_KEYS.restoreStagingFiveS, value: stagedFiveS, document: "fiveS" },
      { key: STORAGE_KEYS.restoreRollbackPlanner, value: prior.plannerMain, document: "planner" },
      { key: STORAGE_KEYS.restoreRollbackFiveS, value: prior.fiveSMain, document: "fiveS" },
      {
        key: STORAGE_KEYS.restoreRollbackPlannerBackup,
        value: backupOverwritten.planner ? prior.plannerBackup : null,
        document: "planner",
      },
      {
        key: STORAGE_KEYS.restoreRollbackFiveSBackup,
        value: backupOverwritten.fiveS ? prior.fiveSBackup : null,
        document: "fiveS",
      },
      { key: STORAGE_KEYS.restoreManifest, value: JSON.stringify(manifest), document: null },
    ];
  for (const write of stagingWrites) {
    const result = writeRawVerified(storage, write.key, write.value);
    if (!result.ok) {
      cleanupTransactionKeys(storage, "manifest-last");
      return failure("staging", write.document, result, { backupPreserved });
    }
  }

  const abortWithRollback = (
    phase: RestorePhase,
    failedDocument: RequiredDocument | null,
    result: SaveResult,
  ): RestoreWorkspaceResult => {
    const rolledBack = rollbackFromManifest(storage, manifest);
    return failure(phase, failedDocument, result, {
      rolledBack,
      recoveryPending: !rolledBack,
      backupPreserved,
    });
  };

  // 3. Preserve current documents in the backup slots before any main
  //    key is overwritten (B-27). Failure aborts the restore.
  for (const document of ["planner", "fiveS"] as const) {
    if (!backupOverwritten[document]) continue;
    const backupKey =
      document === "planner" ? STORAGE_KEYS.plannerBackup : STORAGE_KEYS.fiveSBackup;
    const result = writeRawVerified(storage, backupKey, backupTargets[document]);
    if (!result.ok) return abortWithRollback("backup", document, result);
    backupPreserved[document] = true;
  }

  // 4. Apply both documents from the staged bytes, verified.
  manifest.phase = "applying";
  const applyingResult = writeRawVerified(
    storage,
    STORAGE_KEYS.restoreManifest,
    JSON.stringify(manifest),
  );
  if (!applyingResult.ok) {
    manifest.phase = "prepared";
    return abortWithRollback("staging", null, applyingResult);
  }
  const applyWrites: { key: string; value: string; document: RequiredDocument }[] = [
    { key: STORAGE_KEYS.planner, value: stagedPlanner, document: "planner" },
    { key: STORAGE_KEYS.fiveS, value: stagedFiveS, document: "fiveS" },
  ];
  for (const write of applyWrites) {
    const result = writeRawVerified(storage, write.key, write.value);
    if (!result.ok) return abortWithRollback("apply", write.document, result);
  }

  // Theme is a best-effort preference, reported but never rolled back.
  const themeResult = backup.theme
    ? writeRawVerified(storage, STORAGE_KEYS.theme, backup.theme)
    : null;

  // 5. Commit: removing the manifest is the commit point. If it cannot
  //    be removed, next load would roll this restore back, so report
  //    recovery-pending instead of claiming success.
  const manifestRemoval = writeRawVerified(storage, STORAGE_KEYS.restoreManifest, null);
  if (!manifestRemoval.ok) {
    return failure("commit", null, manifestRemoval, {
      rolledBack: false,
      recoveryPending: true,
      backupPreserved,
      theme: themeResult,
    });
  }
  cleanupTransactionKeys(storage, "manifest-first");
  return {
    planner: { ok: true },
    fiveS: { ok: true },
    theme: themeResult,
    ok: true,
    phase: "complete",
    failedDocument: null,
    rolledBack: false,
    recoveryPending: false,
    backupPreserved,
  };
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
    load: () => {
      // Recover an interrupted restore before reading the documents,
      // so a half-restored workspace is never presented as current.
      const restoreRecovery = recoverPendingRestore(storage);
      return {
        planner: loadPlanner(storage),
        fiveS: loadFiveS(storage),
        theme: loadTheme(),
        restoreRecovery,
      };
    },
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
    restoreWorkspaceBackup: (backup, current, options = {}) =>
      restoreWorkspaceTransaction(storage, backup, current, options),
    recoverPendingRestore: () => recoverPendingRestore(storage),
    preservePlannerBackup: (raw) => preserveRawBackup(storage, STORAGE_KEYS.plannerBackup, raw),
    preserveFiveSBackup: (raw) => preserveRawBackup(storage, STORAGE_KEYS.fiveSBackup, raw),
    preservePlannerBackupResult: (raw) =>
      preserveRawBackupResult(storage, STORAGE_KEYS.plannerBackup, raw),
    preserveFiveSBackupResult: (raw) =>
      preserveRawBackupResult(storage, STORAGE_KEYS.fiveSBackup, raw),
    clearPlanner: (options) => clearPlannerStorage(storage, options),
    clearFiveS: (options) => clearFiveSStorage(storage, options),
    clearLegacyPlanner: () => clearLegacyPlannerStorage(storage),
    clearBackups: () => {
      if (!storage) return false;
      let cleared = clearLegacyPlannerStorage(storage);
      for (const key of [STORAGE_KEYS.plannerBackup, STORAGE_KEYS.fiveSBackup]) {
        if (!writeRawVerified(storage, key, null).ok) cleared = false;
      }
      return cleared;
    },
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
        ...TRANSACTION_KEYS,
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
