import { DOCUMENT_CATEGORIES, VAULT, type DocumentCategory } from "../../config/app-config";
import { uid } from "./helpers";

/**
 * Secure document vault cryptography (M12, docs/SECURITY_MODEL.md).
 *
 * Design (WebCrypto only, no dependencies, no backend):
 * - Each startup vault has a random 256-bit data-encryption key (DEK).
 * - The DEK is never stored in plaintext. Two wrapped copies are
 *   stored: one under a key derived from the master password, one
 *   under a key derived from a one-time recovery code. Derivation is
 *   PBKDF2-HMAC-SHA-256 (VAULT.kdfIterations) with per-copy salts;
 *   wrapping is AES-256-GCM encryption of the raw DEK.
 * - Every file's bytes and metadata (name/category/size/type/dates)
 *   are AES-256-GCM encrypted under the DEK with a fresh IV, so the
 *   stored records reveal neither content nor filenames.
 * - Unlocking keeps the raw DEK in memory only (for password change /
 *   recovery-code regeneration re-wrapping); locking drops it.
 * - Losing both the master password and the recovery code makes the
 *   vault unrecoverable by design — there is no reset and no server.
 *
 * This module is storage-free: vault-store.ts persists the records,
 * and the same encrypted records form the protected vault backup
 * file used for device transfer.
 */

export interface WrappedKey {
  /** PBKDF2 salt, base64. */
  salt: string;
  /** AES-GCM IV for the wrapped DEK, base64. */
  iv: string;
  /** Encrypted raw DEK, base64. */
  ciphertext: string;
  iterations: number;
}

export interface VaultMeta {
  /** Startup this vault belongs to. */
  id: string;
  version: typeof VAULT.formatVersion;
  createdAt: string;
  updatedAt: string;
  passwordWrap: WrappedKey;
  recoveryWrap: WrappedKey;
}

export interface VaultFileMeta {
  id: string;
  startupId: string;
  name: string;
  category: DocumentCategory;
  mimeType: string;
  size: number;
  createdAt: string;
  updatedAt: string;
}

/** One stored vault file: everything sensitive is ciphertext. */
export interface VaultFileRecord {
  id: string;
  startupId: string;
  /** Encrypted VaultFileMeta JSON. */
  metaIv: string;
  metaCiphertext: string;
  /** Encrypted file bytes. */
  iv: string;
  ciphertext: string;
}

/** Protected vault backup file (device transfer / recovery). */
export interface VaultBackup {
  kind: typeof VAULT.backupKind;
  version: typeof VAULT.formatVersion;
  exportedAt: string;
  startupId: string;
  startupName: string;
  meta: VaultMeta;
  files: VaultFileRecord[];
}

/** Password-protected workspace backup file. */
export interface ProtectedWorkspaceBackup {
  kind: typeof VAULT.protectedWorkspaceKind;
  version: typeof VAULT.formatVersion;
  exportedAt: string;
  salt: string;
  iv: string;
  iterations: number;
  /** AES-GCM ciphertext of the normal workspace-backup JSON. */
  ciphertext: string;
}

function subtle(): SubtleCrypto {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("WebCrypto is unavailable in this browser/context");
  }
  return crypto.subtle;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

