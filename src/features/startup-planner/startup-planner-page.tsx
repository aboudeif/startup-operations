import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  Building2,
  CheckCircle2,
  Command,
  Download,
  FileLock2,
  ClipboardList,
  ContactRound,
  FolderKanban,
  History,
  Map,
  Layers,
  LayoutDashboard,
  Linkedin,
  Menu,
  MessageCircleCheck,
  Moon,
  Package,
  Plane,
  RotateCcw,
  Settings2,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Upload,
  Users2,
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
  STARTUP_EXPORT_FILENAMES,
  UNDO_TOAST_DURATION_MS,
  startupWorkspaceKeys,
  type RequiredDocument,
} from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import { createEmptyFiveSState } from "./5sService";
import { ConfirmDialog } from "./components/confirm-dialog";
import { StartupsDialog } from "./components/startups-dialog";
import { RecoveryPanel } from "./components/recovery-panel";
import { DEFAULT_STATE } from "./constants";
import { ChainTab } from "./components/chain-tab";
import {
  deleteActivity,
  deleteCalendarEvent,
  deleteContact,
  deleteExecution,
  deleteExpectedOutcome,
  deleteInitiative,
  deleteMilestone,
  deleteLane,
  deleteRole,
  deleteRoutine,
  deleteSop,
  deleteTask,
  unlinkFiveSForRemovedSubtasks,
  type DeletionResult,
} from "./deletions";
import type { SaveResult } from "./envelope";
import type { FiveSState } from "./five-s-types";
import { downloadTextFile } from "./helpers";
import { repairWorkspace, type Workspace } from "./integrity";
import { recordHistory } from "./history";
import {
  aggregateSaveState,
  initialSaveState,
  recordRecovery,
  recordSaveResult,
  type WorkspaceSaveState,
} from "./save-state";
import { defaultStorage } from "./envelope";
import {
  addStartup,
  deleteStartupDocuments,
  ensureStartupRegistry,
  removeStartup,
  renameStartup,
  saveRegistry,
  setActiveStartup,
  type StartupRecord,
  type StartupRegistry,
} from "./startup-registry";
import {
  backupFilename,
  createStorageService,
  storageService,
  type StorageService,
  type WorkspaceBackupResult,
} from "./storage-service";
import { deleteVault } from "./vault-store";
import type { Activity, AppState, Sop } from "./types";
import { createUndoSnapshot, restoreUndoSnapshot, type UndoSnapshot } from "./undo";
import profileImage from "/aaboudeif.png";

