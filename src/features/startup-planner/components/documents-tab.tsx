import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileLock2, KeyRound, Lock, ShieldCheck, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DOCUMENT_CATEGORIES,
  STARTUP_EXPORT_FILENAMES,
  VAULT,
  type DocumentCategory,
} from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { downloadTextFile } from "../helpers";
import type { WorkspaceBackupResult } from "../storage-service";
import { validateWorkspaceBackup } from "../storage-service";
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
  updateVaultFileMeta,
  type VaultBackup,
  type VaultFileMeta,
  type VaultFileRecord,
  type VaultMeta,
} from "../vault-crypto";
import {
  deleteVault,
  deleteVaultFile,
  listVaultFiles,
  loadVaultMeta,
  replaceVault,
  saveVaultFile,
  saveVaultMeta,
} from "../vault-store";
import { ConfirmDialog } from "./confirm-dialog";

const selectClassName =
  "min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

function slugify(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "startup";
}

interface ListedFile {
  record: VaultFileRecord;
  meta: VaultFileMeta;
}

/**
 * Secure Documents (M12): per-startup encrypted vault UI. The raw
 * data key lives only in this component's memory while unlocked;
 * switching startup remounts the tab (key prop) and drops it.
 */
export function DocumentsTab({
  startupId,
  startupName,
  exportWorkspaceJson,
  onProtectedRestore,
}: {
  startupId: string;
  startupName: string;
  /** Current workspace backup JSON (page-owned state). */
  exportWorkspaceJson: () => string;
  /** Hand a validated decrypted backup to the page restore flow. */
  onProtectedRestore: (backup: Extract<WorkspaceBackupResult, { status: "valid" }>) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [vaultMeta, setVaultMeta] = useState<VaultMeta | null>(null);
  const [dataKey, setDataKey] = useState<Uint8Array | null>(null);
  const [files, setFiles] = useState<ListedFile[]>([]);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [shownRecoveryCode, setShownRecoveryCode] = useState<string | null>(null);
  const [category, setCategory] = useState<DocumentCategory>("business");
  const [filter, setFilter] = useState<DocumentCategory | "all">("all");
  const [pendingDeleteFile, setPendingDeleteFile] = useState<ListedFile | null>(null);
  const [pendingVaultImport, setPendingVaultImport] = useState<VaultBackup | null>(null);
  const [deleteVaultOpen, setDeleteVaultOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [protectedPassword, setProtectedPassword] = useState("");
  const [pendingProtectedRaw, setPendingProtectedRaw] = useState<string | null>(null);
  const [protectedImportPassword, setProtectedImportPassword] = useState("");
  const autoLockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lock = useCallback((notify: boolean) => {
    setDataKey(null);
    setFiles([]);
    setPassword("");
    setRecoveryInput("");
    if (notify) toast.info(STRINGS.vault.locked);
  }, []);

  const armAutoLock = useCallback(() => {
    if (autoLockTimer.current) clearTimeout(autoLockTimer.current);
    autoLockTimer.current = setTimeout(() => {
      lock(false);
      toast.info(STRINGS.vault.autoLocked);
    }, VAULT.autoLockMs);
  }, [lock]);

  useEffect(() => {
    let cancelled = false;
    loadVaultMeta(startupId)
      .then((meta) => {
        if (!cancelled) setVaultMeta(meta);
      })
      .catch(() => {
        if (!cancelled) toast.error(STRINGS.vault.vaultError);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      if (autoLockTimer.current) clearTimeout(autoLockTimer.current);
    };
  }, [startupId]);

  const refreshFiles = useCallback(
    async (key: Uint8Array) => {
      const records = await listVaultFiles(startupId);
      const listed: ListedFile[] = [];
      for (const record of records) {
        const meta = await decryptVaultFileMeta(key, record);
        if (meta) listed.push({ record, meta });
      }
      listed.sort((a, b) => b.meta.createdAt.localeCompare(a.meta.createdAt));
      setFiles(listed);
    },
    [startupId],
  );

  const unlockWith = async (key: Uint8Array | null, wrongMessage: string) => {
    if (!key) {
      toast.error(wrongMessage);
      return;
    }
    setDataKey(key);
    setPassword("");
    setRecoveryInput("");
    await refreshFiles(key);
    armAutoLock();
    toast.success(STRINGS.vault.unlocked);
  };

  const create = async () => {
    if (password.length < VAULT.minPasswordLength) {
      toast.error(STRINGS.vault.passwordTooShort(VAULT.minPasswordLength));
      return;
    }
    if (password !== confirmPassword) {
      toast.error(STRINGS.vault.passwordMismatch);
      return;
    }
    try {
      const created = await createVault(startupId, password);
      await saveVaultMeta(created.meta);
      setVaultMeta(created.meta);
      setDataKey(created.dataKey);
      setFiles([]);
      setPassword("");
      setConfirmPassword("");
      setShownRecoveryCode(created.recoveryCode);
      armAutoLock();
    } catch {
      toast.error(STRINGS.vault.vaultError);
    }
  };

  const uploadFiles = async (fileList: FileList) => {
    if (!dataKey) return;
    armAutoLock();
    for (const file of [...fileList]) {
      if (file.size > VAULT.maxFileBytes) {
        toast.error(STRINGS.vault.fileTooLarge(file.name));
        continue;
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { record } = await encryptVaultFile(
          dataKey,
          {
            startupId,
            name: file.name,
            category,
            mimeType: file.type || "application/octet-stream",
            size: file.size,
          },
          bytes,
        );
        await saveVaultFile(record);
        toast.success(STRINGS.vault.fileAdded(file.name));
      } catch {
        toast.error(STRINGS.vault.vaultError);
      }
    }
    await refreshFiles(dataKey);
  };

  const downloadFile = async (listed: ListedFile) => {
    if (!dataKey) return;
    armAutoLock();
    try {
      const bytes = await decryptVaultFile(dataKey, listed.record);
      const blob = new Blob([bytes as BlobPart], { type: listed.meta.mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = listed.meta.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(STRINGS.vault.vaultError);
    }
  };

  const changeCategory = async (listed: ListedFile, nextCategory: DocumentCategory) => {
    if (!dataKey) return;
    armAutoLock();
    const updated = await updateVaultFileMeta(dataKey, listed.record, {
      ...listed.meta,
      category: nextCategory,
    });
    await saveVaultFile(updated);
    await refreshFiles(dataKey);
  };

  const exportVaultBackup = async () => {
    if (!vaultMeta) return;
    try {
      const records = await listVaultFiles(startupId);
      downloadTextFile(
        `${slugify(startupName)}${STARTUP_EXPORT_FILENAMES.vaultBackupSuffix}`,
        JSON.stringify(makeVaultBackup(startupName, vaultMeta, records), null, 2),
      );
    } catch {
      toast.error(STRINGS.vault.vaultError);
    }
  };

  const importVaultBackupFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const backup = parseVaultBackup(String(reader.result));
      if (!backup) {
        toast.error(STRINGS.vault.importVaultInvalid);
        return;
      }
      setPendingVaultImport(backup);
    };
    reader.onerror = () => toast.error(STRINGS.vault.importVaultInvalid);
    reader.readAsText(file);
  };

  const confirmVaultImport = async () => {
    if (!pendingVaultImport) return;
    try {
      // The backup may come from another device/startup: re-home its
      // meta and records to this startup. Ciphertext is untouched, so
      // its password/recovery code keep working.
      const meta: VaultMeta = { ...pendingVaultImport.meta, id: startupId };
      const records = pendingVaultImport.files.map((record) => ({ ...record, startupId }));
      await replaceVault(meta, records);
      setVaultMeta(meta);
      lock(false);
      toast.success(STRINGS.vault.importVaultDone);
    } catch {
      toast.error(STRINGS.vault.vaultError);
    } finally {
      setPendingVaultImport(null);
    }
  };

  const exportProtectedWorkspace = async () => {
    if (protectedPassword.length < VAULT.minPasswordLength) {
      toast.error(STRINGS.vault.passwordTooShort(VAULT.minPasswordLength));
      return;
    }
    const protectedBackup = await encryptProtectedWorkspace(
      exportWorkspaceJson(),
      protectedPassword,
    );
    downloadTextFile(
      `${slugify(startupName)}${STARTUP_EXPORT_FILENAMES.protectedWorkspaceSuffix}`,
      JSON.stringify(protectedBackup, null, 2),
    );
    setProtectedPassword("");
    toast.success(STRINGS.vault.protectedExportDone);
  };

  const importProtectedWorkspaceFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result);
      if (!isProtectedWorkspaceBackup(raw)) {
        toast.error(STRINGS.vault.protectedWrongPassword);
        return;
      }
      setPendingProtectedRaw(raw);
    };
    reader.onerror = () => toast.error(STRINGS.vault.protectedWrongPassword);
    reader.readAsText(file);
  };

  const confirmProtectedImport = async () => {
    if (!pendingProtectedRaw) return;
    const decrypted = await decryptProtectedWorkspace(pendingProtectedRaw, protectedImportPassword);
    if (!decrypted) {
      toast.error(STRINGS.vault.protectedWrongPassword);
      return;
    }
    const validated = validateWorkspaceBackup(decrypted);
    if (validated.status !== "valid") {
      toast.error(STRINGS.startups.restoreInvalid);
      return;
    }
    setPendingProtectedRaw(null);
    setProtectedImportPassword("");
    onProtectedRestore(validated);
  };

  const visibleFiles = files.filter((file) => filter === "all" || file.meta.category === filter);

  return (
    <div className="space-y-4 sm:space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileLock2 aria-hidden="true" className="h-4 w-4" /> {STRINGS.vault.title}
            {vaultMeta && (
              <Badge variant={dataKey ? "secondary" : "outline"} className="rounded-full">
                {dataKey ? STRINGS.vault.unlocked : STRINGS.vault.locked}
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            {STRINGS.vault.description} {STRINGS.vault.passwordLossWarning}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {loading ? (
            <p role="status" className="text-sm text-muted-foreground">
              {STRINGS.common.loading(STRINGS.vault.title)}
            </p>
          ) : !vaultMeta ? (
            <div className="max-w-lg space-y-4">
              <div>
                <h3 className="text-sm font-medium">{STRINGS.vault.setupTitle}</h3>
                <p className="text-sm text-muted-foreground">{STRINGS.vault.setupDescription}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="vault-password">{STRINGS.vault.password}</Label>
                <Input
                  id="vault-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {STRINGS.vault.passwordHelp(VAULT.minPasswordLength)}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="vault-confirm-password">{STRINGS.vault.confirmPassword}</Label>
                <Input
                  id="vault-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
              <Button onClick={create} className="min-h-11 cursor-pointer">
                <ShieldCheck aria-hidden="true" className="mr-1.5 h-4 w-4" />
                {STRINGS.vault.createVault}
              </Button>
            </div>
          ) : !dataKey ? (
            <div className="max-w-lg space-y-4">
              <div>
                <h3 className="text-sm font-medium">{STRINGS.vault.unlockTitle}</h3>
                <p className="text-sm text-muted-foreground">{STRINGS.vault.unlockDescription}</p>
              </div>
              {useRecovery ? (
                <div className="space-y-2">
                  <Label htmlFor="vault-recovery-code">{STRINGS.vault.recoveryCode}</Label>
                  <Input
                    id="vault-recovery-code"
                    autoComplete="off"
                    value={recoveryInput}
                    onChange={(event) => setRecoveryInput(event.target.value)}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="vault-unlock-password">{STRINGS.vault.password}</Label>
                  <Input
                    id="vault-unlock-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        void unlockVaultWithPassword(vaultMeta, password).then((key) =>
                          unlockWith(key, STRINGS.vault.wrongPassword),
                        );
                      }
                    }}
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  className="min-h-11 cursor-pointer"
                  onClick={() =>
                    void (
                      useRecovery
                        ? unlockVaultWithRecoveryCode(vaultMeta, recoveryInput)
                        : unlockVaultWithPassword(vaultMeta, password)
                    ).then((key) =>
                      unlockWith(
                        key,
                        useRecovery ? STRINGS.vault.wrongRecoveryCode : STRINGS.vault.wrongPassword,
                      ),
                    )
                  }
                >
                  <KeyRound aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  {STRINGS.vault.unlock}
                </Button>
                <Button
                  variant="ghost"
                  className="min-h-11 cursor-pointer"
                  onClick={() => setUseRecovery((current) => !current)}
                >
                  {useRecovery
                    ? STRINGS.vault.unlockWithPassword
                    : STRINGS.vault.unlockWithRecovery}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-2">
                  <Label htmlFor="document-category">{STRINGS.vault.category}</Label>
                  <select
                    id="document-category"
                    className={selectClassName}
                    value={category}
                    onChange={(event) => setCategory(event.target.value as DocumentCategory)}
                  >
                    {DOCUMENT_CATEGORIES.map((entry) => (
                      <option key={entry} value={entry}>
                        {STRINGS.labels.documentCategories[entry]}
                      </option>
                    ))}
                  </select>
                </div>
                <label>
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      if (event.target.files) void uploadFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                  <Button asChild className="min-h-11">
                    <span className="cursor-pointer">
                      <Upload aria-hidden="true" className="mr-1.5 h-4 w-4" />
                      {STRINGS.vault.upload}
                    </span>
                  </Button>
                </label>
                <Button
                  variant="outline"
                  className="min-h-11 cursor-pointer"
                  onClick={() => lock(true)}
                >
                  <Lock aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  {STRINGS.vault.lock}
                </Button>
                <p className="w-full text-xs text-muted-foreground">{STRINGS.vault.uploadHelp}</p>
              </div>

              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={STRINGS.vault.allCategories}
              >
                <Button
                  size="sm"
                  variant={filter === "all" ? "default" : "outline"}
                  className="min-h-10 cursor-pointer"
                  onClick={() => setFilter("all")}
                >
                  {STRINGS.vault.allCategories}
                </Button>
                {DOCUMENT_CATEGORIES.map((entry) => (
                  <Button
                    key={entry}
                    size="sm"
                    variant={filter === entry ? "default" : "outline"}
                    className="min-h-10 cursor-pointer"
                    onClick={() => setFilter(entry)}
                  >
                    {STRINGS.labels.documentCategories[entry]}
                  </Button>
                ))}
              </div>

              {files.length === 0 ? (
                <p className="text-sm text-muted-foreground">{STRINGS.vault.noFiles}</p>
              ) : visibleFiles.length === 0 ? (
                <p className="text-sm text-muted-foreground">{STRINGS.vault.noFilesInCategory}</p>
              ) : (
                <ul className="space-y-2">
                  {visibleFiles.map((listed) => (
                    <li
                      key={listed.meta.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{listed.meta.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {STRINGS.labels.documentCategories[listed.meta.category]} ·{" "}
                          {STRINGS.vault.fileSize(Math.max(1, Math.round(listed.meta.size / 1024)))}{" "}
                          · {new Date(listed.meta.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <select
                        aria-label={`${STRINGS.vault.category} — ${listed.meta.name}`}
                        className={selectClassName}
                        value={listed.meta.category}
                        onChange={(event) =>
                          void changeCategory(listed, event.target.value as DocumentCategory)
                        }
                      >
                        {DOCUMENT_CATEGORIES.map((entry) => (
                          <option key={entry} value={entry}>
                            {STRINGS.labels.documentCategories[entry]}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 cursor-pointer"
                        aria-label={STRINGS.vault.download(listed.meta.name)}
                        onClick={() => void downloadFile(listed)}
                      >
                        <Download aria-hidden="true" className="mr-1.5 h-4 w-4" />
                        {STRINGS.header.export}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="min-h-11 min-w-11 cursor-pointer text-destructive hover:text-destructive"
                        aria-label={STRINGS.vault.deleteFile(listed.meta.name)}
                        onClick={() => setPendingDeleteFile(listed)}
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="vault-new-password">{STRINGS.vault.newPassword}</Label>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      id="vault-new-password"
                      type="password"
                      autoComplete="new-password"
                      className="min-w-48 flex-1"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                    />
                    <Button
                      variant="outline"
                      className="min-h-11 cursor-pointer"
                      onClick={() => {
                        if (newPassword.length < VAULT.minPasswordLength) {
                          toast.error(STRINGS.vault.passwordTooShort(VAULT.minPasswordLength));
                          return;
                        }
                        void changeVaultPassword(vaultMeta, dataKey, newPassword).then(
                          async (meta) => {
                            await saveVaultMeta(meta);
                            setVaultMeta(meta);
                            setNewPassword("");
                            armAutoLock();
                            toast.success(STRINGS.vault.passwordChanged);
                          },
                        );
                      }}
                    >
                      {STRINGS.vault.changePassword}
                    </Button>
                  </div>
                  <Button
                    variant="ghost"
                    className="min-h-11 cursor-pointer"
                    onClick={() =>
                      void regenerateRecoveryCode(vaultMeta, dataKey).then(async (result) => {
                        await saveVaultMeta(result.meta);
                        setVaultMeta(result.meta);
                        setShownRecoveryCode(result.recoveryCode);
                        armAutoLock();
                      })
                    }
                  >
                    {STRINGS.vault.regenerateRecovery}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    {STRINGS.vault.regenerateRecoveryDescription}
                  </p>
                </div>
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    className="min-h-11 cursor-pointer"
                    onClick={() => void exportVaultBackup()}
                  >
                    <Download aria-hidden="true" className="mr-1.5 h-4 w-4" />
                    {STRINGS.vault.exportVaultBackup}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    {STRINGS.vault.exportVaultBackupHelp}
                  </p>
                  <Button
                    variant="ghost"
                    className="min-h-11 cursor-pointer text-destructive hover:text-destructive"
                    onClick={() => setDeleteVaultOpen(true)}
                  >
                    <Trash2 aria-hidden="true" className="mr-1.5 h-4 w-4" />
                    {STRINGS.vault.deleteVault}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{STRINGS.backup.title ?? STRINGS.vault.title}</CardTitle>
          <CardDescription>{STRINGS.vault.exportProtectedWorkspaceHelp}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1 space-y-2">
              <Label htmlFor="protected-workspace-password">
                {STRINGS.vault.protectedPassword}
              </Label>
              <Input
                id="protected-workspace-password"
                type="password"
                autoComplete="new-password"
                value={protectedPassword}
                onChange={(event) => setProtectedPassword(event.target.value)}
              />
            </div>
            <Button
              variant="outline"
              className="min-h-11 cursor-pointer"
              onClick={() => void exportProtectedWorkspace()}
            >
              <Download aria-hidden="true" className="mr-1.5 h-4 w-4" />
              {STRINGS.vault.exportProtectedWorkspace}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <label>
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) importProtectedWorkspaceFile(file);
                  event.target.value = "";
                }}
              />
              <Button variant="outline" asChild className="min-h-11">
                <span className="cursor-pointer">
                  <Upload aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  {STRINGS.vault.importProtectedWorkspace}
                </span>
              </Button>
            </label>
            <label>
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) importVaultBackupFile(file);
                  event.target.value = "";
                }}
              />
              <Button variant="outline" asChild className="min-h-11">
                <span className="cursor-pointer">
                  <Upload aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  {STRINGS.vault.importVaultBackup}
                </span>
              </Button>
            </label>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={shownRecoveryCode !== null}
        onOpenChange={(open) => !open && setShownRecoveryCode(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{STRINGS.vault.recoveryTitle}</DialogTitle>
            <DialogDescription>{STRINGS.vault.recoveryDescription}</DialogDescription>
          </DialogHeader>
          <p
            aria-label={STRINGS.vault.recoveryCodeLabel}
            className="break-all rounded-lg border border-border bg-muted/50 p-3 font-mono text-sm"
          >
            {shownRecoveryCode}
          </p>
          <Button className="min-h-11 cursor-pointer" onClick={() => setShownRecoveryCode(null)}>
            {STRINGS.vault.recoverySaved}
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog
        open={pendingProtectedRaw !== null}
        onOpenChange={(open) => !open && setPendingProtectedRaw(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{STRINGS.vault.protectedImportPasswordTitle}</DialogTitle>
            <DialogDescription>{STRINGS.vault.protectedImportDescription}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="protected-import-password">{STRINGS.vault.protectedPassword}</Label>
            <Input
              id="protected-import-password"
              type="password"
              autoComplete="current-password"
              value={protectedImportPassword}
              onChange={(event) => setProtectedImportPassword(event.target.value)}
            />
          </div>
          <Button className="min-h-11 cursor-pointer" onClick={() => void confirmProtectedImport()}>
            {STRINGS.vault.protectedDecrypt}
          </Button>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingDeleteFile !== null}
        onOpenChange={(open) => !open && setPendingDeleteFile(null)}
        title={STRINGS.vault.deleteFileTitle}
        description={
          pendingDeleteFile ? STRINGS.vault.deleteFileDescription(pendingDeleteFile.meta.name) : ""
        }
        confirmLabel={STRINGS.vault.deleteConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (!pendingDeleteFile || !dataKey) return;
          void deleteVaultFile(pendingDeleteFile.record.id).then(async () => {
            setPendingDeleteFile(null);
            await refreshFiles(dataKey);
            toast.success(STRINGS.vault.fileDeleted);
          });
        }}
      />
      <ConfirmDialog
        open={pendingVaultImport !== null}
        onOpenChange={(open) => !open && setPendingVaultImport(null)}
        title={STRINGS.vault.importVaultTitle}
        description={
          pendingVaultImport
            ? STRINGS.vault.importVaultDescription(
                pendingVaultImport.startupName,
                pendingVaultImport.files.length,
              )
            : ""
        }
        confirmLabel={STRINGS.vault.importVaultConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => void confirmVaultImport()}
      />
      <ConfirmDialog
        open={deleteVaultOpen}
        onOpenChange={setDeleteVaultOpen}
        title={STRINGS.vault.deleteVaultTitle}
        description={STRINGS.vault.deleteVaultDescription}
        confirmLabel={STRINGS.vault.deleteVaultConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          void deleteVault(startupId).then(() => {
            setVaultMeta(null);
            lock(false);
            setDeleteVaultOpen(false);
            toast.success(STRINGS.vault.vaultDeleted);
          });
        }}
      />
    </div>
  );
}
