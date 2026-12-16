import { APP_CONFIG, STORAGE_SCHEMA } from "../../config/app-config";

/**
 * Versioned storage envelope + payload classification, shared by the
 * planner and 5S documents (docs/STORAGE_SCHEMA.md).
 *
 * Every stored/exported document is wrapped as
 * `{ schemaVersion, appVersion, exportedAt, data }`. Payloads written by
 * v1.0.0 and earlier are raw state JSON with no envelope; those are
 * schema version 1 (legacy) and migrate losslessly on load/import.
 *
 * The load path never guesses: a payload is classified as valid,
 * corrupt, or unsupported (written by a newer app), and callers must
 * not overwrite corrupt/unsupported data with defaults.
 */

/** Minimal storage surface so domain logic is testable without a browser. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The browser's localStorage, or null during prerender / when blocked. */
export function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export interface StorageEnvelope<TData> {
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  data: TData;
}

export function makeEnvelope<TData>(data: TData): StorageEnvelope<TData> {
  return {
    schemaVersion: STORAGE_SCHEMA.current,
    appVersion: APP_CONFIG.version,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function serializeEnvelope<TData>(data: TData): string {
  return JSON.stringify(makeEnvelope(data), null, 2);
}

export type PayloadParseResult =
  | {
      status: "valid";
      /** Untrusted document data; callers sanitize + integrity-repair it. */
      data: unknown;
      schemaVersion: number;
      /** True when the payload predates the current schema (legacy raw or old envelope). */
      migrated: boolean;
    }
  | { status: "corrupt"; raw: string }
  | { status: "unsupported"; raw: string; schemaVersion: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Classify a raw stored/imported payload.
 *
 * `isLegacyShape` decides whether an envelope-less payload looks like the
 * document at all (e.g. a planner object with a `types`/`activities`
 * array). Parseable JSON of the wrong shape is corrupt, not "empty data" —
 * treating it as valid would silently replace user data with defaults.
 */
export function parsePayload(
  raw: string,
  isLegacyShape: (value: unknown) => boolean,
): PayloadParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "corrupt", raw };
  }

  if (isRecord(parsed) && "schemaVersion" in parsed) {
    const { schemaVersion } = parsed;
    if (
      typeof schemaVersion !== "number" ||
      !Number.isInteger(schemaVersion) ||
      schemaVersion < STORAGE_SCHEMA.legacy ||
      !("data" in parsed)
    ) {
      return { status: "corrupt", raw };
    }
    if (schemaVersion > STORAGE_SCHEMA.current) {
      return { status: "unsupported", raw, schemaVersion };
    }
    // Envelope data must still look like the document; a hand-edited or
    // truncated envelope is corrupt, not a licence to substitute defaults.
    if (!isLegacyShape(parsed.data)) return { status: "corrupt", raw };
    return {
      status: "valid",
      data: parsed.data,
      schemaVersion,
      migrated: schemaVersion < STORAGE_SCHEMA.current,
    };
  }

  if (!isLegacyShape(parsed)) return { status: "corrupt", raw };
  return {
    status: "valid",
    data: parsed,
    schemaVersion: STORAGE_SCHEMA.legacy,
    migrated: true,
  };
}

export type SaveResult =
  | { ok: true }
  | { ok: false; reason: "quota" | "unavailable" | "unknown"; error: unknown };

/** Legacy DOMException codes for storage-quota failures (WebKit / Firefox). */
const QUOTA_ERROR_CODES = { webkit: 22, firefox: 1014 } as const;

export function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, code } = error as { name?: unknown; code?: unknown };
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    code === QUOTA_ERROR_CODES.webkit ||
    code === QUOTA_ERROR_CODES.firefox
  );
}

/** Write a document in the current envelope; failures are reported, never thrown. */
export function writeEnvelope<TData>(
  storage: StorageLike | null,
  key: string,
  data: TData,
): SaveResult {
  if (!storage) return { ok: false, reason: "unavailable", error: null };
  try {
    storage.setItem(key, serializeEnvelope(data));
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: isQuotaError(error) ? "quota" : "unknown", error };
  }
}

/**
 * Preserve an original raw payload in the backup slot before anything
 * overwrites the main key (migration, repair, import, recovery).
 * Best-effort: returns false when the backup itself could not be written
 * (e.g. quota), so callers can warn instead of proceeding silently.
 */
