import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  BarChart3,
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
import { toast, Toaster } from "sonner";
import {
  APP_CONFIG,
  EXPORT_FILENAMES,
  HEADER_PILLAR_LIMITS,
  STORAGE_KEYS,
} from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import {
  clearFiveSStorage,
  createEmptyFiveSState,
  loadFiveS,
  loadFiveSBackup,
  saveFiveSState,
} from "./5sService";
import { ConfirmDialog } from "./components/confirm-dialog";
import { RecoveryPanel } from "./components/recovery-panel";
import { DEFAULT_STATE, THEME_KEY } from "./constants";
import { ChainTab } from "./components/chain-tab";
import {
  deleteActivity,
  deleteLane,
  deleteRole,
  unlinkFiveSForRemovedSubtasks,
  type DeletionResult,
} from "./deletions";
import { defaultStorage, preserveRawBackup, serializeEnvelope, type SaveResult } from "./envelope";
import type { FiveSState } from "./five-s-types";
import { downloadTextFile } from "./helpers";
import { repairWorkspace, type Workspace } from "./integrity";
import {
  clearPlannerStorage,
  loadPlanner,
  loadPlannerBackup,
  parsePlannerPayload,
  savePlanner,
  toPlannerState,
} from "./storage";
import type { Activity, AppState } from "./types";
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
    <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-8 text-sm text-muted-foreground">
      Loading {label}...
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
  // Non-null while a document is corrupt/unsupported: its autosave stays
  // disabled so the original payload is never overwritten (M1).
  const [plannerRecovery, setPlannerRecovery] = useState<RecoveryState | null>(null);
  const [fiveSRecovery, setFiveSRecovery] = useState<RecoveryState | null>(null);
  // One error toast per save-failure episode, not one per keystroke.
  const saveFailureNotified = useRef({ planner: false, fiveS: false });
  const visibleHeaderPillars = state.pillars.slice(0, HEADER_PILLAR_LIMITS.desktop);
  const hiddenHeaderPillars = state.pillars.length - visibleHeaderPillars.length;

  const notifySaveResult = (document: "planner" | "fiveS", result: SaveResult): boolean => {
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

  useEffect(() => {
    const planner = loadPlanner();
    const fiveS = loadFiveS();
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
        canRestoreBackup: loadPlannerBackup()?.status === "valid",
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
        canRestoreBackup: loadFiveSBackup()?.status === "valid",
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
        const storage = defaultStorage();
        if (storage) preserveRawBackup(storage, STORAGE_KEYS.fiveSBackup, fiveS.raw);
      }
    }

    setState(plannerState);
    setFiveSState(fiveSBoard);
    const theme = localStorage.getItem(THEME_KEY);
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
    if (hydrated && !plannerRecovery) notifySaveResult("planner", savePlanner(state));
  }, [state, hydrated, plannerRecovery]);

  useEffect(() => {
    if (hydrated && !fiveSRecovery) notifySaveResult("fiveS", saveFiveSState(fiveSState));
  }, [fiveSState, hydrated, fiveSRecovery]);

  useEffect(() => {
    if (hydrated) {
      try {
        localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
      } catch {
        // Theme persistence is best-effort.
      }
      document.documentElement.classList.toggle("dark", dark);
    }
  }, [dark, hydrated]);

  /**
   * Apply a planner change and persist it immediately, so success
   * feedback is only shown when the save actually worked. Returns
   * whether persistence succeeded.
   */
  const commitPlanner = (
    next: AppState,
    successMessage?: string,
    options: { force?: boolean } = {},
  ): boolean => {
    setState(next);
    // `force` is for recovery/import actions that have just cleared the
    // recovery state in the same tick (the state variable is still stale).
    const saved =
      plannerRecovery && !options.force ? false : notifySaveResult("planner", savePlanner(next));
    if (saved && successMessage) toast.success(successMessage);
    return saved;
  };

  const update = (patch: Partial<AppState>, successMessage?: string): boolean =>
    commitPlanner({ ...state, ...patch }, successMessage);

  /** Apply a 5S change with the same save-then-feedback rule. */
  const commitFiveS = (
    next: FiveSState,
    successMessage?: string,
    options: { force?: boolean } = {},
  ): boolean => {
    setFiveSState(next);
    const saved =
      fiveSRecovery && !options.force ? false : notifySaveResult("fiveS", saveFiveSState(next));
    if (saved && successMessage) toast.success(successMessage);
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
    options: { forcePlanner?: boolean } = {},
  ): boolean => {
    setState(workspace.planner);
    const plannerSaved =
      plannerRecovery && !options.forcePlanner
        ? false
        : notifySaveResult("planner", savePlanner(workspace.planner));
    let fiveSSaved = true;
    if (fiveSRecovery) {
      toast.warning(STRINGS.storage.fiveSCleanupSkipped);
    } else {
      setFiveSState(workspace.fiveS);
      fiveSSaved = notifySaveResult("fiveS", saveFiveSState(workspace.fiveS));
    }
    const saved = plannerSaved && fiveSSaved;
    if (saved && successMessage) toast.success(successMessage);
    return saved;
  };

  const applyDeletion = (result: DeletionResult, successMessage: string) => {
    if (result.impact.found) commitWorkspace(result.workspace, successMessage);
  };

  const workspace: Workspace = { planner: state, fiveS: fiveSState };

  const exportData = () => {
    downloadTextFile(EXPORT_FILENAMES.planner, serializeEnvelope(state));
    toast.success(STRINGS.storage.exportDone);
  };

  const importData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parsePlannerPayload(String(reader.result));
      if (parsed.status === "unsupported") {
        toast.error(STRINGS.storage.importUnsupported(parsed.schemaVersion));
        return;
      }
      if (parsed.status !== "valid") {
        toast.error(STRINGS.storage.importInvalid);
        return;
      }
      const imported = toPlannerState(parsed.data);
      // Repair existing 5S references against the imported planner.
      const repaired = fiveSRecovery
        ? { planner: imported.state, fiveS: fiveSState, issues: [] }
        : repairWorkspace(imported.state, fiveSState);
      const issueCount = imported.issueCount + repaired.issues.length;
      // Keep the replaced data restorable from the backup slot.
      const storage = defaultStorage();
      if (storage && !plannerRecovery) {
        preserveRawBackup(storage, STORAGE_KEYS.plannerBackup, serializeEnvelope(state));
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

  // --- Recovery actions -------------------------------------------------

  const restorePlannerBackup = () => {
    const backup = loadPlannerBackup();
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
    // The damaged payload stays in the backup slot; only the main and
    // legacy keys are cleared. 5S tasks are kept but unlinked from the
    // old planner by repairing them against the defaults.
    clearPlannerStorage();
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
    const backup = loadFiveSBackup();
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
    clearFiveSStorage();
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
    clearPlannerStorage(undefined, { includeBackup: true });
    clearFiveSStorage(undefined, { includeBackup: true });
    setPlannerRecovery(null);
    setFiveSRecovery(null);
    setState(structuredClone(DEFAULT_STATE));
    setFiveSState(createEmptyFiveSState());
    setResetOpen(false);
    toast.success(STRINGS.reset.done);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster richColors position="top-right" />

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
                    +{hiddenHeaderPillars}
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
                  +{state.pillars.length - HEADER_PILLAR_LIMITS.mobile}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <Dialog open={actionsOpen} onOpenChange={setActionsOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="cursor-pointer md:hidden">
                    <Menu className="mr-1.5 h-3.5 w-3.5" />
                    Actions
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-sm border-border/80 bg-background/95 p-4 backdrop-blur">
                  <DialogHeader className="text-left">
                    <DialogTitle className="text-base">Quick actions</DialogTitle>
                    <DialogDescription>
                      Access import, export, reset, and contact links on mobile.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-2">
                    <Button
                      variant="ghost"
                      onClick={exportData}
                      className="justify-start cursor-pointer"
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Export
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
                      <Button variant="ghost" asChild className="w-full justify-start">
                        <span className="cursor-pointer">
                          <Upload className="mr-2 h-4 w-4" />
                          Import
                        </span>
                      </Button>
                    </label>
                    <Button
                      variant="ghost"
                      onClick={requestReset}
                      className="justify-start cursor-pointer text-destructive hover:text-destructive"
                    >
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Reset
                    </Button>
                    <Button asChild variant="ghost" className="justify-start cursor-pointer">
                      <a href={meetUsProfile.linkedinUrl} target="_blank" rel="noreferrer">
                        <Command className="mr-2 h-4 w-4" />
                        Meet Us
                      </a>
                    </Button>
                    <label className="text-left text-xs">
                      Your feedback matters, How was your experience?
                    </label>
                    <div className="mr-3 mt-1 mb-2 flex flex-row justify-around">
                      <Button asChild variant="outline" className="cursor-pointer">
                        <a href={meetUsProfile.feedbackUrl} target="_blank" rel="noreferrer">
                          <ThumbsUp className="mr-1" />
                        </a>
                      </Button>
                      <Button asChild variant="outline" className="cursor-pointer">
                        <a href={meetUsProfile.feedbackUrl} target="_blank" rel="noreferrer">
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
                    className="hidden cursor-pointer sm:inline-flex"
                  >
                    <Command className="mr-1.5 h-3.5 w-3.5" />
                    Meet Us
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
                        <DialogDescription>Let’s connect on LinkedIn</DialogDescription>
                      </DialogHeader>
                      <Button asChild className="mt-5 w-full cursor-pointer">
                        <a href={meetUsProfile.linkedinUrl} target="_blank" rel="noreferrer">
                          LinkedIn Profile
                          <MessageCircleCheck className="mr-2 h-4 w-4" />
                        </a>
                      </Button>
                      <br />
                      <br />
                      <svg width="100%" height="1">
                        <line x1="0" y1="0" x2="100%" y2="0" stroke="gray" strokeWidth="1" />
                      </svg>
                      <h3 className="mt-4 space-y-2 text-left">
                        Your feedback matters, How was your experience?
                      </h3>
                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <Button asChild variant="outline" className="cursor-pointer">
                          <a href={meetUsProfile.feedbackUrl} target="_blank" rel="noreferrer">
                            <ThumbsUp className="mr-2 h-4 w-4" />
                            Like
                          </a>
                        </Button>
                        <Button asChild variant="outline" className="cursor-pointer">
                          <a href={meetUsProfile.feedbackUrl} target="_blank" rel="noreferrer">
                            <ThumbsDown className="mr-2 h-4 w-4" />
                            Dislike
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
                className="hidden cursor-pointer sm:inline-flex"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" /> Export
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
                <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                  <span className="cursor-pointer">
                    <Upload className="mr-1.5 h-3.5 w-3.5" /> Import
                  </span>
                </Button>
              </label>
              <Button
                variant="ghost"
                size="sm"
                onClick={requestReset}
                className="hidden cursor-pointer md:inline-flex"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setDark((d) => !d)}
                aria-label="Toggle theme"
                className="cursor-pointer"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main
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
            <TabsList className="grid h-auto w-full max-w-2xl grid-cols-2 gap-1 rounded-3xl sm:grid-cols-4">
              <TabsTrigger
                value="chain"
                className="gap-1.5 cursor-pointer px-3 py-2.5 text-xs sm:text-sm"
              >
                <Layers className="h-3.5 w-3.5" /> Planner
              </TabsTrigger>
              <TabsTrigger
                value="reports"
                className="gap-1.5 cursor-pointer px-3 py-2.5 text-xs sm:text-sm"
              >
                <BarChart3 className="h-3.5 w-3.5" /> Reports
              </TabsTrigger>
              <TabsTrigger
                value="five-s"
                className="gap-1.5 cursor-pointer px-3 py-2.5 text-xs sm:text-sm"
              >
                <FolderKanban className="h-3.5 w-3.5" /> 5S Management
              </TabsTrigger>
              <TabsTrigger
                value="setup"
                className="gap-1.5 cursor-pointer px-3 py-2.5 text-xs sm:text-sm"
              >
                <Settings2 className="h-3.5 w-3.5" /> Setup
              </TabsTrigger>
            </TabsList>

            <TabsContent value="chain" className="mt-0">
              <ChainTab state={state} update={update} onEdit={setEditing} />
            </TabsContent>
            <TabsContent value="five-s" className="mt-0">
              <Suspense fallback={<TabFallback label="5S workspace" />}>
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
                  <FiveSTab plannerState={state} state={fiveSState} onChange={commitFiveS} />
                )}
              </Suspense>
            </TabsContent>
            <TabsContent value="reports" className="mt-0">
              <Suspense fallback={<TabFallback label="reports" />}>
                <ReportsTab
                  state={state}
                  fiveSState={fiveSState}
                  fiveSUnavailable={fiveSRecovery !== null}
                  onOpenActivity={setEditing}
                />
              </Suspense>
            </TabsContent>
            <TabsContent value="setup" className="mt-0">
              <Suspense fallback={<TabFallback label="setup" />}>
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
            onClose={() => setEditing(null)}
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
              setEditing(null);
            }}
            onDelete={(id) => {
              applyDeletion(deleteActivity(workspace, id), STRINGS.feedback.activityDeleted);
              setEditing(null);
            }}
          />
        </Suspense>
      )}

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
