import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Command,
  Download,
  FolderKanban,
  Layers,
  Linkedin,
  Menu,
  MessageCircleCheck,
  Moon,
  Plane,
  RotateCcw,
  Settings2,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import {
  APP_CONFIG,
  EXPORT_FILENAMES,
  HEADER_PILLAR_LIMITS,
  UNDO_TOAST_DURATION_MS,
} from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import { createEmptyFiveSState } from "./5sService";
import { ConfirmDialog } from "./components/confirm-dialog";
import { RecoveryPanel } from "./components/recovery-panel";
import { DEFAULT_STATE } from "./constants";
import { ChainTab } from "./components/chain-tab";
import {
  deleteActivity,
  deleteLane,
  deleteRole,
  unlinkFiveSForRemovedSubtasks,
  type DeletionResult,
} from "./deletions";
import type { SaveResult } from "./envelope";
import type { FiveSState } from "./five-s-types";
import { downloadTextFile } from "./helpers";
import { repairWorkspace, type Workspace } from "./integrity";
import { backupFilename, storageService, type WorkspaceBackupResult } from "./storage-service";
import type { Activity, AppState } from "./types";
import { createUndoSnapshot, restoreUndoSnapshot, type UndoSnapshot } from "./undo";
import profileImage from "/aaboudeif.png";

const ActivityModal = lazy(() =>
  import("./components/activity-modal").then((module) => ({ default: module.ActivityModal })),
);
const FiveSTab = lazy(() =>
  import("./components/five-s/five-s-tab").then((module) => ({ default: module.FiveSTab })),
);
const ReportsTab = lazy(() =>
  import("./components/reports-tab").then((module) => ({ default: module.ReportsTab })),
);
const SetupTab = lazy(() =>
  import("./components/setup-tab").then((module) => ({ default: module.SetupTab })),
);

const meetUsProfile = {
  name: APP_CONFIG.author,
  linkedinUrl: APP_CONFIG.linkedinUrl,
  feedbackUrl: APP_CONFIG.feedbackUrl,
};

function TabFallback({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-8 text-sm text-muted-foreground"
    >
      {STRINGS.common.loading(label)}
    </div>
  );
}

/** A stored document that needs the recovery flow before it can be used. */
interface RecoveryState {
  status: "corrupt" | "unsupported";
  raw: string;
  schemaVersion?: number;
  canRestoreBackup: boolean;
}

