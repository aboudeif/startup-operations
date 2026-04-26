import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Activity as ActivityIcon,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  CircleDot,
  Download,
  GitBranch,
  Layers,
  Moon,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { toast, Toaster } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Value Chain Studio — Map & Improve Operations" },
      {
        name: "description",
        content:
          "Map, monitor, and improve your startup value chain with Lean waste analysis, bottleneck detection, and flow visualization.",
      },
    ],
  }),
  component: ValueChainStudio,
});

// ---------- Types ----------
type WasteKey =
  | "transport"
  | "inventory"
  | "motion"
  | "waiting"
  | "overproduction"
  | "overprocessing"
  | "defects";

type WarningLevel = "green" | "yellow" | "red";

interface Activity {
  id: string;
  name: string;
  typeId: string;
  description: string;
  warning: WarningLevel;
  wastes: WasteKey[];
  metrics: { time: number; cost: number; efficiency: number };
  flow: string[];
}

interface ChainType {
  id: string;
  name: string;
  color: string;
}

interface AppState {
  types: ChainType[];
  pillars: string[];
  activities: Activity[];
}

const WASTE_LABELS: Record<WasteKey, string> = {
  transport: "Transport",
  inventory: "Inventory",
  motion: "Motion",
  waiting: "Waiting",
  overproduction: "Overproduction",
  overprocessing: "Overprocessing",
  defects: "Defects",
};

const ALL_PILLARS = [
  { label: "Functionality", description: "Does it do what it is supposed to do?" },
  { label: "Usability", description: "Is it easy and intuitive to use?" },
  { label: "Reliability", description: "Does it work consistently without failure?" },
  { label: "Performance", description: "How well does it perform under real conditions?" },
  { label: "Quality / Durability", description: "How long-lasting or well-made is it?" },
  { label: "Aesthetics / Design", description: "Does it look and feel good?" },
  { label: "Compatibility / Integration", description: "Does it work well with other systems?" },
  { label: "Safety & Security", description: "Is it safe and secure to use?" },
  { label: "Value for Money", description: "Is it worth the cost?" },
  { label: "Support & Trust", description: "Is there good support and a trusted brand?" },
  { label: "Availability / Accessibility", description: "Can users easily access and use it?" },
  { label: "Maintainability / Supportability", description: "Is it easy to maintain, fix, or update?" },
  { label: "Interoperability", description: "Can it integrate with multiple systems/tools?" },
  { label: "Convenience", description: "How effortless is it to use in daily life?" },
  { label: "Emotional Appeal", description: "Does it create positive feelings or satisfaction?" },
  { label: "Sustainability", description: "Is it environmentally friendly or ethical?" },
];

const PALETTE = [
  "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
  "#06b6d4", "#ec4899", "#84cc16",
];

const formatEgp = (value: number) => `EGP ${value.toLocaleString()}`;

const DEFAULT_STATE: AppState = {
  types: [
    { id: "t1", name: "Inbound Logistics", color: "#6366f1" },
    { id: "t2", name: "Operations", color: "#10b981" },
    { id: "t3", name: "Outbound Logistics", color: "#f59e0b" },
    { id: "t4", name: "Marketing & Sales", color: "#ef4444" },
    { id: "t5", name: "Service", color: "#8b5cf6" },
  ],
  pillars: ["Functionality", "Usability", "Reliability", "Performance"],
  activities: [],
};

const STORAGE_KEY = "value-chain-studio-v1";
const THEME_KEY = "value-chain-studio-theme";

const uid = () => Math.random().toString(36).slice(2, 10);

function loadState(): AppState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AppState) : DEFAULT_STATE;
  } catch {
    return DEFAULT_STATE;
  }
}

const warningStyles: Record<WarningLevel, { dot: string; label: string; ring: string }> = {
  green:  { dot: "bg-[--success]",     label: "Healthy",  ring: "ring-[--success]/30" },
  yellow: { dot: "bg-[--warning]",     label: "At Risk",  ring: "ring-[--warning]/30" },
  red:    { dot: "bg-destructive",     label: "Critical", ring: "ring-destructive/30" },
};