export function preserveRawBackup(
  storage: StorageLike | null,
  backupKey: string,
  raw: string,
): boolean {
  if (!storage) return false;
  try {
    if (storage.getItem(backupKey) === raw) return true;
    storage.setItem(backupKey, raw);
    return true;
  } catch {
    return false;
  }
}

export type StoredDocumentResult<TState> =
  | { status: "none" }
  | {
      status: "valid";
      state: TState;
      /** Integrity issues found (and repaired) while loading. */
      issueCount: number;
      migrated: boolean;
      sourceKey: string;
      /** Original raw payload, for backup preservation before repair writes. */
      raw: string;
    }
  | {
      status: "corrupt" | "unsupported";
      raw: string;
      sourceKey: string;
      schemaVersion?: number;
      /** Whether the original payload was copied to the backup slot. */
      backupPreserved: boolean;
    };

export interface ParsedDocument<TState> {
  state: TState;
  issueCount: number;
}

/**
 * Load one stored document, distinguishing none / valid / corrupt /
 * unsupported. The first present key wins (current before legacy): a
 * corrupt current payload is reported for recovery instead of silently
 * falling back to older data. On migration or integrity repair the
 * original raw payload is preserved in the backup slot before the
 * caller's autosave writes the upgraded document.
 */
export function loadStoredDocument<TState>(options: {
  storage: StorageLike | null;
  key: string;
  legacyKeys?: readonly string[];
  backupKey: string;
  parse: (raw: string) => PayloadParseResult;
  toState: (data: unknown) => ParsedDocument<TState>;
}): StoredDocumentResult<TState> {
  const { storage, key, legacyKeys = [], backupKey, parse, toState } = options;
  if (!storage) return { status: "none" };

  for (const sourceKey of [key, ...legacyKeys]) {
    let raw: string | null;
    try {
      raw = storage.getItem(sourceKey);
    } catch {
      // Storage itself is unreadable (blocked cookies etc.). Treat as no
      // data rather than corrupt: there is no payload to preserve, and
      // saves will surface their own failure.
      return { status: "none" };
    }
    if (raw === null) continue;

    const parsed = parse(raw);
    if (parsed.status !== "valid") {
      // Preserve the damaged payload in the backup slot ONLY when the
      // slot is empty (or already holds it). Overwriting an existing
      // backup would destroy the very copy the recovery flow offers to
      // restore, making "Restore backup" unreachable (B-20, M8). The
      // damaged payload itself stays in the main key — autosave is
      // disabled during recovery — and can be exported from there.
      let existingBackup: string | null = null;
      try {
        existingBackup = storage.getItem(backupKey);
      } catch {
        existingBackup = null;
      }
      const backupPreserved =
        existingBackup === null || existingBackup === raw
          ? preserveRawBackup(storage, backupKey, raw)
          : false;
      return {
        status: parsed.status,
        raw,
        sourceKey,
        schemaVersion: parsed.status === "unsupported" ? parsed.schemaVersion : undefined,
        backupPreserved,
      };
    }

    const { state, issueCount } = toState(parsed.data);
    if (parsed.migrated || issueCount > 0) {
      preserveRawBackup(storage, backupKey, raw);
    }
    return {
      status: "valid",
      state,
      issueCount,
      migrated: parsed.migrated,
      sourceKey,
      raw,
    };
  }

  return { status: "none" };
}

/**
 * Read and classify the backup slot without touching the main key.
 * Returns null when there is no backup at all.
 */
export function loadBackupDocument<TState>(options: {
  storage: StorageLike | null;
  backupKey: string;
  parse: (raw: string) => PayloadParseResult;
  toState: (data: unknown) => ParsedDocument<TState>;
}): StoredDocumentResult<TState> | null {
  const { storage, backupKey, parse, toState } = options;
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(backupKey);
  } catch {
    return null;
  }
  if (raw === null) return null;
  const parsed = parse(raw);
  if (parsed.status !== "valid") {
    return {
      status: parsed.status,
      raw,
      sourceKey: backupKey,
      schemaVersion: parsed.status === "unsupported" ? parsed.schemaVersion : undefined,
      backupPreserved: true,
    };
  }
  const { state, issueCount } = toState(parsed.data);
  return {
    status: "valid",
    state,
    issueCount,
    migrated: parsed.migrated,
    sourceKey: backupKey,
    raw,
  };
}