export function StartupPlannerPage() {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const [fiveSState, setFiveSState] = useState<FiveSState>(createEmptyFiveSState);
  const [tab, setTab] = useState("chain");
  const [editing, setEditing] = useState<Activity | null>(null);
  const [dark, setDark] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  // Validated workspace backup awaiting the user's restore confirmation.
  const [pendingRestore, setPendingRestore] = useState<Extract<
    WorkspaceBackupResult,
    { status: "valid" }
  > | null>(null);
  // Non-null while a document is corrupt/unsupported: its autosave stays
  // disabled so the original payload is never overwritten (M1).
  const [plannerRecovery, setPlannerRecovery] = useState<RecoveryState | null>(null);
  const [fiveSRecovery, setFiveSRecovery] = useState<RecoveryState | null>(null);
  // One error toast per save-failure episode, not one per keystroke.
  const saveFailureNotified = useRef({ planner: false, fiveS: false });
  // Save-state / local-data clarity indicator (M6).
  const [saveStatus, setSaveStatus] = useState<"saved" | "error">("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  // Last reversible deletion, restorable from the toast or Ctrl/Cmd+Z.
  const undoSnapshotRef = useRef<UndoSnapshot | null>(null);
  // Element that opened the activity editor, for focus return (the
  // editor is opened from state, not a Radix trigger).
  const editorOpenerRef = useRef<HTMLElement | null>(null);
  const visibleHeaderPillars = state.pillars.slice(0, HEADER_PILLAR_LIMITS.desktop);
  const hiddenHeaderPillars = state.pillars.length - visibleHeaderPillars.length;

  const notifySaveResult = (document: "planner" | "fiveS", result: SaveResult): boolean => {
    if (result.ok) {
      saveFailureNotified.current[document] = false;
      setSaveStatus("saved");
      setLastSavedAt(new Date());
      return true;
    }
    setSaveStatus("error");
    if (!saveFailureNotified.current[document]) {
      saveFailureNotified.current[document] = true;
      toast.error(
        result.reason === "quota" ? STRINGS.storage.saveFailedQuota : STRINGS.storage.saveFailed,
      );
    }
    return false;
  };

  useEffect(() => {
    const { planner, fiveS, theme } = storageService.load();
    let plannerState = structuredClone(DEFAULT_STATE);
    let fiveSBoard = createEmptyFiveSState();
    let repairedCount = 0;
    let migrated = false;

    if (planner.status === "valid") {
      plannerState = planner.state;
      repairedCount += planner.issueCount;
      migrated = migrated || planner.migrated;
    } else if (planner.status !== "none") {
      setPlannerRecovery({
        status: planner.status,
        raw: planner.raw,
        schemaVersion: planner.schemaVersion,
        canRestoreBackup: storageService.loadPlannerBackup()?.status === "valid",
      });
    }

    if (fiveS.status === "valid") {
      fiveSBoard = fiveS.state;
      repairedCount += fiveS.issueCount;
      migrated = migrated || fiveS.migrated;
    } else if (fiveS.status !== "none") {
      setFiveSRecovery({
        status: fiveS.status,
        raw: fiveS.raw,
        schemaVersion: fiveS.schemaVersion,
        canRestoreBackup: storageService.loadFiveSBackup()?.status === "valid",
      });
    }

    // Cross-repair 5S references against the planner when both loaded.
    // If the planner is in recovery, 5S references are left untouched:
    // they may be perfectly valid against the preserved planner data.
    if (
      planner.status !== "corrupt" &&
      planner.status !== "unsupported" &&
      fiveS.status === "valid"
    ) {
      const repaired = repairWorkspace(plannerState, fiveSBoard);
      if (repaired.issues.length > 0) {
        repairedCount += repaired.issues.length;
        plannerState = repaired.planner;
        fiveSBoard = repaired.fiveS ?? fiveSBoard;
        // Preserve the original 5S payload before autosave writes repairs.
        storageService.preserveFiveSBackup(fiveS.raw);
      }
    }

    setState(plannerState);
    setFiveSState(fiveSBoard);
    const isDark = theme === "dark";
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
    setHydrated(true);
    if (repairedCount > 0) toast.warning(STRINGS.storage.repaired(repairedCount));
    else if (migrated) toast.info(STRINGS.storage.migrated);
    // Load once on mount; recovery state is set from the same pass.
  }, []);

  // Autosave: never while the document is in recovery, so corrupt or
  // unsupported payloads survive until the user chooses what to do.
  useEffect(() => {
    if (hydrated && !plannerRecovery)
      notifySaveResult("planner", storageService.savePlanner(state));
  }, [state, hydrated, plannerRecovery]);

  useEffect(() => {
    if (hydrated && !fiveSRecovery) notifySaveResult("fiveS", storageService.saveFiveS(fiveSState));
  }, [fiveSState, hydrated, fiveSRecovery]);

  useEffect(() => {
    if (hydrated) {
      storageService.saveTheme(dark ? "dark" : "light");
      document.documentElement.classList.toggle("dark", dark);
    }
  }, [dark, hydrated]);

  /**
   * Apply a planner change and persist it immediately, so success
   * feedback is only shown when the save actually worked. Returns
   * whether persistence succeeded.
   */
  /**
   * Show success feedback, with an Undo action when a pre-change
   * workspace snapshot is supplied (reversible deletions, M6). The
   * snapshot is also kept for Ctrl/Cmd+Z until replaced or used.
   */
  const notifySuccess = (message: string, undoSnapshot?: UndoSnapshot) => {
    if (!undoSnapshot) {
      toast.success(message);
      return;
    }
    undoSnapshotRef.current = undoSnapshot;
    toast.success(message, {
      description: STRINGS.undo.hint,
      duration: UNDO_TOAST_DURATION_MS,
      action: {
        label: STRINGS.undo.action,
        onClick: () => performUndo(),
      },
    });
  };

  const performUndo = () => {
    const snapshot = undoSnapshotRef.current;
    if (!snapshot) return;
    undoSnapshotRef.current = null;
    commitWorkspace(restoreUndoSnapshot(snapshot), STRINGS.undo.done);
  };

  // Ctrl/Cmd+Z undoes the last reversible deletion, unless the user is
  // typing in a field (where it must keep its text-editing meaning).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!undoSnapshotRef.current) return;
      event.preventDefault();
      performUndo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // performUndo reads refs and current state via commitWorkspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, fiveSState, plannerRecovery, fiveSRecovery]);

  const commitPlanner = (
    next: AppState,
    successMessage?: string,
    options: { force?: boolean; undoSnapshot?: UndoSnapshot } = {},
  ): boolean => {
    setState(next);
    // `force` is for recovery/import actions that have just cleared the
    // recovery state in the same tick (the state variable is still stale).
    const saved =
      plannerRecovery && !options.force
        ? false
        : notifySaveResult("planner", storageService.savePlanner(next));
    if (saved && successMessage) notifySuccess(successMessage, options.undoSnapshot);
    return saved;
  };

  const update = (patch: Partial<AppState>, successMessage?: string): boolean =>
    commitPlanner({ ...state, ...patch }, successMessage);

  /** Apply a 5S change with the same save-then-feedback rule. */
  const commitFiveS = (
    next: FiveSState,
    successMessage?: string,
    options: { force?: boolean; undoSnapshot?: UndoSnapshot } = {},
  ): boolean => {
    setFiveSState(next);
    const saved =
      fiveSRecovery && !options.force
        ? false
        : notifySaveResult("fiveS", storageService.saveFiveS(next));
    if (saved && successMessage) notifySuccess(successMessage, options.undoSnapshot);
    return saved;
  };

  /**
   * Apply a centralized deletion (or other workspace-wide change):
   * planner and 5S are saved together, and linked 5S cleanup is
   * skipped with a warning while the 5S board is in recovery.
   */
  const commitWorkspace = (
    workspace: Workspace,
    successMessage?: string,
    options: { forcePlanner?: boolean; undoSnapshot?: UndoSnapshot } = {},
  ): boolean => {
    setState(workspace.planner);
    const plannerSaved =
      plannerRecovery && !options.forcePlanner
        ? false
        : notifySaveResult("planner", storageService.savePlanner(workspace.planner));
    let fiveSSaved = true;
    if (fiveSRecovery) {
      toast.warning(STRINGS.storage.fiveSCleanupSkipped);
    } else {
      setFiveSState(workspace.fiveS);
      fiveSSaved = notifySaveResult("fiveS", storageService.saveFiveS(workspace.fiveS));
    }
    const saved = plannerSaved && fiveSSaved;
    if (saved && successMessage) notifySuccess(successMessage, options.undoSnapshot);
    return saved;
  };

  const applyDeletion = (result: DeletionResult, successMessage: string) => {
    if (!result.impact.found) return;
    // Snapshot the exact pre-deletion workspace so Undo restores
    // flow links, assignments, and 5S references, not just the entity.
    const undoSnapshot = createUndoSnapshot(workspace);
    commitWorkspace(result.workspace, successMessage, { undoSnapshot });
  };

  /** Open the activity editor, remembering the opener for focus return. */
  const openActivity = (activity: Activity) => {
    editorOpenerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditing(activity);
  };

  const closeActivity = () => {
    setEditing(null);
    const opener = editorOpenerRef.current;
    editorOpenerRef.current = null;
    requestAnimationFrame(() => {
      if (opener && opener.isConnected) opener.focus();
      else document.getElementById("main-content")?.focus();
    });
  };

  const workspace: Workspace = { planner: state, fiveS: fiveSState };

  const exportData = () => {
    downloadTextFile(EXPORT_FILENAMES.planner, storageService.exportPlanner(state));
    toast.success(STRINGS.storage.exportDone);
  };

  const importData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const imported = storageService.importPlanner(String(reader.result));
      if (imported.status === "unsupported") {
        toast.error(STRINGS.storage.importUnsupported(imported.schemaVersion));
        return;
      }
      if (imported.status !== "valid") {
        toast.error(STRINGS.storage.importInvalid);
        return;
      }
      // Repair existing 5S references against the imported planner.
      const repaired = fiveSRecovery
        ? { planner: imported.state, fiveS: fiveSState, issues: [] }
        : repairWorkspace(imported.state, fiveSState);
      const issueCount = imported.issueCount + repaired.issues.length;
      // Keep the replaced data restorable from the backup slot.
      if (!plannerRecovery) {
        storageService.preservePlannerBackup(storageService.exportPlanner(state));
      }
      setPlannerRecovery(null);
      const saved = commitWorkspace(
        { planner: repaired.planner, fiveS: repaired.fiveS ?? fiveSState },
        issueCount > 0 ? undefined : STRINGS.storage.importDone,
        { forcePlanner: true },
      );
      if (saved && issueCount > 0) toast.warning(STRINGS.storage.importRepaired(issueCount));
    };
    reader.onerror = () => toast.error(STRINGS.storage.importInvalid);
    reader.readAsText(file);
  };

  // --- Backup & portability (M7) ---------------------------------------
  // Full-workspace backup = planner + 5S + theme in one envelope
  // (docs/BACKUP_RESTORE.md). Restore validates first, shows a summary,
  // preserves the current documents in the backup slots, and is
  // undoable like a deletion.

  const downloadBackup = () => {
    downloadTextFile(
      backupFilename(),
      storageService.exportWorkspace(workspace, dark ? "dark" : "light"),
    );
    toast.success(STRINGS.backup.backupDone);
  };

  const exportWorkspace = () => {
    downloadTextFile(
      EXPORT_FILENAMES.workspace,
      storageService.exportWorkspace(workspace, dark ? "dark" : "light"),
    );
    toast.success(STRINGS.backup.workspaceExported);
  };

  const restoreFromFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = storageService.validateWorkspaceBackup(String(reader.result));
      if (result.status === "unsupported") {
        toast.error(STRINGS.backup.unsupported(result.schemaVersion));
        return;
      }
      if (result.status !== "valid") {
        toast.error(STRINGS.backup.invalid);
        return;
      }
      setPendingRestore(result);
    };
    reader.onerror = () => toast.error(STRINGS.backup.invalid);
    reader.readAsText(file);
  };

  const confirmRestore = () => {
    if (!pendingRestore) return;
    const undoSnapshot = createUndoSnapshot(workspace);
    const plannerBackupWasValid = storageService.loadPlannerBackup()?.status === "valid";
    const fiveSBackupWasValid = storageService.loadFiveSBackup()?.status === "valid";
    const result = storageService.restoreWorkspaceBackup(pendingRestore, workspace);
    // During recovery the in-memory workspace is defaults/empty, so the
    // copies restoreWorkspaceBackup just preserved are meaningless;
    // keep the damaged payloads themselves in the backup slots instead
    // of losing them when the restore overwrites the main keys (B-21).
    // …unless the slot already holds a valid restorable copy, which
    // is worth more than the damaged payload (same rule as B-20).
    if (plannerRecovery && !plannerBackupWasValid) {
      storageService.preservePlannerBackup(plannerRecovery.raw);
    }
    if (fiveSRecovery && !fiveSBackupWasValid) {
      storageService.preserveFiveSBackup(fiveSRecovery.raw);
    }
    setPendingRestore(null);
    setPlannerRecovery(null);
    setFiveSRecovery(null);
    setState(pendingRestore.workspace.planner);
    setFiveSState(pendingRestore.workspace.fiveS);
    if (pendingRestore.theme) setDark(pendingRestore.theme === "dark");
    const plannerOk = notifySaveResult("planner", result.planner);
    const fiveSOk = notifySaveResult("fiveS", result.fiveS);
    if (plannerOk && fiveSOk) {
      notifySuccess(
        pendingRestore.issueCount > 0
          ? STRINGS.backup.restoredRepaired(pendingRestore.issueCount)
          : STRINGS.backup.restored,
        undoSnapshot,
      );
      // Navigate after the confirm dialog closes: its focus return
      // would otherwise re-select the Setup tab (focus activates it).
      requestAnimationFrame(() => setTab("chain"));
    }
  };

  // --- Recovery actions -------------------------------------------------

  const restorePlannerBackup = () => {
    const backup = storageService.loadPlannerBackup();
    if (backup?.status !== "valid") {
      toast.error(STRINGS.recovery.restoreFailed);
      return;
    }
    const repaired = fiveSRecovery
      ? { planner: backup.state, fiveS: fiveSState }
      : repairWorkspace(backup.state, fiveSState);
    setPlannerRecovery(null);
    if (
      commitWorkspace(
        { planner: repaired.planner, fiveS: repaired.fiveS ?? fiveSState },
        STRINGS.recovery.restored,
        { forcePlanner: true },
      )
    ) {
      setTab("chain");
    }
  };

  const startFreshPlanner = () => {
    // The backup slot is untouched (it holds either the damaged
    // payload or an earlier restorable copy, B-20); only the main and
    // legacy keys are cleared. 5S tasks are kept but unlinked from the
    // old planner by repairing them against the defaults.
    storageService.clearPlanner();
    const defaults = structuredClone(DEFAULT_STATE);
    const repaired = fiveSRecovery
      ? { planner: defaults, fiveS: fiveSState }
      : repairWorkspace(defaults, fiveSState);
    setPlannerRecovery(null);
    commitWorkspace(
      { planner: repaired.planner, fiveS: repaired.fiveS ?? fiveSState },
      STRINGS.recovery.startedFresh,
      { forcePlanner: true },
    );
  };

  const restoreFiveSBackup = () => {
    const backup = storageService.loadFiveSBackup();
    if (backup?.status !== "valid") {
      toast.error(STRINGS.recovery.restoreFailed);
      return;
    }
    const repaired = plannerRecovery
      ? { fiveS: backup.state }
      : repairWorkspace(state, backup.state);
    setFiveSRecovery(null);
    commitFiveS(repaired.fiveS ?? backup.state, STRINGS.recovery.restored, { force: true });
  };

  const startFreshFiveS = () => {
    storageService.clearFiveS();
    setFiveSRecovery(null);
    commitFiveS(createEmptyFiveSState(), STRINGS.recovery.startedFresh, { force: true });
  };

  // Open the in-app confirmation. From the mobile Actions dialog the
  // dialog closes first, then the confirmation opens on the next frame
  // so the two Radix dialogs never nest.
  const requestReset = () => {
    if (actionsOpen) {
      setActionsOpen(false);
      requestAnimationFrame(() => setResetOpen(true));
    } else {
      setResetOpen(true);
    }
  };

  const confirmReset = () => {
    storageService.clearPlanner({ includeBackup: true });
    storageService.clearFiveS({ includeBackup: true });
    setPlannerRecovery(null);
    setFiveSRecovery(null);
    setState(structuredClone(DEFAULT_STATE));
    setFiveSState(createEmptyFiveSState());
    setResetOpen(false);
    toast.success(STRINGS.reset.done);
  };

  const saveIndicator =
    plannerRecovery || fiveSRecovery
      ? { label: STRINGS.saveState.recovery, error: true }
      : saveStatus === "error"
        ? { label: STRINGS.saveState.error, error: true }
        : {
            label: lastSavedAt
              ? STRINGS.saveState.saved(
                  lastSavedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
                )
              : STRINGS.saveState.savedShort,
            error: false,
          };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        {STRINGS.common.skipToContent}
      </a>
      <Toaster richColors position="top-right" closeButton />

      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1680px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
              style={{ background: "#605d87ef" }}
            >
              <div className="h-6 w-6 bg-[white]/35 rounded-full">
                <Plane className="h-4 w-4 border border-border/80 rounded-full p-0 shadow-[var(--shadow-soft)]" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-sm font-semibold">{APP_CONFIG.name}</h1>
              <p className="text-[11px] text-muted-foreground">{APP_CONFIG.tagline}</p>
              <div className="mt-2 hidden flex-wrap items-center gap-2 md:flex">
                {visibleHeaderPillars.map((pillar) => (
                  <Badge
                    key={pillar}
                    variant="secondary"
                    className="rounded-full border border-border/80 bg-secondary px-2.5 py-1 text-[11px] font-medium text-foreground"
                  >
                    {pillar}
                  </Badge>
                ))}
                {hiddenHeaderPillars > 0 && (
                  <Badge
                    variant="secondary"
                    className="rounded-full border border-dashed border-border/80 bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
                  >
                    <span aria-label={STRINGS.header.morePillars(hiddenHeaderPillars)}>
                      +{hiddenHeaderPillars}
                    </span>
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 md:hidden">
              {visibleHeaderPillars.slice(0, HEADER_PILLAR_LIMITS.mobile).map((pillar) => (
                <Badge
                  key={pillar}
                  variant="secondary"
                  className="max-w-full rounded-full border border-border/80 bg-secondary px-2.5 py-1 text-[11px] font-medium text-foreground"
                >
                  <span className="truncate">{pillar}</span>
                </Badge>
              ))}
              {state.pillars.length > HEADER_PILLAR_LIMITS.mobile && (
                <Badge
                  variant="secondary"
                  className="rounded-full border border-dashed border-border/80 bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
                >
                  <span
                    aria-label={STRINGS.header.morePillars(
                      state.pillars.length - HEADER_PILLAR_LIMITS.mobile,
                    )}
                  >
                    +{state.pillars.length - HEADER_PILLAR_LIMITS.mobile}
                  </span>
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span
                role="status"
                aria-live="polite"
                title={STRINGS.saveState.localOnly}
                className={cn(
                  "mr-1 hidden items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-medium min-[480px]:inline-flex",
                  saveIndicator.error
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-border/80 bg-secondary text-muted-foreground",
                )}
              >
                {saveIndicator.error ? (
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-[--success]" />
                )}
                {saveIndicator.label}
              </span>
              <Dialog open={actionsOpen} onOpenChange={setActionsOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="min-h-10 cursor-pointer lg:hidden">
                    <Menu className="mr-1.5 h-3.5 w-3.5" />
                    {STRINGS.header.actions}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-sm border-border/80 bg-background/95 p-4 backdrop-blur">
                  <DialogHeader className="text-left">
                    <DialogTitle className="text-base">{STRINGS.header.quickActions}</DialogTitle>
                    <DialogDescription>{STRINGS.header.quickActionsDescription}</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-2">
                    <Button
                      variant="ghost"
                      onClick={exportData}
                      className="min-h-11 justify-start cursor-pointer"
                    >
                      <Download className="mr-2 h-4 w-4" />
                      {STRINGS.header.export}
                    </Button>
                    <label>
                      <input
                        type="file"
                        accept="application/json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) importData(file);
                          e.target.value = "";
                        }}
                      />
                      <Button variant="ghost" asChild className="min-h-11 w-full justify-start">
                        <span className="cursor-pointer">
                          <Upload className="mr-2 h-4 w-4" />
                          {STRINGS.header.import}
                        </span>
                      </Button>
                    </label>
                    <Button
                      variant="ghost"
                      onClick={requestReset}
                      className="min-h-11 justify-start cursor-pointer text-destructive hover:text-destructive"
                    >
                      <RotateCcw className="mr-2 h-4 w-4" />
                      {STRINGS.header.reset}
                    </Button>
                    <Button
                      asChild
                      variant="ghost"
                      className="min-h-11 justify-start cursor-pointer"
                    >
                      <a href={meetUsProfile.linkedinUrl} target="_blank" rel="noreferrer">
                        <Command className="mr-2 h-4 w-4" />
                        {STRINGS.header.meetUs}
                      </a>
                    </Button>
                    <label className="text-left text-xs">{STRINGS.header.feedbackQuestion}</label>
                    <div className="mr-3 mt-1 mb-2 flex flex-row justify-around">
                      <Button asChild variant="outline" className="min-h-11 flex-1 cursor-pointer">
                        <a
                          href={meetUsProfile.feedbackUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={STRINGS.header.feedbackLike}
                        >
                          <ThumbsUp className="mr-1" />
                        </a>
                      </Button>
                      <Button asChild variant="outline" className="min-h-11 flex-1 cursor-pointer">
                        <a
                          href={meetUsProfile.feedbackUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={STRINGS.header.feedbackDislike}
                        >
                          <ThumbsDown className="mr-1" />
                        </a>
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="hidden min-h-10 cursor-pointer lg:inline-flex"
                  >
                    <Command className="mr-1.5 h-3.5 w-3.5" />
                    {STRINGS.header.meetUs}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-sm border-border/80 bg-background/95 p-0 backdrop-blur">
                  <div className="overflow-hidden rounded-lg">
                    <div className="mt-12 px-6 pb-6">
                      <img
                        src={profileImage}
                        alt={meetUsProfile.name}
                        className="h-24 w-24 rounded-2xl border-4 border-background object-cover shadow-lg"
                      />
                      <DialogHeader className="mt-4 space-y-2 text-left">
                        <DialogTitle className="text-xl">{meetUsProfile.name}</DialogTitle>
                        <DialogDescription>{STRINGS.header.connectLinkedIn}</DialogDescription>
                      </DialogHeader>
                      <Button asChild className="mt-5 w-full cursor-pointer">
                        <a href={meetUsProfile.linkedinUrl} target="_blank" rel="noreferrer">
                          {STRINGS.header.linkedInProfile}
                          <MessageCircleCheck className="mr-2 h-4 w-4" />
                        </a>
                      </Button>
                      <br />
                      <br />
                      <svg width="100%" height="1">
                        <line x1="0" y1="0" x2="100%" y2="0" stroke="gray" strokeWidth="1" />
                      </svg>
                      <h3 className="mt-4 space-y-2 text-left">
                        {STRINGS.header.feedbackQuestion}
                      </h3>
                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <Button asChild variant="outline" className="cursor-pointer">
                          <a href={meetUsProfile.feedbackUrl} target="_blank" rel="noreferrer">
                            <ThumbsUp className="mr-2 h-4 w-4" />
                            {STRINGS.header.feedbackLike}
                          </a>
                        </Button>
                        <Button asChild variant="outline" className="cursor-pointer">
                          <a href={meetUsProfile.feedbackUrl} target="_blank" rel="noreferrer">
                            <ThumbsDown className="mr-2 h-4 w-4" />
                            {STRINGS.header.feedbackDislike}
                          </a>
                        </Button>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
              <Button
                variant="ghost"
                size="sm"
                onClick={exportData}
                className="hidden min-h-10 cursor-pointer lg:inline-flex"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" /> {STRINGS.header.export}
              </Button>
              <label>
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) importData(file);
                    e.target.value = "";
                  }}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="hidden min-h-10 lg:inline-flex"
                >
                  <span className="cursor-pointer">
                    <Upload className="mr-1.5 h-3.5 w-3.5" /> {STRINGS.header.import}
                  </span>
                </Button>
              </label>
              <Button
                variant="ghost"
                size="sm"
                onClick={requestReset}
                className="hidden min-h-10 cursor-pointer lg:inline-flex"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> {STRINGS.header.reset}
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setDark((d) => !d)}
                aria-label={STRINGS.header.toggleTheme}
                className="cursor-pointer"
                aria-pressed={dark}
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "mx-auto px-4 py-4 sm:px-6 sm:py-6",
          tab === "chain" || tab === "five-s" ? "max-w-[1680px]" : "max-w-[1400px]",
        )}
      >
        {plannerRecovery ? (
          <RecoveryPanel
            title={STRINGS.recovery.plannerTitle}
            status={plannerRecovery.status}
            schemaVersion={plannerRecovery.schemaVersion}
            canRestoreBackup={plannerRecovery.canRestoreBackup}
            startFreshDescription={STRINGS.recovery.startFreshPlannerDescription}
            onRestoreBackup={restorePlannerBackup}
            onExportCorrupt={() =>
              downloadTextFile(EXPORT_FILENAMES.corruptPlanner, plannerRecovery.raw)
            }
            onStartFresh={startFreshPlanner}
          />
        ) : (
          <Tabs value={tab} onValueChange={setTab} className="space-y-6">
            <TabsList
              aria-label={STRINGS.common.primaryNavigation}
              className="grid h-auto w-full max-w-2xl grid-cols-4 gap-1 rounded-3xl"
            >
              <TabsTrigger
                value="chain"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <Layers aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.planner}
              </TabsTrigger>
              <TabsTrigger
                value="reports"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <BarChart3 aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.reports}
              </TabsTrigger>
              <TabsTrigger
                value="five-s"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <FolderKanban aria-hidden="true" className="h-3.5 w-3.5" />
                <span className="sm:hidden">{STRINGS.nav.fiveSShort}</span>
                <span className="hidden sm:inline">{STRINGS.nav.fiveS}</span>
              </TabsTrigger>
              <TabsTrigger
                value="setup"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <Settings2 aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.setup}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="chain" className="mt-0">
              <ChainTab
                state={state}
                update={update}
                onEdit={openActivity}
                onGoToSetup={() => setTab("setup")}
              />
            </TabsContent>
            <TabsContent value="five-s" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.fiveS} />}>
                {fiveSRecovery ? (
                  <RecoveryPanel
                    title={STRINGS.recovery.fiveSTitle}
                    status={fiveSRecovery.status}
                    schemaVersion={fiveSRecovery.schemaVersion}
                    canRestoreBackup={fiveSRecovery.canRestoreBackup}
                    startFreshDescription={STRINGS.recovery.startFreshFiveSDescription}
                    onRestoreBackup={restoreFiveSBackup}
                    onExportCorrupt={() =>
                      downloadTextFile(EXPORT_FILENAMES.corruptFiveS, fiveSRecovery.raw)
                    }
                    onStartFresh={startFreshFiveS}
                  />
                ) : (
                  <FiveSTab
                    plannerState={state}
                    state={fiveSState}
                    onChange={(next, message, options) =>
                      commitFiveS(next, message, {
                        undoSnapshot: options?.undo ? createUndoSnapshot(workspace) : undefined,
                      })
                    }
                    onExport={() => {
                      downloadTextFile(
                        EXPORT_FILENAMES.fiveS,
                        storageService.exportFiveS(fiveSState),
                      );
                      toast.success(STRINGS.storage.fiveSExportDone);
                    }}
                  />
                )}
              </Suspense>
            </TabsContent>
            <TabsContent value="reports" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.reports} />}>
                <ReportsTab
                  state={state}
                  fiveSState={fiveSState}
                  fiveSUnavailable={fiveSRecovery !== null}
                  onOpenActivity={openActivity}
                  onGoToPlanner={() => setTab("chain")}
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="setup" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.setup} />}>
                <SetupTab
                  state={state}
                  fiveSState={fiveSState}
                  fiveSUnavailable={fiveSRecovery !== null}
                  update={update}
                  onDeleteLane={(id) =>
                    applyDeletion(deleteLane(workspace, id), STRINGS.feedback.laneRemoved)
                  }
                  onDeleteRole={(id) =>
                    applyDeletion(deleteRole(workspace, id), STRINGS.feedback.roleRemoved)
                  }
                  storageUsageBytes={storageService.usageBytes()}
                  onDownloadBackup={downloadBackup}
                  onExportWorkspace={exportWorkspace}
                  onRestoreFile={restoreFromFile}
                />
              </Suspense>
            </TabsContent>
          </Tabs>
        )}
      </main>

      {editing && (
        <Suspense fallback={null}>
          <ActivityModal
            activity={editing}
            state={state}
            fiveSState={fiveSState}
            fiveSUnavailable={fiveSRecovery !== null}
            onClose={closeActivity}
            onSave={(activity) => {
              const nextPlanner = {
                ...state,
                activities: state.activities.map((item) =>
                  item.id === activity.id ? activity : item,
                ),
              };
              // Subtasks removed in the editor draft unlink their 5S tasks.
              const keptSubtaskIds = new Set(activity.subtasks.map((subtask) => subtask.id));
              const removedSubtaskIds = new Set(
                editing.subtasks
                  .map((subtask) => subtask.id)
                  .filter((id) => !keptSubtaskIds.has(id)),
              );
              const unlinked = unlinkFiveSForRemovedSubtasks(fiveSState, removedSubtaskIds);
              commitWorkspace(
                { planner: nextPlanner, fiveS: unlinked.fiveS },
                STRINGS.feedback.activityUpdated,
              );
              closeActivity();
            }}
            onDelete={(id) => {
              applyDeletion(deleteActivity(workspace, id), STRINGS.feedback.activityDeleted);
              closeActivity();
            }}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={pendingRestore !== null}
        onOpenChange={(open) => !open && setPendingRestore(null)}
        title={STRINGS.backup.restoreTitle}
        description={
          pendingRestore
            ? STRINGS.backup.restoreSummary(
                pendingRestore.exportedAt
                  ? new Date(pendingRestore.exportedAt).toLocaleString()
                  : "—",
                pendingRestore.schemaVersion,
                pendingRestore.workspace.planner.types.length,
                pendingRestore.workspace.planner.roles.length,
                pendingRestore.workspace.planner.activities.length,
                Object.values(pendingRestore.workspace.fiveS).reduce(
                  (sum, tasks) => sum + tasks.length,
                  0,
                ),
              )
            : ""
        }
        confirmLabel={STRINGS.backup.restoreConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={confirmRestore}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title={STRINGS.reset.title}
        description={STRINGS.reset.description}
        confirmLabel={STRINGS.reset.confirm}
        cancelLabel={STRINGS.reset.cancel}
        onConfirm={confirmReset}
      />
    </div>
  );
}
