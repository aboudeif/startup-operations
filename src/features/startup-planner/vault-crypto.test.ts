import { describe, expect, it } from "vitest";
import {
  changeVaultPassword,
  createVault,
  decryptProtectedWorkspace,
  decryptVaultFile,
  decryptVaultFileMeta,
  encryptProtectedWorkspace,
  encryptVaultFile,
  isProtectedWorkspaceBackup,
  makeVaultBackup,
  parseVaultBackup,
  regenerateRecoveryCode,
  unlockVaultWithPassword,
  unlockVaultWithRecoveryCode,
} from "./vault-crypto";

const PASSWORD = "correct horse battery staple";

describe("secure vault crypto (M12)", () => {
  it("creates a vault whose stored meta contains no plaintext key/password", async () => {
    const { meta, recoveryCode } = await createVault("startup-1", PASSWORD);
    const serialized = JSON.stringify(meta);
    expect(serialized).not.toContain(PASSWORD);
    expect(serialized).not.toContain(recoveryCode.replaceAll("-", ""));
    expect(meta.passwordWrap.iterations).toBeGreaterThanOrEqual(600_000);
    expect(meta.passwordWrap.salt).not.toBe(meta.recoveryWrap.salt);
  });

  it("unlocks with password and recovery code; wrong secrets fail", async () => {
    const { meta, dataKey, recoveryCode } = await createVault("startup-1", PASSWORD);
    expect(await unlockVaultWithPassword(meta, PASSWORD)).toEqual(dataKey);
    expect(await unlockVaultWithPassword(meta, "wrong password")).toBeNull();
    expect(await unlockVaultWithRecoveryCode(meta, recoveryCode)).toEqual(dataKey);
    // Grouping/case tolerant typing.
    expect(await unlockVaultWithRecoveryCode(meta, recoveryCode.replaceAll("-", " "))).toEqual(
      dataKey,
    );
    expect(await unlockVaultWithRecoveryCode(meta, "AAAA-BBBB")).toBeNull();
  });

  it("encrypts file bytes and metadata; tampering is detected", async () => {
    const { dataKey } = await createVault("startup-1", PASSWORD);
    const bytes = new TextEncoder().encode("secret contract contents");
    const { record, meta } = await encryptVaultFile(
      dataKey,
      {
        startupId: "startup-1",
        name: "contract.pdf",
        category: "contract",
        mimeType: "application/pdf",
        size: bytes.length,
      },
      bytes,
    );
    const serialized = JSON.stringify(record);
    expect(serialized).not.toContain("contract.pdf");
    expect(serialized).not.toContain("secret");
    expect(await decryptVaultFileMeta(dataKey, record)).toEqual(meta);
    expect(new TextDecoder().decode(await decryptVaultFile(dataKey, record))).toBe(
      "secret contract contents",
    );
    const tampered = { ...record, ciphertext: record.ciphertext.replace(/.$/, "A") };
    await expect(decryptVaultFile(dataKey, tampered)).rejects.toThrow();
    // A different vault's key cannot read it.
    const other = await createVault("startup-2", PASSWORD);
    expect(await decryptVaultFileMeta(other.dataKey, record)).toBeNull();
  });

  it("password change and recovery regeneration re-wrap the same data key", async () => {
    const { meta, dataKey, recoveryCode } = await createVault("startup-1", PASSWORD);
    const changed = await changeVaultPassword(meta, dataKey, "a brand new password");
    expect(await unlockVaultWithPassword(changed, PASSWORD)).toBeNull();
    expect(await unlockVaultWithPassword(changed, "a brand new password")).toEqual(dataKey);
    // Recovery code still works after a password change.
    expect(await unlockVaultWithRecoveryCode(changed, recoveryCode)).toEqual(dataKey);

    const regenerated = await regenerateRecoveryCode(changed, dataKey);
    expect(await unlockVaultWithRecoveryCode(regenerated.meta, recoveryCode)).toBeNull();
    expect(await unlockVaultWithRecoveryCode(regenerated.meta, regenerated.recoveryCode)).toEqual(
      dataKey,
    );
  });

  it("vault backup round-trips through parse; invalid files rejected", async () => {
    const { meta, dataKey } = await createVault("startup-1", PASSWORD);
    const { record } = await encryptVaultFile(
      dataKey,
      {
        startupId: "startup-1",
        name: "report.txt",
        category: "report",
        mimeType: "text/plain",
        size: 3,
      },
      new TextEncoder().encode("abc"),
    );
    const backup = makeVaultBackup("Acme", meta, [record]);
    expect(parseVaultBackup(JSON.stringify(backup))).toEqual(backup);
    expect(parseVaultBackup("{}")).toBeNull();
    expect(parseVaultBackup("not json")).toBeNull();
    const mismatched = { ...backup, startupId: "other" };
    expect(parseVaultBackup(JSON.stringify(mismatched))).toBeNull();
  });

  it("protected workspace backup encrypts and decrypts only with the password", async () => {
    const workspaceJson = JSON.stringify({ kind: "startup-operations-workspace", secret: 42 });
    const protectedBackup = await encryptProtectedWorkspace(workspaceJson, PASSWORD);
    const serialized = JSON.stringify(protectedBackup);
    expect(serialized).not.toContain("secret");
    expect(isProtectedWorkspaceBackup(serialized)).toBe(true);
    expect(isProtectedWorkspaceBackup(workspaceJson)).toBe(false);
    expect(await decryptProtectedWorkspace(serialized, PASSWORD)).toBe(workspaceJson);
    expect(await decryptProtectedWorkspace(serialized, "wrong")).toBeNull();
  });
});