const ActivityModal = lazy(() =>
  import("./components/activity-modal").then((module) => ({ default: module.ActivityModal })),
);
const FiveSTab = lazy(() =>
  import("./components/five-s/five-s-tab").then((module) => ({ default: module.FiveSTab })),
);
const DashboardTab = lazy(() =>
  import("./components/dashboard-tab").then((module) => ({ default: module.DashboardTab })),
);
const ReportsTab = lazy(() =>
  import("./components/reports-tab").then((module) => ({ default: module.ReportsTab })),
);
const SetupTab = lazy(() =>
  import("./components/setup-tab").then((module) => ({ default: module.SetupTab })),
);
const ProfileTab = lazy(() =>
  import("./components/profile-tab").then((module) => ({ default: module.ProfileTab })),
);
const ProductsTab = lazy(() =>
  import("./components/products-tab").then((module) => ({ default: module.ProductsTab })),
);
const RolesTab = lazy(() =>
  import("./components/roles-tab").then((module) => ({ default: module.RolesTab })),
);
const DocumentsTab = lazy(() =>
  import("./components/documents-tab").then((module) => ({ default: module.DocumentsTab })),
);
const TasksTab = lazy(() =>
  import("./components/tasks-tab").then((module) => ({ default: module.TasksTab })),
);
const ContactsTab = lazy(() =>
  import("./components/contacts-tab").then((module) => ({ default: module.ContactsTab })),
);
const HistoryTab = lazy(() =>
  import("./components/history-tab").then((module) => ({ default: module.HistoryTab })),
);
const RoadmapTab = lazy(() =>
  import("./components/roadmap-tab").then((module) => ({ default: module.RoadmapTab })),
);
const CalendarTab = lazy(() =>
  import("./components/calendar-tab").then((module) => ({ default: module.CalendarTab })),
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
  const [tab, setTab] = useState("dashboard");
  const [editing, setEditing] = useState<Activity | null>(null);
  // Editor visibility is separate from the draft (M13): navigating from
  // the editor to a role's documentation keeps the unsaved draft, and
  // opening that activity from the role returns to the same draft.
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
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
  // Per-document save state (B-29): "Saved" requires BOTH documents'
  // latest saves to have succeeded; one document's success can never
  // mask the other's failure. Starts pending, never "Saved".
  const [saveState, setSaveState] = useState<WorkspaceSaveState>(initialSaveState);
  // Original raw payloads whose backup-slot preservation failed on
  // load (migration/repair, B-27): autosave/commit for that document
  // retries preservation first and must not overwrite the original
  // until it succeeds.
  const pendingBackupRef = useRef<Record<RequiredDocument, string | null>>({
    planner: null,
    fiveS: null,
  });
  // True while an interrupted restore still awaits rollback (B-28):
  // autosave stays blocked so recovery data is never overwritten.
  const [restoreRecoveryPending, setRestoreRecoveryPending] = useState(false);
  // Multi-startup (M12): registry + the active startup's storage
  // service. The service is a ref because every commit/autosave path
  // must address the CURRENT startup's keys synchronously; switching
  // swaps the ref before loading the next startup's documents.
  const serviceRef = useRef<StorageService>(storageService);
  const [registry, setRegistry] = useState<StartupRegistry | null>(null);
  const [startupsOpen, setStartupsOpen] = useState(false);
  const [pendingStartupRestore, setPendingStartupRestore] = useState<{
    record: StartupRecord;
    backup: Extract<WorkspaceBackupResult, { status: "valid" }>;
  } | null>(null);
  // Last reversible deletion, restorable from the toast or Ctrl/Cmd+Z.
  const undoSnapshotRef = useRef<UndoSnapshot | null>(null);
  // Element that opened the activity editor, for focus return (the
  // editor is opened from state, not a Radix trigger).
  const editorOpenerRef = useRef<HTMLElement | null>(null);
  const visibleHeaderPillars = state.pillars.slice(0, HEADER_PILLAR_LIMITS.desktop);
  const hiddenHeaderPillars = state.pillars.length - visibleHeaderPillars.length;

  const notifySaveResult = (document: RequiredDocument, result: SaveResult): boolean => {
    setSaveState((current) => recordSaveResult(current, document, result));
    if (result.ok) {
      saveFailureNotified.current[document] = false;
      return true;
    }
    if (!saveFailureNotified.current[document]) {
      saveFailureNotified.current[document] = true;
      toast.error(
        result.reason === "quota" ? STRINGS.storage.saveFailedQuota : STRINGS.storage.saveFailed,
      );
    }
    return false;
  };

  /**
   * B-27 guard: if this document's original payload still needs its
   * backup-slot copy, retry preservation now. Returns false (and
   * records the document as not saved) when preservation still fails,
   * so the caller must not overwrite the original.
   */
  const ensureBackupPreserved = (document: RequiredDocument): boolean => {
    const pendingRaw = pendingBackupRef.current[document];
    if (pendingRaw === null) return true;
    const result =
      document === "planner"
        ? serviceRef.current.preservePlannerBackupResult(pendingRaw)
        : serviceRef.current.preserveFiveSBackupResult(pendingRaw);
    if (result.ok) {
      pendingBackupRef.current[document] = null;
      return true;
    }
    setSaveState((current) => recordSaveResult(current, document, result));
    if (!saveFailureNotified.current[document]) {
      saveFailureNotified.current[document] = true;
      toast.error(
        result.reason === "quota"
          ? STRINGS.storage.backupPreservationFailedQuota
          : STRINGS.storage.backupPreservationFailed,
      );
    }
    return false;
  };

  /**
   * B-28 guard: while an interrupted restore awaits rollback, no
   * autosave/commit may overwrite the mains or recovery data. Retries
   * recovery first; returns true only when saving is safe again.
   */
  const ensureRestoreRecovered = (): boolean => {
    if (!restoreRecoveryPending) return true;
    const recovery = serviceRef.current.recoverPendingRestore();
    if (recovery.recoveryPending) return false;
    setRestoreRecoveryPending(false);
    return true;
  };

  // Recovery state is cleared only after the replacement document has
  // actually saved (B-27); a failed save leaves the recovery panel and
  // the preserved original exactly as they were.
  const clearPlannerRecoveryState = () => {
    setPlannerRecovery(null);
    setSaveState((current) => recordRecovery(current, "planner", false));
  };
  const clearFiveSRecoveryState = () => {
    setFiveSRecovery(null);
    setSaveState((current) => recordRecovery(current, "fiveS", false));
  };

  /**
   * Load one startup's workspace through its storage service and
   * apply it (initial load and startup switching share this path, so
   * recovery/migration guards behave identically for every startup).
   */
  const loadWorkspace = (service: StorageService) => {
    serviceRef.current = service;
    // Transient per-workspace state never carries across startups.
    undoSnapshotRef.current = null;
    pendingBackupRef.current = { planner: null, fiveS: null };
    setPlannerRecovery(null);
    setFiveSRecovery(null);
    setRestoreRecoveryPending(false);
    setSaveState(initialSaveState);
    setEditing(null);
    const { planner, fiveS, theme, restoreRecovery } = service.load();
    let plannerState = structuredClone(DEFAULT_STATE);
    let fiveSBoard = createEmptyFiveSState();
    let repairedCount = 0;
    let migrated = false;
    let backupPreservationFailed = false;

    if (restoreRecovery.recoveryPending) setRestoreRecoveryPending(true);

    if (planner.status === "valid") {
      plannerState = planner.state;
      repairedCount += planner.issueCount;
      migrated = migrated || planner.migrated;
      if (!planner.backupPreserved) {
        // B-27: original could not be copied to the backup slot;
        // autosave must not overwrite it until preservation succeeds.
        pendingBackupRef.current.planner = planner.raw;
        backupPreservationFailed = true;
      }
    } else if (planner.status !== "none") {
      setPlannerRecovery({
        status: planner.status,
        raw: planner.raw,
        schemaVersion: planner.schemaVersion,
        canRestoreBackup: serviceRef.current.loadPlannerBackup()?.status === "valid",
      });
      setSaveState((current) => recordRecovery(current, "planner", true));
    }

    if (fiveS.status === "valid") {
      fiveSBoard = fiveS.state;
      repairedCount += fiveS.issueCount;
      migrated = migrated || fiveS.migrated;
      if (!fiveS.backupPreserved) {
        pendingBackupRef.current.fiveS = fiveS.raw;
        backupPreservationFailed = true;
      }
    } else if (fiveS.status !== "none") {
      setFiveSRecovery({
        status: fiveS.status,
        raw: fiveS.raw,
        schemaVersion: fiveS.schemaVersion,
        canRestoreBackup: serviceRef.current.loadFiveSBackup()?.status === "valid",
      });
      setSaveState((current) => recordRecovery(current, "fiveS", true));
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
        // Preserve BOTH original payloads before autosave writes the
        // repairs (cross-repair can modify either document). A failed
        // preservation blocks that document's autosave (B-27) instead
        // of being silently ignored.
        if (planner.status === "valid" && pendingBackupRef.current.planner === null) {
          if (!serviceRef.current.preservePlannerBackup(planner.raw)) {
            pendingBackupRef.current.planner = planner.raw;
            backupPreservationFailed = true;
          }
        }
        if (pendingBackupRef.current.fiveS === null) {
          if (!serviceRef.current.preserveFiveSBackup(fiveS.raw)) {
            pendingBackupRef.current.fiveS = fiveS.raw;
            backupPreservationFailed = true;
          }
        }
      }
    }

    setState(plannerState);
    setFiveSState(fiveSBoard);
    const isDark = theme === "dark";
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
    setHydrated(true);
    if (restoreRecovery.action === "rolled-back") {
      toast.warning(STRINGS.backup.restoreInterruptedRolledBack);
    } else if (restoreRecovery.recoveryPending) {
      toast.error(STRINGS.backup.restoreRecoveryPending);
    }
    if (backupPreservationFailed) {
      // Never claim "the original was kept as a backup" when it was not.
      toast.error(STRINGS.storage.backupPreservationFailed);
    } else if (repairedCount > 0) toast.warning(STRINGS.storage.repaired(repairedCount));
    else if (migrated) toast.info(STRINGS.storage.migrated);
  };

  // Initial load: establish the multi-startup registry (migrating the
  // legacy single workspace on first run), then load the active
  // startup. If migration cannot complete safely, the legacy
  // workspace keeps working untouched (M12).
  useEffect(() => {
    const result = ensureStartupRegistry(defaultStorage(), STRINGS.startups.defaultName);
    if (result.status === "ready") {
      setRegistry(result.registry);
      loadWorkspace(
        createStorageService(
          defaultStorage(),
          startupWorkspaceKeys(result.registry.activeStartupId),
        ),
      );
      if (result.migrated) toast.info(STRINGS.startups.migrationDone);
      else if (result.recovered) toast.warning(STRINGS.startups.registryRecovered);
    } else {
      loadWorkspace(storageService);
      toast.warning(STRINGS.startups.legacyFallback);
    }
    // Load once on mount; recovery state is set from the same pass.
  }, []);

  // Autosave: never while the document is in recovery, while its
  // original still awaits backup preservation (B-27), or while an
  // interrupted restore awaits rollback (B-28) — the preserved
  // payloads survive until saving is provably safe.
  useEffect(() => {
    if (
      hydrated &&
      !plannerRecovery &&
      ensureRestoreRecovered() &&
      ensureBackupPreserved("planner")
    )
      notifySaveResult("planner", serviceRef.current.savePlanner(state));
    // Guards read refs/state set by the load pass and prior saves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, hydrated, plannerRecovery, restoreRecoveryPending]);

  useEffect(() => {
    if (hydrated && !fiveSRecovery && ensureRestoreRecovered() && ensureBackupPreserved("fiveS"))
      notifySaveResult("fiveS", serviceRef.current.saveFiveS(fiveSState));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiveSState, hydrated, fiveSRecovery, restoreRecoveryPending]);

  useEffect(() => {
    if (hydrated) {
      serviceRef.current.saveTheme(dark ? "dark" : "light");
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
    const restored = restoreUndoSnapshot(snapshot);
    // History is never rewound by undo (M17): the audit trail and
    // snapshots stay, and the undo itself is recorded by the diff.
    restored.planner = {
      ...restored.planner,
      auditEvents: state.auditEvents,
      snapshots: state.snapshots,
    };
    commitWorkspace(restored, STRINGS.undo.done);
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
    nextInput: AppState,
    successMessage?: string,
    options: {
      force?: boolean;
      undoSnapshot?: UndoSnapshot;
      /** "skip" for import/restore/start-fresh: history travels with the data. */
      history?: "record" | "skip";
    } = {},
  ): boolean => {
    // M17: one diff mechanism records audit events + snapshots for
    // every module; see docs/HISTORY_MODEL.md.
    const next =
      options.history === "skip"
        ? nextInput
        : recordHistory(state, nextInput, new Date().toISOString());
    setState(next);
    // `force` is for recovery/import actions replacing the preserved
    // payload; recovery state itself is cleared by the caller only
    // after this save succeeds (B-27), never before it.
    const saved =
      (plannerRecovery && !options.force) ||
      !ensureRestoreRecovered() ||
      !ensureBackupPreserved("planner")
        ? false
        : notifySaveResult("planner", serviceRef.current.savePlanner(next));
    if (saved && successMessage) notifySuccess(successMessage, options.undoSnapshot);
    // Keep the registry name in step with the profile name (M12).
    const profileName = next.profile.name.trim();
    if (saved && registry && profileName && profileName !== state.profile.name.trim()) {
      const renamed = renameStartup(registry, registry.activeStartupId, profileName);
      const storage = defaultStorage();
      if (storage && saveRegistry(storage, renamed).ok) setRegistry(renamed);
    }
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
      (fiveSRecovery && !options.force) ||
      !ensureRestoreRecovered() ||
      !ensureBackupPreserved("fiveS")
        ? false
        : notifySaveResult("fiveS", serviceRef.current.saveFiveS(next));
    if (saved && successMessage) notifySuccess(successMessage, options.undoSnapshot);
    return saved;
  };

  /**
   * Apply a centralized deletion (or other workspace-wide change):
   * planner and 5S are saved together, and linked 5S cleanup is
   * skipped with a warning while the 5S board is in recovery (the
   * save indicator then shows recovery, never "Saved" — B-29).
   * Returns per-document outcomes so recovery/import callers clear
   * recovery state only for documents that actually saved (B-27).
   */
  const commitWorkspaceDetailed = (
    workspaceInput: Workspace,
    successMessage?: string,
    options: {
      forcePlanner?: boolean;
      undoSnapshot?: UndoSnapshot;
      history?: "record" | "skip";
    } = {},
  ): { plannerSaved: boolean; fiveSSaved: boolean; saved: boolean } => {
    const workspace: Workspace =
      options.history === "skip"
        ? workspaceInput
        : {
            ...workspaceInput,
            planner: recordHistory(state, workspaceInput.planner, new Date().toISOString()),
          };
    setState(workspace.planner);
    const plannerSaved =
      (plannerRecovery && !options.forcePlanner) ||
      !ensureRestoreRecovered() ||
      !ensureBackupPreserved("planner")
        ? false
        : notifySaveResult("planner", serviceRef.current.savePlanner(workspace.planner));
    let fiveSSaved = true;
    if (fiveSRecovery) {
      toast.warning(STRINGS.storage.fiveSCleanupSkipped);
    } else {
      setFiveSState(workspace.fiveS);
      fiveSSaved =
        !ensureRestoreRecovered() || !ensureBackupPreserved("fiveS")
          ? false
          : notifySaveResult("fiveS", serviceRef.current.saveFiveS(workspace.fiveS));
    }
    const saved = plannerSaved && fiveSSaved;
    if (saved && successMessage) notifySuccess(successMessage, options.undoSnapshot);
    return { plannerSaved, fiveSSaved, saved };
  };

  const commitWorkspace = (
    workspace: Workspace,
    successMessage?: string,
    options: {
      forcePlanner?: boolean;
      undoSnapshot?: UndoSnapshot;
      history?: "record" | "skip";
    } = {},
  ): boolean => commitWorkspaceDetailed(workspace, successMessage, options).saved;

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
    setEditorOpen(true);
  };

  /** Open an activity by ID (Roles tab); a kept draft wins over stored. */
  const openActivityById = (activityId: string) => {
    if (editing?.id === activityId) {
      setEditorOpen(true);
      return;
    }
    const activity = state.activities.find((item) => item.id === activityId);
    if (activity) openActivity(activity);
  };

  /** Activity -> role navigation (M13): keep the draft, show the role. */
  const openRoleFromEditor = (roleId: string, draft: Activity) => {
    setEditing(draft);
    setEditorOpen(false);
    setSelectedRoleId(roleId);
    setTab("roles");
  };

  const closeActivity = () => {
    setEditing(null);
    setEditorOpen(false);
    const opener = editorOpenerRef.current;
    editorOpenerRef.current = null;
    requestAnimationFrame(() => {
      if (opener && opener.isConnected) opener.focus();
      else document.getElementById("main-content")?.focus();
    });
  };

  const workspace: Workspace = { planner: state, fiveS: fiveSState };

  // --- Multi-startup management (M12) -----------------------------------
  const activeStartup = registry?.startups.find(
    (startup) => startup.id === registry.activeStartupId,
  );

  const persistRegistry = (next: StartupRegistry): boolean => {
    const storage = defaultStorage();
    if (!storage || !saveRegistry(storage, next).ok) return false;
    setRegistry(next);
    return true;
  };

  const switchStartup = (startupId: string, nextRegistry?: StartupRegistry) => {
    const base = nextRegistry ?? registry;
    if (!base || startupId === base.activeStartupId) {
      if (nextRegistry) persistRegistry(nextRegistry);
      return;
    }
    const next = setActiveStartup(base, startupId);
    if (!persistRegistry(next)) {
      toast.error(STRINGS.storage.saveFailed);
      return;
    }
    loadWorkspace(createStorageService(defaultStorage(), startupWorkspaceKeys(startupId)));
    const record = next.startups.find((startup) => startup.id === startupId);
    if (record) toast.success(STRINGS.startups.switched(record.name));
  };

  const createStartup = (name: string) => {
    if (!registry) return;
    const { registry: next, record } = addStartup(registry, name);
    // Seed the new startup's documents (profile name set) before
    // switching, so its first load is a real workspace.
    const service = createStorageService(defaultStorage(), startupWorkspaceKeys(record.id));
    const defaults = structuredClone(DEFAULT_STATE);
    defaults.profile.name = name;
    service.savePlanner(defaults);
    service.saveFiveS(createEmptyFiveSState());
    if (!persistRegistry(next)) {
      toast.error(STRINGS.storage.saveFailed);
      return;
    }
    loadWorkspace(service);
    toast.success(STRINGS.startups.created(name));
  };

  const renameStartupRecord = (startupId: string, name: string) => {
    if (!registry) return;
    if (!persistRegistry(renameStartup(registry, startupId, name))) {
      toast.error(STRINGS.storage.saveFailed);
      return;
    }
    if (startupId === registry.activeStartupId && state.profile.name.trim() !== name) {
      commitPlanner({ ...state, profile: { ...state.profile, name } });
    }
    toast.success(STRINGS.startups.renamed);
  };

  const deleteStartupRecord = (record: StartupRecord) => {
    if (!registry) return;
    const { registry: remaining, nextActiveId } = removeStartup(registry, record.id);
    if (nextActiveId === null) {
      // Deleting the last startup leaves a fresh empty one, never a
      // registry pointing nowhere.
      const { registry: fresh, record: freshRecord } = addStartup(
        { ...remaining, startups: [] },
        STRINGS.startups.defaultName,
      );
      const service = createStorageService(defaultStorage(), startupWorkspaceKeys(freshRecord.id));
      service.savePlanner(structuredClone(DEFAULT_STATE));
      service.saveFiveS(createEmptyFiveSState());
      if (!persistRegistry(fresh)) {
        toast.error(STRINGS.storage.saveFailed);
        return;
      }
      loadWorkspace(service);
    } else if (record.id === registry.activeStartupId) {
      switchStartup(nextActiveId, remaining);
    } else if (!persistRegistry(remaining)) {
      toast.error(STRINGS.storage.saveFailed);
      return;
    }
    const storage = defaultStorage();
    if (storage) deleteStartupDocuments(storage, record.id);
    void deleteVault(record.id).catch(() => undefined);
    toast.success(STRINGS.startups.deleted(record.name));
  };

  const startupBackupFilename = (name: string) =>
    `${
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "startup"
    }${STARTUP_EXPORT_FILENAMES.backupSuffix}`;

  const backupStartup = (record: StartupRecord) => {
    if (registry && record.id === registry.activeStartupId) {
      downloadTextFile(
        startupBackupFilename(record.name),
        serviceRef.current.exportWorkspace(workspace, dark ? "dark" : "light"),
      );
      toast.success(STRINGS.startups.backupDone(record.name));
      return;
    }
    const service = createStorageService(defaultStorage(), startupWorkspaceKeys(record.id));
    const loaded = service.load();
    if (
      (loaded.planner.status !== "valid" && loaded.planner.status !== "none") ||
      (loaded.fiveS.status !== "valid" && loaded.fiveS.status !== "none")
    ) {
      toast.error(STRINGS.startups.restoreBlockedRecovery);
      return;
    }
    downloadTextFile(
      startupBackupFilename(record.name),
      service.exportWorkspace(
        {
          planner:
            loaded.planner.status === "valid"
              ? loaded.planner.state
              : structuredClone(DEFAULT_STATE),
          fiveS: loaded.fiveS.status === "valid" ? loaded.fiveS.state : createEmptyFiveSState(),
        },
        loaded.theme,
      ),
    );
    toast.success(STRINGS.startups.backupDone(record.name));
  };

  const restoreFileIntoStartup = (record: StartupRecord, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = serviceRef.current.validateWorkspaceBackup(String(reader.result));
      if (result.status === "unsupported") {
        toast.error(STRINGS.startups.restoreUnsupported(result.schemaVersion));
        return;
      }
      if (result.status !== "valid") {
        toast.error(STRINGS.startups.restoreInvalid);
        return;
      }
      if (registry && record.id === registry.activeStartupId) {
        // Active startup: the existing restore confirmation flow.
        setPendingRestore(result);
      } else {
        setPendingStartupRestore({ record, backup: result });
      }
    };
    reader.onerror = () => toast.error(STRINGS.startups.restoreInvalid);
    reader.readAsText(file);
  };

  const confirmStartupRestore = () => {
    if (!pendingStartupRestore) return;
    const { record, backup } = pendingStartupRestore;
    setPendingStartupRestore(null);
    const service = createStorageService(defaultStorage(), startupWorkspaceKeys(record.id));
    const loaded = service.load();
    if (
      (loaded.planner.status !== "valid" && loaded.planner.status !== "none") ||
      (loaded.fiveS.status !== "valid" && loaded.fiveS.status !== "none")
    ) {
      toast.error(STRINGS.startups.restoreBlockedRecovery);
      return;
    }
    const current: Workspace = {
      planner:
        loaded.planner.status === "valid" ? loaded.planner.state : structuredClone(DEFAULT_STATE),
      fiveS: loaded.fiveS.status === "valid" ? loaded.fiveS.state : createEmptyFiveSState(),
    };
    const result = service.restoreWorkspaceBackup(backup, current);
    if (!result.ok) {
      toast.error(STRINGS.startups.restoreFailed);
      return;
    }
    toast.success(STRINGS.startups.restored(record.name));
  };

  const exportData = () => {
    downloadTextFile(EXPORT_FILENAMES.planner, serviceRef.current.exportPlanner(state));
    toast.success(STRINGS.storage.exportDone);
  };

  const importData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const imported = serviceRef.current.importPlanner(String(reader.result));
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
      if (!ensureRestoreRecovered()) {
        toast.error(STRINGS.backup.restoreRecoveryPending);
        return;
      }
      // B-27: keep the replaced data restorable from the backup slot,
      // and abort the import — original untouched, recovery state
      // intact — when that preservation fails. During recovery the
      // payload to preserve is the damaged original, unless the slot
      // already holds a valid restorable copy (B-20/B-21 rule).
      const plannerBackupValid = serviceRef.current.loadPlannerBackup()?.status === "valid";
      const plannerPreservation =
        plannerRecovery && plannerBackupValid
          ? { ok: true as const }
          : ensureBackupPreserved("planner")
            ? serviceRef.current.preservePlannerBackupResult(
                plannerRecovery ? plannerRecovery.raw : serviceRef.current.exportPlanner(state),
              )
            : { ok: false as const, reason: "unknown" as const, error: null };
      if (!plannerPreservation.ok) {
        toast.error(
          plannerPreservation.reason === "quota"
            ? STRINGS.storage.backupPreservationFailedQuota
            : STRINGS.storage.backupPreservationFailed,
        );
        return;
      }
      // Cross-repair rewrites the 5S board too; preserve it first.
      if (!fiveSRecovery && repaired.issues.length > 0) {
        const fiveSPreservation = ensureBackupPreserved("fiveS")
          ? serviceRef.current.preserveFiveSBackupResult(serviceRef.current.exportFiveS(fiveSState))
          : { ok: false as const, reason: "unknown" as const, error: null };
        if (!fiveSPreservation.ok) {
          toast.error(
            fiveSPreservation.reason === "quota"
              ? STRINGS.storage.backupPreservationFailedQuota
              : STRINGS.storage.backupPreservationFailed,
          );
          return;
        }
      }
      const result = commitWorkspaceDetailed(
        { planner: repaired.planner, fiveS: repaired.fiveS ?? fiveSState },
        issueCount > 0 ? undefined : STRINGS.storage.importDone,
        { forcePlanner: true, history: "skip" },
      );
      if (result.plannerSaved) clearPlannerRecoveryState();
      if (result.saved && issueCount > 0) toast.warning(STRINGS.storage.importRepaired(issueCount));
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
      serviceRef.current.exportWorkspace(workspace, dark ? "dark" : "light"),
    );
    toast.success(STRINGS.backup.backupDone);
  };

  const exportWorkspace = () => {
    downloadTextFile(
      EXPORT_FILENAMES.workspace,
      serviceRef.current.exportWorkspace(workspace, dark ? "dark" : "light"),
    );
    toast.success(STRINGS.backup.workspaceExported);
  };

  const restoreFromFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = serviceRef.current.validateWorkspaceBackup(String(reader.result));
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
    // A migration/repair original still awaiting backup preservation
    // (B-27) must reach the backup slot before the restore replaces
    // that slot with the current document; abort if it still cannot.
    if (!ensureBackupPreserved("planner") || !ensureBackupPreserved("fiveS")) {
      toast.error(STRINGS.storage.backupPreservationFailed);
      return;
    }
    const undoSnapshot = createUndoSnapshot(workspace);
    const plannerBackupWasValid = serviceRef.current.loadPlannerBackup()?.status === "valid";
    const fiveSBackupWasValid = serviceRef.current.loadFiveSBackup()?.status === "valid";
    // Transaction-like restore (B-28). During recovery the in-memory
    // workspace is defaults/empty, so the payload preserved in each
    // backup slot is the damaged original itself (B-21) — unless the
    // slot already holds a valid restorable copy, which is worth more
    // (B-20 rule). Preservation happens inside the transaction, before
    // any main key is overwritten, and its failure aborts the restore
    // with the original intact (B-27).
    const result = serviceRef.current.restoreWorkspaceBackup(pendingRestore, workspace, {
      preservePlannerRaw: plannerRecovery?.raw,
      preserveFiveSRaw: fiveSRecovery?.raw,
      keepExistingPlannerBackup: Boolean(plannerRecovery && plannerBackupWasValid),
      keepExistingFiveSBackup: Boolean(fiveSRecovery && fiveSBackupWasValid),
    });
    setPendingRestore(null);
    if (!result.ok) {
      // Nothing was restored: in-memory state and recovery state stay
      // exactly as they were. The failed document is marked not-saved
      // so the indicator can never claim "Saved" (B-29).
      if (result.failedDocument) notifySaveResult(result.failedDocument, result.planner);
      if (result.recoveryPending) {
        setRestoreRecoveryPending(true);
        toast.error(STRINGS.backup.restoreRecoveryPending);
      } else {
        toast.error(STRINGS.backup.restoreFailedRolledBack);
      }
      return;
    }
    pendingBackupRef.current = { planner: null, fiveS: null };
    clearPlannerRecoveryState();
    clearFiveSRecoveryState();
    setState(pendingRestore.workspace.planner);
    setFiveSState(pendingRestore.workspace.fiveS);
    if (pendingRestore.theme) setDark(pendingRestore.theme === "dark");
    notifySaveResult("planner", result.planner);
    notifySaveResult("fiveS", result.fiveS);
    notifySuccess(
      pendingRestore.issueCount > 0
        ? STRINGS.backup.restoredRepaired(pendingRestore.issueCount)
        : STRINGS.backup.restored,
      undoSnapshot,
    );
    // Navigate after the confirm dialog closes: its focus return
    // would otherwise re-select the Setup tab (focus activates it).
    requestAnimationFrame(() => setTab("chain"));
  };

  // --- Recovery actions -------------------------------------------------

  const restorePlannerBackup = () => {
    const backup = serviceRef.current.loadPlannerBackup();
    if (backup?.status !== "valid") {
      toast.error(STRINGS.recovery.restoreFailed);
      return;
    }
    const repaired = fiveSRecovery
      ? { planner: backup.state, fiveS: fiveSState }
      : repairWorkspace(backup.state, fiveSState);
    // Recovery clears only after the replacement actually saves
    // (B-27); on failure the panel and preserved original remain.
    const result = commitWorkspaceDetailed(
      { planner: repaired.planner, fiveS: repaired.fiveS ?? fiveSState },
      STRINGS.recovery.restored,
      { forcePlanner: true, history: "skip" },
    );
    if (result.plannerSaved) {
      clearPlannerRecoveryState();
      setTab("chain");
    }
  };

  const startFreshPlanner = () => {
    // Preserve the damaged payload in the backup slot first, unless a
    // valid restorable backup already lives there (B-20). If
    // preservation fails, abort: the original is never overwritten
    // without its backup copy (B-27), and recovery state stays.
    if (
      plannerRecovery &&
      serviceRef.current.loadPlannerBackup()?.status !== "valid" &&
      !serviceRef.current.preservePlannerBackup(plannerRecovery.raw)
    ) {
      toast.error(STRINGS.storage.backupPreservationFailed);
      return;
    }
    // 5S tasks are kept but unlinked from the old planner by
    // repairing them against the defaults. The defaults overwrite the
    // main key through the verified save — storage is never cleared
    // first into a gap a failed save would lose the original in.
    const defaults = structuredClone(DEFAULT_STATE);
    const repaired = fiveSRecovery
      ? { planner: defaults, fiveS: fiveSState }
      : repairWorkspace(defaults, fiveSState);
    const result = commitWorkspaceDetailed(
      { planner: repaired.planner, fiveS: repaired.fiveS ?? fiveSState },
      STRINGS.recovery.startedFresh,
      { forcePlanner: true, history: "skip" },
    );
    if (result.plannerSaved) {
      clearPlannerRecoveryState();
      serviceRef.current.clearLegacyPlanner();
    }
  };

  const restoreFiveSBackup = () => {
    const backup = serviceRef.current.loadFiveSBackup();
    if (backup?.status !== "valid") {
      toast.error(STRINGS.recovery.restoreFailed);
      return;
    }
    const repaired = plannerRecovery
      ? { fiveS: backup.state }
      : repairWorkspace(state, backup.state);
    if (commitFiveS(repaired.fiveS ?? backup.state, STRINGS.recovery.restored, { force: true })) {
      clearFiveSRecoveryState();
    }
  };

  const startFreshFiveS = () => {
    if (
      fiveSRecovery &&
      serviceRef.current.loadFiveSBackup()?.status !== "valid" &&
      !serviceRef.current.preserveFiveSBackup(fiveSRecovery.raw)
    ) {
      toast.error(STRINGS.storage.backupPreservationFailed);
      return;
    }
    if (commitFiveS(createEmptyFiveSState(), STRINGS.recovery.startedFresh, { force: true })) {
      clearFiveSRecoveryState();
    }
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
    setResetOpen(false);
    if (!ensureRestoreRecovered()) {
      toast.error(STRINGS.backup.restoreRecoveryPending);
      return;
    }
    // Save the defaults over the mains first (verified per document);
    // only then clear backups/legacy. A failed save leaves the
    // previous data and any recovery state intact instead of a
    // cleared-then-failed gap, and success is claimed only when both
    // documents actually saved (B-27/B-29).
    const defaults = structuredClone(DEFAULT_STATE);
    defaults.profile.name = state.profile.name;
    const emptyFiveS = createEmptyFiveSState();
    const plannerSaved = notifySaveResult("planner", serviceRef.current.savePlanner(defaults));
    const fiveSSaved = notifySaveResult("fiveS", serviceRef.current.saveFiveS(emptyFiveS));
    if (!plannerSaved || !fiveSSaved) {
      toast.error(STRINGS.reset.failed);
      return;
    }
    pendingBackupRef.current = { planner: null, fiveS: null };
    clearPlannerRecoveryState();
    clearFiveSRecoveryState();
    setState(defaults);
    setFiveSState(emptyFiveS);
    if (!serviceRef.current.clearBackups()) toast.warning(STRINGS.reset.backupClearFailed);
    else toast.success(STRINGS.reset.done);
  };

  // Aggregate per-document state (B-29): "Saved" only when both
  // required documents' latest saves succeeded.
  const aggregateSave = aggregateSaveState(saveState);
  const saveIndicator =
    aggregateSave.status === "recovery" || restoreRecoveryPending
      ? { label: STRINGS.saveState.recovery, error: true }
      : aggregateSave.status === "error"
        ? {
            label: STRINGS.saveState.errorDocuments(
              aggregateSave.failedDocuments.map((doc) => STRINGS.documents[doc]).join(", "),
            ),
            error: true,
          }
        : aggregateSave.status === "saved" && aggregateSave.lastSavedAt
          ? {
              label: STRINGS.saveState.saved(
                aggregateSave.lastSavedAt.toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                }),
              ),
              error: false,
            }
          : { label: STRINGS.saveState.saving, error: false };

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
            {state.profile.logoDataUrl ? (
              <img
                src={state.profile.logoDataUrl}
                alt={state.profile.name || APP_CONFIG.name}
                className="h-10 w-10 shrink-0 rounded-full border border-border object-contain"
              />
            ) : (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                style={{ background: "#605d87ef" }}
              >
                <div className="h-6 w-6 bg-[white]/35 rounded-full">
                  <Plane className="h-4 w-4 border border-border/80 rounded-full p-0 shadow-[var(--shadow-soft)]" />
                </div>
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-sm font-semibold">
                {state.profile.name || APP_CONFIG.name}
              </h1>
              <p className="text-[11px] text-muted-foreground">
                {state.profile.name
                  ? `${APP_CONFIG.productName} · ${APP_CONFIG.tagline}`
                  : APP_CONFIG.tagline}
              </p>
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
              {registry && (
                <>
                  <label className="sr-only" htmlFor="startup-switcher">
                    {STRINGS.startups.switcherLabel}
                  </label>
                  <select
                    id="startup-switcher"
                    aria-label={STRINGS.startups.switcherLabel}
                    className="min-h-10 max-w-40 cursor-pointer truncate rounded-md border border-input bg-background px-2 py-1.5 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:max-w-56 sm:text-sm"
                    value={registry.activeStartupId}
                    onChange={(event) => switchStartup(event.target.value)}
                  >
                    {registry.startups.map((startup) => (
                      <option key={startup.id} value={startup.id}>
                        {startup.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-10 cursor-pointer"
                    onClick={() => setStartupsOpen(true)}
                  >
                    <Building2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{STRINGS.startups.manage}</span>
                  </Button>
                </>
              )}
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
              className="grid h-auto w-full max-w-6xl grid-cols-7 gap-1 rounded-3xl sm:grid-cols-[repeat(14,minmax(0,1fr))]"
            >
              <TabsTrigger
                value="dashboard"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <LayoutDashboard aria-hidden="true" className="h-3.5 w-3.5" />{" "}
                {STRINGS.nav.dashboard}
              </TabsTrigger>
              <TabsTrigger
                value="profile"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <Building2 aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.profile}
              </TabsTrigger>
              <TabsTrigger
                value="products"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <Package aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.products}
              </TabsTrigger>
              <TabsTrigger
                value="chain"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <Layers aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.planner}
              </TabsTrigger>
              <TabsTrigger
                value="roles"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <Users2 aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.roles}
              </TabsTrigger>
              <TabsTrigger
                value="tasks"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <ClipboardList aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.tasks}
              </TabsTrigger>
              <TabsTrigger
                value="contacts"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <ContactRound aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.contacts}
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
                value="roadmap"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <Map aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.roadmap}
              </TabsTrigger>
              <TabsTrigger
                value="calendar"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.calendar}
              </TabsTrigger>
              <TabsTrigger
                value="history"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <History aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.history}
              </TabsTrigger>
              <TabsTrigger
                value="reports"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <BarChart3 aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.reports}
              </TabsTrigger>
              <TabsTrigger
                value="documents"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <FileLock2 aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.documents}
              </TabsTrigger>
              <TabsTrigger
                value="setup"
                className="min-h-11 gap-1.5 cursor-pointer px-2 py-2.5 text-xs sm:px-3 sm:text-sm"
              >
                <Settings2 aria-hidden="true" className="h-3.5 w-3.5" /> {STRINGS.nav.setup}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="dashboard" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.dashboard} />}>
                <DashboardTab
                  state={state}
                  fiveSState={fiveSState}
                  onNavigate={setTab}
                  onEditActivity={openActivity}
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="profile" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.profile} />}>
                <ProfileTab state={state} update={update} />
              </Suspense>
            </TabsContent>
            <TabsContent value="products" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.products} />}>
                <ProductsTab
                  state={state}
                  update={update}
                  commitState={(next, message) => commitPlanner(next, message)}
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="chain" className="mt-0">
              <ChainTab
                state={state}
                update={update}
                onEdit={openActivity}
                onGoToSetup={() => setTab("setup")}
              />
            </TabsContent>
            <TabsContent value="roles" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.roles} />}>
                <RolesTab
                  state={state}
                  fiveSState={fiveSState}
                  selectedRoleId={selectedRoleId}
                  onSelectRole={setSelectedRoleId}
                  update={update}
                  onOpenActivity={openActivityById}
                  onDeleteSop={(id) =>
                    applyDeletion(deleteSop(workspace, id), STRINGS.feedback.sopRemoved)
                  }
                />
              </Suspense>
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
                    updatePlanner={update}
                    state={fiveSState}
                    onChange={(next, message, options) =>
                      commitFiveS(next, message, {
                        undoSnapshot: options?.undo ? createUndoSnapshot(workspace) : undefined,
                      })
                    }
                    onExport={() => {
                      downloadTextFile(
                        EXPORT_FILENAMES.fiveS,
                        serviceRef.current.exportFiveS(fiveSState),
                      );
                      toast.success(STRINGS.storage.fiveSExportDone);
                    }}
                  />
                )}
              </Suspense>
            </TabsContent>
            <TabsContent value="tasks" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.tasks} />}>
                <TasksTab
                  state={state}
                  startupName={
                    activeStartup?.name ?? state.profile.name ?? STRINGS.startups.defaultName
                  }
                  update={update}
                  onDeleteTask={(id) =>
                    applyDeletion(deleteTask(workspace, id), STRINGS.tasks.removed)
                  }
                  onDeleteExecution={(id) =>
                    applyDeletion(deleteExecution(workspace, id), STRINGS.tasks.executionRemoved)
                  }
                  onDeleteRoutine={(id) =>
                    applyDeletion(deleteRoutine(workspace, id), STRINGS.tasks.routineRemoved)
                  }
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="contacts" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.contacts} />}>
                <ContactsTab
                  state={state}
                  update={update}
                  onDeleteContact={(id) =>
                    applyDeletion(deleteContact(workspace, id), STRINGS.contacts.removed)
                  }
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="history" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.history} />}>
                <HistoryTab
                  state={state}
                  commitState={(next, message) => commitPlanner(next, message)}
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="roadmap" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.roadmap} />}>
                <RoadmapTab
                  state={state}
                  update={update}
                  onDeleteInitiative={(id) =>
                    applyDeletion(deleteInitiative(workspace, id), STRINGS.roadmap.removed)
                  }
                  onDeleteMilestone={(id) =>
                    applyDeletion(deleteMilestone(workspace, id), STRINGS.roadmap.removed)
                  }
                  onDeleteOutcome={(id) =>
                    applyDeletion(deleteExpectedOutcome(workspace, id), STRINGS.roadmap.removed)
                  }
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="calendar" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.calendar} />}>
                <CalendarTab
                  state={state}
                  fiveSState={fiveSState}
                  startupName={
                    activeStartup?.name ?? state.profile.name ?? STRINGS.startups.defaultName
                  }
                  update={update}
                  commitWorkspace={(workspace, message) => commitWorkspace(workspace, message)}
                  onDeleteEvent={(id) =>
                    applyDeletion(deleteCalendarEvent(workspace, id), STRINGS.calendar.removed)
                  }
                  onOpenSource={(entry) => {
                    if (entry.module === "activities" && entry.activityIds[0]) {
                      openActivityById(entry.activityIds[0]);
                    } else if (entry.module === "tasks" || entry.module === "events") {
                      setTab(entry.module === "tasks" ? "tasks" : "calendar");
                    } else if (entry.module === "contacts") setTab("contacts");
                    else if (entry.module === "roadmap") setTab("roadmap");
                    else if (entry.module === "five-s" || entry.module === "improvements")
                      setTab("five-s");
                    else if (entry.module === "roles" || entry.module === "sops") setTab("roles");
                    else if (entry.module === "startup") setTab("profile");
                  }}
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="reports" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.reports} />}>
                <ReportsTab
                  state={state}
                  update={update}
                  fiveSState={fiveSState}
                  fiveSUnavailable={fiveSRecovery !== null}
                  onGoToPlanner={() => setTab("chain")}
                  onEdit={openActivity}
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="documents" className="mt-0">
              <Suspense fallback={<TabFallback label={STRINGS.nav.documents} />}>
                <DocumentsTab
                  key={registry?.activeStartupId ?? "legacy"}
                  startupId={registry?.activeStartupId ?? "legacy"}
                  startupName={
                    activeStartup?.name ?? state.profile.name ?? STRINGS.startups.defaultName
                  }
                  exportWorkspaceJson={() =>
                    serviceRef.current.exportWorkspace(workspace, dark ? "dark" : "light")
                  }
                  onProtectedRestore={(backup) => setPendingRestore(backup)}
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
                  storageUsageBytes={serviceRef.current.usageBytes()}
                  onDownloadBackup={downloadBackup}
                  onExportWorkspace={exportWorkspace}
                  onRestoreFile={restoreFromFile}
                />
              </Suspense>
            </TabsContent>
          </Tabs>
        )}
      </main>

      {editing && editorOpen && (
        <Suspense fallback={null}>
          <ActivityModal
            activity={editing}
            state={state}
            updatePlanner={update}
            fiveSState={fiveSState}
            fiveSUnavailable={fiveSRecovery !== null}
            onClose={closeActivity}
            onOpenRole={openRoleFromEditor}
            onSave={(activity: Activity, sops: Sop[]) => {
              const nextPlanner = {
                ...state,
                sops,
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

      {registry && (
        <StartupsDialog
          open={startupsOpen}
          onOpenChange={setStartupsOpen}
          registry={registry}
          onSwitch={switchStartup}
          onCreate={createStartup}
          onRename={renameStartupRecord}
          onDelete={deleteStartupRecord}
          onBackup={backupStartup}
          onRestoreFile={restoreFileIntoStartup}
        />
      )}

      <ConfirmDialog
        open={pendingStartupRestore !== null}
        onOpenChange={(open) => !open && setPendingStartupRestore(null)}
        title={STRINGS.startups.restoreTitle}
        description={
          pendingStartupRestore
            ? STRINGS.startups.restoreDescription(pendingStartupRestore.record.name)
            : ""
        }
        confirmLabel={STRINGS.startups.restoreConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={confirmStartupRestore}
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
