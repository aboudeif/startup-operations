import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  ClipboardCheck,
  Download,
  Funnel,
  FolderKanban,
  ScanLine,
  Sparkles,
  SunMedium,
  Target,
  Workflow,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import {
  createEmptyFiveSState,
  createFiveSTask,
  exportFiveSReport,
  loadFiveSState,
  moveFiveSTask,
  saveFiveSState,
  summarizeFiveS,
  updateFiveSTask,
  type FiveSTaskDraft,
} from "../../5sService";
import type { FiveSSectionKey, FiveSSectionMeta, FiveSState, FiveSTask } from "../../five-s-types";
import type { AppState } from "../../types";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionCard } from "./section-card";
import { KpiCard, SummaryPill } from "../shared";

const SECTION_META: FiveSSectionMeta[] = [
  {
    key: "sort",
    title: "Sort",
    subtitle: "Identify what matters now and remove noise from the workspace.",
    icon: Funnel,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--destructive)_8%),var(--card))]",
  },
  {
    key: "setInOrder",
    title: "Set in Order",
    subtitle: "Place tools, information, and owners where teams can act fast.",
    icon: ScanLine,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--warning)_8%),var(--card))]",
  },
  {
    key: "shine",
    title: "Shine",
    subtitle: "Clean up blockers, quality gaps, and friction in execution.",
    icon: SunMedium,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--chart-2)_10%),var(--card))]",
  },
  {
    key: "standardize",
    title: "Standardize",
    subtitle: "Turn repeatable wins into shared routines and clear standards.",
    icon: ClipboardCheck,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--primary)_8%),var(--card))]",
  },
  {
    key: "sustain",
    title: "Sustain",
    subtitle: "Keep habits alive with ownership, cadence, and follow-through.",
    icon: Target,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--success)_10%),var(--card))]",
  },
];

const CHART_CONFIG = {
  completed: { label: "Completed", color: "var(--color-success)" },
  pending: { label: "Pending", color: "var(--color-primary)" },
};