function ValueChainStudio() {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const [tab, setTab] = useState("chain");
  const [editing, setEditing] = useState<Activity | null>(null);
  const [dark, setDark] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const visibleHeaderPillars = state.pillars.slice(0, 4);
  const hiddenHeaderPillars = state.pillars.length - visibleHeaderPillars.length;

  useEffect(() => {
    setState(loadState());
    const t = localStorage.getItem(THEME_KEY);
    const isDark = t === "dark";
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
    const a = document.createElement("a");
    a.href = url;
    a.download = "value-chain.json";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Data exported");
  };

  const importData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        setState(data);
        toast.success("Data imported");
      } catch {
        toast.error("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  };

  const reset = () => {
    if (confirm("Reset all data to defaults?")) {
      setState(DEFAULT_STATE);
      toast.success("Reset complete");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster richColors position="top-right" />

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-[var(--shadow-elegant)]"
              style={{ background: "var(--gradient-primary)" }}
            >
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold tracking-tight">Value Chain Studio</h1>
              <p className="text-[11px] text-muted-foreground">Design · Monitor · Improve</p>
              <div className="mt-2 hidden flex-wrap items-center gap-2 lg:flex">
                {visibleHeaderPillars.map((pillar) => (
                  <Badge
                    key={pillar}
                    variant="secondary"
                    className="rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm"
                  >
                    {pillar}
                  </Badge>
                ))}
                {hiddenHeaderPillars > 0 && (
                  <Badge
                    variant="secondary"
                    className="rounded-full border border-dashed border-border/70 bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
                  >
                    +{hiddenHeaderPillars}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={exportData} className="hidden sm:inline-flex">
              <Download className="mr-1.5 h-3.5 w-3.5" /> Export
            </Button>
            <label>
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importData(f);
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
            <Button variant="outline" size="icon" onClick={() => setDark((d) => !d)} aria-label="Toggle theme">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </header>

      <main className={cn("mx-auto px-6 py-6", tab === "chain" ? "max-w-[1680px]" : "max-w-[1400px]")}>
        <Tabs value={tab} onValueChange={setTab} className="space-y-6">
          <TabsList className="grid w-full max-w-md grid-cols-3">
            <TabsTrigger value="chain" className="gap-1.5">
              <Layers className="h-3.5 w-3.5" /> Chain
            </TabsTrigger>
            <TabsTrigger value="reports" className="gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" /> Reports
            </TabsTrigger>
            <TabsTrigger value="setup" className="gap-1.5">
              <Settings2 className="h-3.5 w-3.5" /> Setup
            </TabsTrigger>
          </TabsList>

          <TabsContent value="chain" className="mt-0">
            <ChainTab state={state} update={update} onEdit={setEditing} />
          </TabsContent>
          <TabsContent value="reports" className="mt-0">
            <ReportsTab state={state} />
          </TabsContent>
          <TabsContent value="setup" className="mt-0">
            <SetupTab state={state} update={update} />
          </TabsContent>
        </Tabs>
      </main>

      {editing && (
        <ActivityModal
          activity={editing}
          state={state}
          onClose={() => setEditing(null)}
          onSave={(a) => {
            setState((s) => ({
              ...s,
              activities: s.activities.map((x) => (x.id === a.id ? a : x)),
            }));
            setEditing(null);
            toast.success("Activity updated");
          }}
          onDelete={(id) => {
            setState((s) => ({
              ...s,
              activities: s.activities
                .filter((x) => x.id !== id)
                .map((x) => ({ ...x, flow: x.flow.filter((f) => f !== id) })),
            }));
            setEditing(null);
            toast.success("Activity deleted");
          }}
        />
      )}
    </div>
  );
}

// ---------- Chain Tab ----------
function ChainTab({
  state,
  update,
  onEdit,
}: {
  state: AppState;
  update: (p: Partial<AppState>) => void;
  onEdit: (a: Activity) => void;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const [name, setName] = useState("");

  const addActivity = (typeId: string) => {
    if (!name.trim()) return;
    const a: Activity = {
      id: uid(),
      name: name.trim(),
      typeId,
      description: "",
      warning: "green",
      wastes: [],
      metrics: { time: 1, cost: 0, efficiency: 80 },
      flow: [],
    };
    update({ activities: [...state.activities, a] });
    setName("");
    setAdding(null);
    toast.success("Activity added");
  };

  const counts = {
    total: state.activities.length,
    healthy: state.activities.filter((a) => a.warning === "green").length,
    risk: state.activities.filter((a) => a.warning === "yellow").length,
    critical: state.activities.filter((a) => a.warning === "red").length,
  };

  return (
    <div className="space-y-6">
      {/* Hero summary */}
      <div
        className="relative overflow-hidden rounded-2xl border border-border p-6"
        style={{ background: "var(--gradient-subtle)" }}
      >
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Your Value Chain</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Click any activity to edit metrics, wastes, and flow connections.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <SummaryPill icon={<ActivityIcon className="h-3.5 w-3.5" />} label="Total" value={counts.total} />
            <SummaryPill dotClass="bg-[--success]" label="Healthy" value={counts.healthy} />
            <SummaryPill dotClass="bg-[--warning]" label="At Risk" value={counts.risk} />
            <SummaryPill dotClass="bg-destructive" label="Critical" value={counts.critical} />
          </div>
        </div>
      </div>

      {state.types.length === 0 && (
        <EmptyState
          icon={<Layers className="h-8 w-8" />}
          title="No chain stages yet"
          description="Go to Setup to create your value chain stages."
        />
      )}

      {/* Columns */}
      <div className="overflow-x-auto pb-3">
        <div
          className="grid gap-4"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, state.types.length)}, minmax(240px, 1fr))`,
            minWidth: state.types.length * 240 + Math.max(0, state.types.length - 1) * 16,
          }}
        >
          {state.types.map((t) => {
            const items = state.activities.filter((a) => a.typeId === t.id);
            return (
              <div
                key={t.id}
                className="flex flex-col rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]"
              >
                <div
                  className="rounded-t-xl px-4 py-3"
                  style={{
                    background: `linear-gradient(135deg, ${t.color}22, ${t.color}05)`,
                    borderBottom: `2px solid ${t.color}`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: t.color }}
                      />
                      <h3 className="text-sm font-semibold">{t.name}</h3>
                    </div>
                    <span className="text-xs text-muted-foreground">{items.length}</span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-3">
                  {items.map((a) => (
                    <ActivityCard key={a.id} activity={a} onClick={() => onEdit(a)} />
                  ))}

                  {adding === t.id ? (
                    <div className="flex gap-1.5">
                      <Input
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addActivity(t.id);
                          if (e.key === "Escape") { setAdding(null); setName(""); }
                        }}
                        placeholder="Activity name"
                        className="h-8 text-xs"
                      />
                      <Button size="sm" onClick={() => addActivity(t.id)} className="h-8 px-2">
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setAdding(t.id)}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-border py-2 text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-accent/40 hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add activity
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ActivityCard({ activity, onClick }: { activity: Activity; onClick: () => void }) {
  const w = warningStyles[activity.warning];
  return (
    <button
      onClick={onClick}
      className={cn(
        "group flex flex-col gap-2 rounded-lg border border-border bg-background p-3 text-left transition-all",
        "hover:border-primary/40 hover:shadow-[var(--shadow-soft)] hover:-translate-y-0.5"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("h-2 w-2 shrink-0 rounded-full ring-2", w.dot, w.ring)} />
          <span className="truncate text-sm font-medium">{activity.name}</span>
        </div>
      </div>
      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
        <span>{activity.metrics.time}h</span>
        <span>·</span>
        <span>{formatEgp(activity.metrics.cost)}</span>
        <span>·</span>
        <span>{activity.metrics.efficiency}%</span>
      </div>
      {activity.wastes.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {activity.wastes.slice(0, 3).map((wk) => (
            <Badge key={wk} variant="secondary" className="h-5 bg-destructive/10 text-destructive border-0 text-[10px] px-1.5">
              {WASTE_LABELS[wk]}
            </Badge>
          ))}
          {activity.wastes.length > 3 && (
            <Badge variant="secondary" className="h-5 text-[10px] px-1.5 border-0">
              +{activity.wastes.length - 3}
            </Badge>
          )}
        </div>
      )}
    </button>
  );
}

function SummaryPill({
  icon,
  dotClass,
  label,
  value,
}: {
  icon?: React.ReactNode;
  dotClass?: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs backdrop-blur">
      {icon}
      {dotClass && <span className={cn("h-2 w-2 rounded-full", dotClass)} />}
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function EmptyState({
  icon, title, description,
}: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/40 p-12 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

// ---------- Setup Tab ----------
function SetupTab({
  state, update,
}: { state: AppState; update: (p: Partial<AppState>) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[0]);

  const addType = () => {
    if (!name.trim()) return;
    update({ types: [...state.types, { id: uid(), name: name.trim(), color }] });
    setName("");
    toast.success("Stage added");
  };

  const removeType = (id: string) => {
    if (!confirm("Remove this stage and all its activities?")) return;
    update({
      types: state.types.filter((t) => t.id !== id),
      activities: state.activities.filter((a) => a.typeId !== id),
    });
  };

  const togglePillar = (p: string) => {
    const has = state.pillars.includes(p);
    update({ pillars: has ? state.pillars.filter((x) => x !== p) : [...state.pillars, p] });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Value Chain Stages</CardTitle>
          <CardDescription>Define the categories that organize your operations.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addType()}
              placeholder="e.g. Operations"
            />
            <div className="flex items-center gap-1 rounded-md border border-border p-1">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={cn(
                    "h-5 w-5 rounded-full border-2 transition",
                    color === c ? "border-foreground scale-110" : "border-transparent"
                  )}
                  style={{ background: c }}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
            <Button onClick={addType} size="icon">
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <Separator />

          <div className="space-y-2">
            {state.types.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-3 rounded-lg border border-border p-3"
              >
                <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
                <span className="flex-1 text-sm">{t.name}</span>
                <span className="text-xs text-muted-foreground">
                  {state.activities.filter((a) => a.typeId === t.id).length} activities
                </span>
                <Button variant="ghost" size="icon" onClick={() => removeType(t.id)}>
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
            ))}
            {state.types.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No stages yet. Add your first one above.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Product Pillars</CardTitle>
          <CardDescription>
            Pick the dimensions that define value for your customers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {ALL_PILLARS.map((pillar, index) => {
              const on = state.pillars.includes(pillar.label);
              return (
                <button
                  key={pillar.label}
                  onClick={() => togglePillar(pillar.label)}
                  className={cn(
                    "group relative overflow-hidden rounded-2xl border p-3 text-left transition-all",
                    on
                      ? "border-primary bg-primary/[0.08] text-foreground shadow-[var(--shadow-soft)] ring-1 ring-primary/20"
                      : "border-border/80 bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:bg-accent/40"
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-[11px] font-semibold shadow-sm transition-colors",
                        on
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground"
                      )}
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-tight">{pillar.label}</span>
                      <span className="mt-1.5 block text-[11px] leading-relaxed text-muted-foreground">
                        {pillar.description}
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Selected: <span className="font-medium text-foreground">{state.pillars.length}</span> of {ALL_PILLARS.length}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------- Activity Modal ----------
function ActivityModal({
  activity, state, onClose, onSave, onDelete,
}: {
  activity: Activity;
  state: AppState;
  onClose: () => void;
  onSave: (a: Activity) => void;
  onDelete: (id: string) => void;
}) {
  const [a, setA] = useState<Activity>(activity);

  const toggleWaste = (w: WasteKey) =>
    setA((x) => ({
      ...x,
      wastes: x.wastes.includes(w) ? x.wastes.filter((y) => y !== w) : [...x.wastes, w],
    }));

  const toggleFlow = (id: string) =>
    setA((x) => ({
      ...x,
      flow: x.flow.includes(id) ? x.flow.filter((y) => y !== id) : [...x.flow, id],
    }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CircleDot className="h-4 w-4 text-primary" />
            Edit Activity
          </DialogTitle>
          <DialogDescription>
            Configure metrics, waste tags, and downstream connections.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} />
          </div>

          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea
              value={a.description}
              onChange={(e) => setA({ ...a, description: e.target.value })}
              rows={2}
              placeholder="What happens in this activity?"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label className="text-xs">Time (hrs)</Label>
              <Input
                type="number"
                value={a.metrics.time}
                onChange={(e) => setA({ ...a, metrics: { ...a.metrics, time: +e.target.value } })}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Cost (EGP)</Label>
              <Input
                type="number"
                value={a.metrics.cost}
                onChange={(e) => setA({ ...a, metrics: { ...a.metrics, cost: +e.target.value } })}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Efficiency %</Label>
              <Input
                type="number"
                value={a.metrics.efficiency}
                onChange={(e) =>
                  setA({ ...a, metrics: { ...a.metrics, efficiency: +e.target.value } })
                }
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Status</Label>
            <div className="grid grid-cols-3 gap-2">
              {(["green", "yellow", "red"] as WarningLevel[]).map((w) => {
                const on = a.warning === w;
                const s = warningStyles[w];
                return (
                  <button
                    key={w}
                    onClick={() => setA({ ...a, warning: w })}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg border-2 px-3 py-2 text-xs font-medium transition",
                      on ? "border-foreground bg-accent" : "border-border hover:bg-accent/50"
                    )}
                  >
                    <span className={cn("h-2 w-2 rounded-full", s.dot)} />
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Lean Wastes (7 wastes)</Label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(WASTE_LABELS) as WasteKey[]).map((w) => {
                const on = a.wastes.includes(w);
                return (
                  <button
                    key={w}
                    onClick={() => toggleWaste(w)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs transition",
                      on
                        ? "border-destructive bg-destructive/10 text-destructive"
                        : "border-border hover:bg-accent/50"
                    )}
                  >
                    {WASTE_LABELS[w]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs flex items-center gap-1.5">
              <ArrowRight className="h-3 w-3" /> Connects To
            </Label>
            <ScrollArea className="h-40 rounded-md border border-border p-2">
              <div className="space-y-1">
                {state.activities.filter((x) => x.id !== a.id).length === 0 && (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    Add more activities to define a flow.
                  </p>
                )}
                {state.activities
                  .filter((x) => x.id !== a.id)
                  .map((x) => {
                    const on = a.flow.includes(x.id);
                    const type = state.types.find((t) => t.id === x.typeId);
                    return (
                      <button
                        key={x.id}
                        onClick={() => toggleFlow(x.id)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition",
                          on ? "bg-primary/10" : "hover:bg-accent/50"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded border-2",
                            on ? "border-primary bg-primary text-primary-foreground" : "border-border"
                          )}
                        >
                          {on && <span className="text-[9px]">✓</span>}
                        </span>
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: type?.color }}
                        />
                        <span className="font-medium">{x.name}</span>
                        <span className="text-muted-foreground">· {type?.name}</span>
                      </button>
                    );
                  })}
              </div>
            </ScrollArea>
          </div>
        </div>

        <DialogFooter className="flex sm:justify-between">
          <Button variant="outline" onClick={() => onDelete(a.id)} className="text-destructive hover:text-destructive">
            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={() => onSave(a)}>Save Changes</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Reports Tab ----------
function ReportsTab({ state }: { state: AppState }) {
  const avgTime = useMemo(() => {
    const arr = state.activities.map((a) => a.metrics.time);
    return arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0;
  }, [state.activities]);

  const bottlenecks = state.activities.filter(
    (a) => a.warning === "red" || a.metrics.efficiency < 50 || a.metrics.time > avgTime * 1.5
  );

  const wasteCount: Record<WasteKey, number> = {
    transport: 0, inventory: 0, motion: 0, waiting: 0,
    overproduction: 0, overprocessing: 0, defects: 0,
  };
  state.activities.forEach((a) => a.wastes.forEach((w) => (wasteCount[w] += 1)));

  const totalCost = state.activities.reduce((s, a) => s + a.metrics.cost, 0);
  const totalTime = state.activities.reduce((s, a) => s + a.metrics.time, 0);
  const avgEff = state.activities.length
    ? Math.round(
        state.activities.reduce((s, a) => s + a.metrics.efficiency, 0) / state.activities.length
      )
    : 0;

  if (state.activities.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-8 w-8" />}
        title="No data to analyze yet"
        description="Add some activities in the Chain tab to see bottlenecks, waste analysis, and your flow map."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Activities" value={state.activities.length} icon={<Boxes className="h-4 w-4" />} />
        <KpiCard label="Total Time" value={`${totalTime}h`} icon={<ActivityIcon className="h-4 w-4" />} />
        <KpiCard label="Total Cost" value={formatEgp(totalCost)} icon={<BarChart3 className="h-4 w-4" />} />
        <KpiCard
          label="Bottlenecks"
          value={bottlenecks.length}
          icon={<AlertTriangle className="h-4 w-4" />}
          accent={bottlenecks.length > 0 ? "destructive" : undefined}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              Bottlenecks
            </CardTitle>
            <CardDescription>
              Activities flagged as critical, low efficiency, or excessive time.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {bottlenecks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[--success]/10 text-[--success]">
                  ✓
                </div>
                <p className="text-sm font-medium">No bottlenecks detected</p>
                <p className="text-xs text-muted-foreground">Your chain is running smoothly.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {bottlenecks.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-border border-l-4 border-l-destructive p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{b.name}</span>
                      <Badge variant="outline" className="text-[10px]">
                        Avg eff: {avgEff}%
                      </Badge>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                      <span>Time: <span className="font-medium text-foreground">{b.metrics.time}h</span></span>
                      <span>Eff: <span className="font-medium text-foreground">{b.metrics.efficiency}%</span></span>
                      <span>Status: <span className="font-medium text-foreground capitalize">{b.warning}</span></span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <X className="h-4 w-4" />
              Lean Waste Frequency
            </CardTitle>
            <CardDescription>How often each of the 7 wastes appears.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {(Object.keys(wasteCount) as WasteKey[]).map((w) => {
                const max = Math.max(1, ...Object.values(wasteCount));
                const pct = (wasteCount[w] / max) * 100;
                return (
                  <div key={w} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{WASTE_LABELS[w]}</span>
                      <span className="text-muted-foreground">{wasteCount[w]}</span>
                    </div>
                    <Progress value={pct} className="h-1.5" />
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <GitBranch className="h-4 w-4 text-primary" />
            Flow Map
          </CardTitle>
          <CardDescription>
            Visual representation of how activities connect across stages.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FlowMap state={state} />
        </CardContent>
      </Card>
    </div>
  );
}

function KpiCard({
  label, value, icon, accent,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  accent?: "destructive";
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={cn(
          "flex h-9 w-9 items-center justify-center rounded-lg",
          accent === "destructive" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
        )}>
          {icon}
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className={cn("text-xl font-semibold", accent === "destructive" && "text-destructive")}>
            {value}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function FlowMap({ state }: { state: AppState }) {
  const cols = state.types.map((t) => state.activities.filter((a) => a.typeId === t.id));
  const colW = 220;
  const rowH = 70;
  const width = Math.max(1, state.types.length) * colW + 40;
  const height = Math.max(...cols.map((c) => c.length), 1) * rowH + 60;

  const positions = new Map<string, { x: number; y: number }>();
  cols.forEach((items, ci) => {
    items.forEach((a, ri) => {
      positions.set(a.id, { x: 20 + ci * colW + 90, y: 40 + ri * rowH });
    });
  });

  return (
    <div className="overflow-x-auto">
      <svg width={width} height={height} className="font-sans">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" className="text-primary" />
          </marker>
        </defs>

        {state.types.map((t, ci) => (
          <text
            key={t.id}
            x={20 + ci * colW + 90}
            y={20}
            fontSize={11}
            textAnchor="middle"
            fill={t.color}
            fontWeight={600}
          >
            {t.name}
          </text>
        ))}

        {state.activities.flatMap((a) =>
          a.flow.map((tid) => {
            const from = positions.get(a.id);
            const to = positions.get(tid);
            if (!from || !to) return null;
            const midX = (from.x + to.x) / 2;
            return (
              <path
                key={a.id + tid}
                d={`M ${from.x + 75} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x - 75} ${to.y}`}
                stroke="currentColor"
                className="text-primary/60"
                strokeWidth={1.5}
                fill="none"
                markerEnd="url(#arr)"
              />
            );
          })
        )}

        {state.activities.map((a) => {
          const p = positions.get(a.id);
          if (!p) return null;
          const type = state.types.find((t) => t.id === a.typeId);
          const wColor = a.warning === "green" ? "#10b981" : a.warning === "yellow" ? "#f59e0b" : "#ef4444";
          const label = a.name.length > 20 ? a.name.slice(0, 19) + "…" : a.name;
          return (
            <g key={a.id} transform={`translate(${p.x - 75}, ${p.y - 18})`}>
              <rect
                width={150}
                height={36}
                rx={8}
                className="fill-card stroke-border"
                strokeWidth={1}
                style={{ filter: "drop-shadow(0 1px 2px rgb(0 0 0 / 0.05))" }}
              />
              <rect width={3} height={36} rx={1.5} fill={type?.color || "#6366f1"} />
              <circle cx={16} cy={18} r={4} fill={wColor} />
              <text x={26} y={22} fontSize={11} className="fill-foreground" fontWeight={500}>
                {label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