async function deriveWrappingKey(
  secret: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const material = await subtle().importKey(
    "raw",
    new TextEncoder().encode(secret),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle().deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function wrapDataKey(secret: string, dataKey: Uint8Array): Promise<WrappedKey> {
  const salt = randomBytes(VAULT.saltBytes);
  const iv = randomBytes(VAULT.ivBytes);
  const wrappingKey = await deriveWrappingKey(secret, salt, VAULT.kdfIterations);
  const ciphertext = await subtle().encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    wrappingKey,
    dataKey as BufferSource,
  );
  return {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
    iterations: VAULT.kdfIterations,
  };
}

/** Unwrap the DEK; rejects (throws) when the secret is wrong. */
async function unwrapDataKey(secret: string, wrapped: WrappedKey): Promise<Uint8Array> {
  const wrappingKey = await deriveWrappingKey(
    secret,
    base64ToBytes(wrapped.salt),
    wrapped.iterations,
  );
  const plaintext = await subtle().decrypt(
    { name: "AES-GCM", iv: base64ToBytes(wrapped.iv) as BufferSource },
    wrappingKey,
    base64ToBytes(wrapped.ciphertext) as BufferSource,
  );
  return new Uint8Array(plaintext);
}

async function importDataKey(dataKey: Uint8Array): Promise<CryptoKey> {
  return subtle().importKey("raw", dataKey as BufferSource, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

/** Recovery code: grouped base64url, shown once, never stored. */
export function generateRecoveryCode(): string {
  const raw = bytesToBase64(randomBytes(VAULT.recoveryCodeBytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  return raw.replace(/(.{8})(?=.)/g, "$1-");
}

/** Normalize a typed recovery code (grouping/case tolerant). */
export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[\s-]/g, "");
}

function recoverySecret(code: string): string {
  // The wrap was made with the grouped form's normalized secret.
  return normalizeRecoveryCode(code);
}

export interface CreatedVault {
  meta: VaultMeta;
  /** Raw DEK, memory only. */
  dataKey: Uint8Array;
  /** Show once to the user; only its wrapped copy is stored. */
  recoveryCode: string;
}

/** Create a vault for a startup protected by a master password. */
export async function createVault(startupId: string, password: string): Promise<CreatedVault> {
  const dataKey = randomBytes(VAULT.dataKeyBytes);
  const recoveryCode = generateRecoveryCode();
  const now = new Date().toISOString();
  const meta: VaultMeta = {
    id: startupId,
    version: VAULT.formatVersion,
    createdAt: now,
    updatedAt: now,
    passwordWrap: await wrapDataKey(password, dataKey),
    recoveryWrap: await wrapDataKey(recoverySecret(recoveryCode), dataKey),
  };
  return { meta, dataKey, recoveryCode };
}

/** Unlock with the master password; null when the password is wrong. */
export async function unlockVaultWithPassword(
  meta: VaultMeta,
  password: string,
): Promise<Uint8Array | null> {
  try {
    return await unwrapDataKey(password, meta.passwordWrap);
  } catch {
    return null;
  }
}

/** Unlock with the recovery code; null when the code is wrong. */
export async function unlockVaultWithRecoveryCode(
  meta: VaultMeta,
  recoveryCode: string,
): Promise<Uint8Array | null> {
  try {
    return await unwrapDataKey(recoverySecret(recoveryCode), meta.recoveryWrap);
  } catch {
    return null;
  }
}

/** Re-wrap the DEK under a new master password (vault must be unlocked). */
export async function changeVaultPassword(
  meta: VaultMeta,
  dataKey: Uint8Array,
  newPassword: string,
): Promise<VaultMeta> {
  return {
    ...meta,
    updatedAt: new Date().toISOString(),
    passwordWrap: await wrapDataKey(newPassword, dataKey),
  };
}

/** Issue a fresh recovery code, invalidating the old one. */
export async function regenerateRecoveryCode(
  meta: VaultMeta,
  dataKey: Uint8Array,
): Promise<{ meta: VaultMeta; recoveryCode: string }> {
  const recoveryCode = generateRecoveryCode();
  return {
    meta: {
      ...meta,
      updatedAt: new Date().toISOString(),
      recoveryWrap: await wrapDataKey(recoverySecret(recoveryCode), dataKey),
    },
    recoveryCode,
  };
}

async function encryptWithDataKey(
  dataKey: Uint8Array,
  plaintext: Uint8Array,
): Promise<{ iv: string; ciphertext: string }> {
  const iv = randomBytes(VAULT.ivBytes);
  const key = await importDataKey(dataKey);
  const ciphertext = await subtle().encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    plaintext as BufferSource,
  );
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) };
}