export function FiveSTab({
  plannerState,
  resetToken = 0,
}: {
  plannerState: AppState;
  resetToken?: number;
}) {
  const [state, setState] = useState<FiveSState>(createEmptyFiveSState);
  const [hydrated, setHydrated] = useState(false);
  const [dragging, setDragging] = useState<{ taskId: string; section: FiveSSectionKey } | null>(
    null,
  );

  useEffect(() => {
    setState(loadFiveSState());
    setHydrated(true);
  }, []);

  // A planner reset clears the 5S storage key; drop the loaded copy too.
  useEffect(() => {
    if (resetToken > 0) setState(createEmptyFiveSState());
  }, [resetToken]);

  useEffect(() => {
    if (hydrated) saveFiveSState(state);
  }, [state, hydrated]);

  const updateSection = (
    section: FiveSSectionKey,
    updater: (tasks: FiveSState[FiveSSectionKey]) => FiveSState[FiveSSectionKey],
  ) => {
    setState((current) => ({
      ...current,
      [section]: updater(current[section]),
    }));
  };

  const sectionTitle = (section: FiveSSectionKey) =>
    SECTION_META.find((item) => item.key === section)?.title;

  const addTask = (section: FiveSSectionKey, activityId: string, defaults: FiveSTaskDraft) => {
    const activity = plannerState.activities.find((item) => item.id === activityId);
    if (!activity) return;

    updateSection(section, (tasks) => [
      ...tasks,
      createFiveSTask(activity.name, { ...defaults, sourceActivityId: activity.id }),
    ]);
    toast.success(`${sectionTitle(section)} task added`);
  };

  const addFreeTextTask = (section: FiveSSectionKey, title: string, defaults: FiveSTaskDraft) => {
    if (!title.trim()) return;
    updateSection(section, (tasks) => [...tasks, createFiveSTask(title, defaults)]);
    toast.success(`${sectionTitle(section)} task added`);
  };

  const toggleTask = (section: FiveSSectionKey, taskId: string, completed: boolean) => {
    updateSection(section, (tasks) =>
      tasks.map((task) => (task.id === taskId ? updateFiveSTask(task, { completed }) : task)),
    );
  };

  const updateTask = (section: FiveSSectionKey, taskId: string, patch: Partial<FiveSTask>) => {
    updateSection(section, (tasks) =>
      tasks.map((task) => (task.id === taskId ? updateFiveSTask(task, patch) : task)),
    );
    toast.success("Task updated");
  };

  const deleteTask = (section: FiveSSectionKey, taskId: string) => {
    updateSection(section, (tasks) => tasks.filter((task) => task.id !== taskId));
    toast.success("Task deleted");
  };

  const handleDrop = (targetSection: FiveSSectionKey) => {
    if (!dragging) return;
    if (dragging.section === targetSection) {
      setDragging(null);
      return;
    }

    setState((current) => moveFiveSTask(current, dragging.section, targetSection, dragging.taskId));
    setDragging(null);
    toast.success(
      `Task moved to ${SECTION_META.find((section) => section.key === targetSection)?.title}`,
    );
  };

  const summary = summarizeFiveS(state);
  const allTasks = Object.values(state).flat();
  const completedTasks = summary.completed;
  const completionPercentage = summary.percentage;
  const chartData = SECTION_META.map((section) => {
    const tasks = state[section.key];
    const completed = tasks.filter((task) => task.completed).length;
    return {
      section: section.title,
      completed,
      pending: tasks.length - completed,
    };
  });
  const activityOptions = plannerState.activities
    .filter((activity) => activity.name.trim())
    .map((activity) => ({ id: activity.id, name: activity.name.trim() }));

  return (
    <div className="space-y-6">
      <div
        className="relative overflow-hidden rounded-3xl border border-border/80 p-6 shadow-[var(--shadow-soft)]"
        style={{
          background:
            "linear-gradient(135deg, color-mix(in oklab, var(--background) 86%, var(--warning) 14%), color-mix(in oklab, var(--background) 92%, var(--primary) 8%))",
        }}
      >
        <div className="absolute inset-y-0 right-0 hidden w-1/3 bg-[radial-gradient(circle_at_top_right,color-mix(in_oklab,var(--warning)_20%,transparent),transparent_60%)] lg:block" />
        <div className="relative z-10 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" />
              5S Workspace Discipline
            </div>
            <h2 className="mt-3 text-2xl font-semibold">
              Operational clarity from Sort to Sustain
            </h2>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
              Capture team actions, keep every improvement visible, and move work through the full
              5S cycle with lightweight reporting.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <SummaryPill
              icon={<FolderKanban className="h-3.5 w-3.5" />}
              label="Total Tasks"
              value={allTasks.length}
            />
            <SummaryPill
              icon={<Target className="h-3.5 w-3.5" />}
              label="Completed"
              value={completedTasks}
            />
            <SummaryPill
              icon={<BarChart3 className="h-3.5 w-3.5" />}
              label="Completion %"
              value={completionPercentage}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportFiveSReport(state);
                toast.success("5S report exported");
              }}
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.95fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Workflow className="h-4 w-4 text-primary" />
              5S Flow
            </CardTitle>
            <CardDescription>
              Follow the team’s improvement loop from triage to habit.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-5">
              {SECTION_META.map((section, index) => {
                const tasks = state[section.key];
                const completed = tasks.filter((task) => task.completed).length;
                const StepIcon = section.icon;

                return (
                  <div key={section.key} className="flex items-center gap-3 md:flex-col">
                    <div className="flex min-w-0 flex-1 items-center gap-3 md:w-full md:flex-col">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border/80 bg-background text-sm font-semibold text-primary shadow-[var(--shadow-soft)]">
                        <StepIcon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 md:text-center">
                        <p className="text-sm font-semibold">{section.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {completed}/{tasks.length || 0} complete
                        </p>
                      </div>
                    </div>
                    {index < SECTION_META.length - 1 && (
                      <ArrowRight className="hidden h-4 w-4 text-muted-foreground md:block" />
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-primary" />
              Summary Panel
            </CardTitle>
            <CardDescription>
              See workload balance and how much of the system is finished.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <KpiCard
                label="Total tasks"
                value={allTasks.length}
                icon={<FolderKanban className="h-4 w-4" />}
              />
              <KpiCard
                label="Completed"
                value={completedTasks}
                icon={<Target className="h-4 w-4" />}
              />
              <KpiCard
                label="Completion"
                value={`${completionPercentage}%`}
                icon={<BarChart3 className="h-4 w-4" />}
              />
            </div>

            <ChartContainer config={CHART_CONFIG} className="h-[240px] w-full">
              <BarChart data={chartData} barGap={8}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="section" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="pending" fill="var(--color-pending)" radius={[6, 6, 0, 0]}>
                  <LabelList
                    dataKey="pending"
                    position="top"
                    className="fill-muted-foreground text-[10px]"
                  />
                </Bar>
                <Bar dataKey="completed" fill="var(--color-completed)" radius={[6, 6, 0, 0]}>
                  <LabelList
                    dataKey="completed"
                    position="top"
                    className="fill-foreground text-[10px]"
                  />
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        {SECTION_META.map((section) => (
          <SectionCard
            key={section.key}
            section={section}
            tasks={state[section.key]}
            roles={plannerState.roles}
            activityOptions={activityOptions}
            onAdd={(activityId, defaults) => addTask(section.key, activityId, defaults)}
            onAddFreeText={(title, defaults) => addFreeTextTask(section.key, title, defaults)}
            onToggle={(taskId, completed) => toggleTask(section.key, taskId, completed)}
            onUpdate={(taskId, patch) => updateTask(section.key, taskId, patch)}
            onDelete={(taskId) => deleteTask(section.key, taskId)}
            onDragStart={(taskId) => setDragging({ taskId, section: section.key })}
            onDropTask={() => handleDrop(section.key)}
          />
        ))}
      </div>
    </div>
  );
}
