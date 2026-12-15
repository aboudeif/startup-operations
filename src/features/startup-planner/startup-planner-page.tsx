import { Suspense, lazy, useEffect, useState } from "react";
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
import { FIVE_S_STORAGE_KEY } from "./5sService";
import { ConfirmDialog } from "./components/confirm-dialog";
import { DEFAULT_STATE, LEGACY_STORAGE_KEYS, STORAGE_KEY, THEME_KEY } from "./constants";
import { ChainTab } from "./components/chain-tab";
import { loadState, sanitizeState } from "./storage";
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

export function StartupPlannerPage() {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const [tab, setTab] = useState("chain");
  const [editing, setEditing] = useState<Activity | null>(null);
  const [dark, setDark] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  // Bumped on reset so the 5S and Reports tabs drop their loaded 5S state.
  const [resetToken, setResetToken] = useState(0);
  const visibleHeaderPillars = state.pillars.slice(0, HEADER_PILLAR_LIMITS.desktop);
  const hiddenHeaderPillars = state.pillars.length - visibleHeaderPillars.length;

  useEffect(() => {
    setState(loadState());
    const theme = localStorage.getItem(THEME_KEY);
    const isDark = theme === "dark";
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, hydrated]);

  useEffect(() => {
    if (hydrated) {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
      document.documentElement.classList.toggle("dark", dark);
    }
  }, [dark, hydrated]);

  const update = (patch: Partial<AppState>) => setState((s) => ({ ...s, ...patch }));

  const exportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = EXPORT_FILENAMES.planner;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Data exported");
  };

  const importData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = sanitizeState(JSON.parse(String(reader.result)));
        setState(data);
        toast.success("Data imported");
      } catch {
        toast.error("Invalid JSON file");
      }
    };
    reader.readAsText(file);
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
    localStorage.removeItem(STORAGE_KEYS.planner);
    for (const legacyKey of LEGACY_STORAGE_KEYS) localStorage.removeItem(legacyKey);
    localStorage.removeItem(FIVE_S_STORAGE_KEY);
    setState(structuredClone(DEFAULT_STATE));
    setResetToken((token) => token + 1);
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
              <FiveSTab plannerState={state} resetToken={resetToken} />
            </Suspense>
          </TabsContent>
          <TabsContent value="reports" className="mt-0">
            <Suspense fallback={<TabFallback label="reports" />}>
              <ReportsTab state={state} resetToken={resetToken} />
            </Suspense>
          </TabsContent>
          <TabsContent value="setup" className="mt-0">
            <Suspense fallback={<TabFallback label="setup" />}>
              <SetupTab state={state} update={update} />
            </Suspense>
          </TabsContent>
        </Tabs>
      </main>

      {editing && (
        <Suspense fallback={null}>
          <ActivityModal
            activity={editing}
            state={state}
            onClose={() => setEditing(null)}
            onSave={(activity) => {
              setState((s) => ({
                ...s,
                activities: s.activities.map((item) => (item.id === activity.id ? activity : item)),
              }));
              setEditing(null);
              toast.success("Activity updated");
            }}
            onDelete={(id) => {
              setState((s) => ({
                ...s,
                activities: s.activities
                  .filter((item) => item.id !== id)
                  .map((item) => ({ ...item, flow: item.flow.filter((flowId) => flowId !== id) })),
              }));
              setEditing(null);
              toast.success("Activity deleted");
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