async function decryptWithDataKey(
  dataKey: Uint8Array,
  iv: string,
  ciphertext: string,
): Promise<Uint8Array> {
  const key = await importDataKey(dataKey);
  const plaintext = await subtle().decrypt(
    { name: "AES-GCM", iv: base64ToBytes(iv) as BufferSource },
    key,
    base64ToBytes(ciphertext) as BufferSource,
  );
  return new Uint8Array(plaintext);
}

/** Encrypt one file (bytes + metadata) into its stored record. */
export async function encryptVaultFile(
  dataKey: Uint8Array,
  meta: Omit<VaultFileMeta, "id" | "createdAt" | "updatedAt">,
  bytes: Uint8Array,
): Promise<{ record: VaultFileRecord; meta: VaultFileMeta }> {
  const now = new Date().toISOString();
  const fullMeta: VaultFileMeta = { ...meta, id: uid(), createdAt: now, updatedAt: now };
  const encryptedMeta = await encryptWithDataKey(
    dataKey,
    new TextEncoder().encode(JSON.stringify(fullMeta)),
  );
  const encryptedBytes = await encryptWithDataKey(dataKey, bytes);
  return {
    meta: fullMeta,
    record: {
      id: fullMeta.id,
      startupId: fullMeta.startupId,
      metaIv: encryptedMeta.iv,
      metaCiphertext: encryptedMeta.ciphertext,
      iv: encryptedBytes.iv,
      ciphertext: encryptedBytes.ciphertext,
    },
  };
}

/** Re-encrypt metadata after a rename/category change. */
export async function updateVaultFileMeta(
  dataKey: Uint8Array,
  record: VaultFileRecord,
  meta: VaultFileMeta,
): Promise<VaultFileRecord> {
  const encryptedMeta = await encryptWithDataKey(
    dataKey,
    new TextEncoder().encode(JSON.stringify({ ...meta, updatedAt: new Date().toISOString() })),
  );
  return { ...record, metaIv: encryptedMeta.iv, metaCiphertext: encryptedMeta.ciphertext };
}

function sanitizeFileMeta(value: unknown): VaultFileMeta | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<VaultFileMeta>;
  if (typeof raw.id !== "string" || typeof raw.startupId !== "string") return null;
  if (typeof raw.name !== "string" || !raw.name) return null;
  return {
    id: raw.id,
    startupId: raw.startupId,
    name: raw.name,
    category: DOCUMENT_CATEGORIES.includes(raw.category as DocumentCategory)
      ? (raw.category as DocumentCategory)
      : "other",
    mimeType: typeof raw.mimeType === "string" ? raw.mimeType : "application/octet-stream",
    size: typeof raw.size === "number" && raw.size >= 0 ? raw.size : 0,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date(0).toISOString(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date(0).toISOString(),
  };
}

/** Decrypt a record's metadata; null when it does not decrypt/parse. */
export async function decryptVaultFileMeta(
  dataKey: Uint8Array,
  record: VaultFileRecord,
): Promise<VaultFileMeta | null> {
  try {
    const plaintext = await decryptWithDataKey(dataKey, record.metaIv, record.metaCiphertext);
    return sanitizeFileMeta(JSON.parse(new TextDecoder().decode(plaintext)));
  } catch {
    return null;
  }
}

/** Decrypt a record's file bytes; throws when tampered/wrong key. */
export async function decryptVaultFile(
  dataKey: Uint8Array,
  record: VaultFileRecord,
): Promise<Uint8Array> {
  return decryptWithDataKey(dataKey, record.iv, record.ciphertext);
}

// --- Protected backups ---------------------------------------------------

export function makeVaultBackup(
  startupName: string,
  meta: VaultMeta,
  files: VaultFileRecord[],
): VaultBackup {
  return {
    kind: VAULT.backupKind,
    version: VAULT.formatVersion,
    exportedAt: new Date().toISOString(),
    startupId: meta.id,
    startupName,
    meta,
    files,
  };
}

