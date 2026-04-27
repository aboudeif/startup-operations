import { Suspense, lazy, useEffect, useState } from "react";
import {
  BarChart3,
  Download,
  FolderKanban,
  Layers,
  Moon,
  RotateCcw,
  Settings2,
  Sparkles,
  Sun,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { toast, Toaster } from "sonner";
import { DEFAULT_STATE, STORAGE_KEY, THEME_KEY } from "./constants";
import { ChainTab } from "./components/chain-tab";
import { loadState, sanitizeState } from "./storage";
import type { Activity, AppState } from "./types";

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
  const visibleHeaderPillars = state.pillars.slice(0, 4);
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
    link.download = "startup-planner.json";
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

  const reset = () => {
    if (confirm("Reset all data to Startup Planner defaults?")) {
      setState(DEFAULT_STATE);
      toast.success("Reset complete");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster richColors position="top-right" />

      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow-[var(--shadow-elegant)]"
              style={{ background: "var(--gradient-primary)" }}
            >
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold">Startup Planner</h1>
              <p className="text-[11px] text-muted-foreground">Design · Operate · Hand Off</p>
              <div className="mt-2 hidden flex-wrap items-center gap-2 lg:flex">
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

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={exportData}
              className="hidden sm:inline-flex"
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
            <Button variant="ghost" size="sm" onClick={reset} className="hidden md:inline-flex">
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </header>

      <main
        className={cn(
          "mx-auto px-6 py-6",
          tab === "chain" || tab === "five-s" ? "max-w-[1680px]" : "max-w-[1400px]",
        )}
      >
        <Tabs value={tab} onValueChange={setTab} className="space-y-6">
          <TabsList className="grid w-full max-w-2xl grid-cols-2 sm:grid-cols-4">
            <TabsTrigger value="chain" className="gap-1.5">
              <Layers className="h-3.5 w-3.5" /> Planner
            </TabsTrigger>
            <TabsTrigger value="reports" className="gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" /> Reports
            </TabsTrigger>
            <TabsTrigger value="five-s" className="gap-1.5">
              <FolderKanban className="h-3.5 w-3.5" /> 5S Management
            </TabsTrigger>
            <TabsTrigger value="setup" className="gap-1.5">
              <Settings2 className="h-3.5 w-3.5" /> Setup
            </TabsTrigger>
          </TabsList>

          <TabsContent value="chain" className="mt-0">
            <ChainTab state={state} update={update} onEdit={setEditing} />
          </TabsContent>
          <TabsContent value="five-s" className="mt-0">
            <Suspense fallback={<TabFallback label="5S workspace" />}>
              <FiveSTab plannerState={state} />
            </Suspense>
          </TabsContent>
          <TabsContent value="reports" className="mt-0">
            <Suspense fallback={<TabFallback label="reports" />}>
              <ReportsTab state={state} />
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
    </div>
  );
}