function isWrappedKey(value: unknown): value is WrappedKey {
  if (!value || typeof value !== "object") return false;
  const raw = value as Partial<WrappedKey>;
  return (
    typeof raw.salt === "string" &&
    typeof raw.iv === "string" &&
    typeof raw.ciphertext === "string" &&
    typeof raw.iterations === "number" &&
    raw.iterations > 0
  );
}

/** Validate a vault backup file's shape; null when invalid/unsupported. */
export function parseVaultBackup(raw: string): VaultBackup | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const backup = parsed as Partial<VaultBackup>;
  if (backup.kind !== VAULT.backupKind || backup.version !== VAULT.formatVersion) return null;
  if (typeof backup.startupId !== "string" || !backup.startupId) return null;
  const meta = backup.meta as Partial<VaultMeta> | undefined;
  if (!meta || meta.id !== backup.startupId || meta.version !== VAULT.formatVersion) return null;
  if (!isWrappedKey(meta.passwordWrap) || !isWrappedKey(meta.recoveryWrap)) return null;
  if (!Array.isArray(backup.files)) return null;
  for (const file of backup.files as Partial<VaultFileRecord>[]) {
    if (
      typeof file.id !== "string" ||
      file.startupId !== backup.startupId ||
      typeof file.metaIv !== "string" ||
      typeof file.metaCiphertext !== "string" ||
      typeof file.iv !== "string" ||
      typeof file.ciphertext !== "string"
    ) {
      return null;
    }
  }
  return backup as VaultBackup;
}

/**
 * Encrypt a workspace-backup JSON under a password (protected backup
 * for device transfer). The plaintext is the exact file the normal
 * restore flow validates.
 */
export async function encryptProtectedWorkspace(
  workspaceBackupJson: string,
  password: string,
): Promise<ProtectedWorkspaceBackup> {
  const salt = randomBytes(VAULT.saltBytes);
  const iv = randomBytes(VAULT.ivBytes);
  const key = await deriveWrappingKey(password, salt, VAULT.kdfIterations);
  const ciphertext = await subtle().encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    new TextEncoder().encode(workspaceBackupJson) as BufferSource,
  );
  return {
    kind: VAULT.protectedWorkspaceKind,
    version: VAULT.formatVersion,
    exportedAt: new Date().toISOString(),
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    iterations: VAULT.kdfIterations,
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export function isProtectedWorkspaceBackup(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Boolean(
      parsed &&
      typeof parsed === "object" &&
      (parsed as Partial<ProtectedWorkspaceBackup>).kind === VAULT.protectedWorkspaceKind,
    );
  } catch {
    return false;
  }
}

/** Decrypt a protected workspace backup; null on wrong password/shape. */
export async function decryptProtectedWorkspace(
  raw: string,
  password: string,
): Promise<string | null> {
  let parsed: Partial<ProtectedWorkspaceBackup>;
  try {
    parsed = JSON.parse(raw) as Partial<ProtectedWorkspaceBackup>;
  } catch {
    return null;
  }
  if (
    parsed.kind !== VAULT.protectedWorkspaceKind ||
    parsed.version !== VAULT.formatVersion ||
    typeof parsed.salt !== "string" ||
    typeof parsed.iv !== "string" ||
    typeof parsed.ciphertext !== "string" ||
    typeof parsed.iterations !== "number"
  ) {
    return null;
  }
  try {
    const key = await deriveWrappingKey(password, base64ToBytes(parsed.salt), parsed.iterations);
    const plaintext = await subtle().decrypt(
      { name: "AES-GCM", iv: base64ToBytes(parsed.iv) as BufferSource },
      key,
      base64ToBytes(parsed.ciphertext) as BufferSource,
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    return null;
  }
}
