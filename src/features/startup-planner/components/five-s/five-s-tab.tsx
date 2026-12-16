import { useState } from "react";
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
import {
  createFiveSTask,
  fiveSReport,
  moveFiveSTask,
  summarizeFiveS,
  updateFiveSTask,
  type FiveSTaskDraft,
} from "../../5sService";
import { FIVE_S_REPORT } from "../../../../config/app-config";
import { STRINGS } from "../../../../config/i18n-en";
import type { FiveSSectionKey, FiveSSectionMeta, FiveSState, FiveSTask } from "../../five-s-types";
import type { AppState } from "../../types";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "./section-card";
import { ImprovementsPanel } from "../improvements-panel";
import { KpiCard, SummaryPill } from "../shared";

const SECTION_META: FiveSSectionMeta[] = [
  {
    key: "sort",
    title: STRINGS.fiveS.sections.sort,
    subtitle: STRINGS.fiveSExtra.sectionSubtitles.sort,
    icon: Funnel,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--destructive)_8%),var(--card))]",
  },
  {
    key: "setInOrder",
    title: STRINGS.fiveS.sections.setInOrder,
    subtitle: STRINGS.fiveSExtra.sectionSubtitles.setInOrder,
    icon: ScanLine,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--warning)_8%),var(--card))]",
  },
  {
    key: "shine",
    title: STRINGS.fiveS.sections.shine,
    subtitle: STRINGS.fiveSExtra.sectionSubtitles.shine,
    icon: SunMedium,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--chart-2)_10%),var(--card))]",
  },
  {
    key: "standardize",
    title: STRINGS.fiveS.sections.standardize,
    subtitle: STRINGS.fiveSExtra.sectionSubtitles.standardize,
    icon: ClipboardCheck,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--primary)_8%),var(--card))]",
  },
  {
    key: "sustain",
    title: STRINGS.fiveS.sections.sustain,
    subtitle: STRINGS.fiveSExtra.sectionSubtitles.sustain,
    icon: Target,
    accentClass:
      "bg-[linear-gradient(180deg,color-mix(in_oklab,var(--card)_92%,var(--success)_10%),var(--card))]",
  },
];

const CHART_CONFIG = {
  completed: { label: STRINGS.fiveSExtra.completed, color: "var(--color-success)" },
  pending: { label: STRINGS.fiveSExtra.pending, color: "var(--color-primary)" },
};

export function FiveSTab({
  plannerState,
  state,
  onChange,
  onExport,
  updatePlanner,
}: {
  plannerState: AppState;
  state: FiveSState;
  /** Improvement Actions live in the planner document (M16). */
  updatePlanner: (patch: Partial<AppState>, successMessage?: string) => boolean;
  /** Persist-then-feedback commit owned by the page (M1). `undo`
   *  asks the page to offer Undo for a reversible deletion (M6). */
  onChange: (next: FiveSState, successMessage?: string, options?: { undo?: boolean }) => boolean;
  /** Export goes through the page's storage service (M7). */
  onExport: () => void;
}) {
  const [dragging, setDragging] = useState<{ taskId: string; section: FiveSSectionKey } | null>(
    null,
  );

  const updateSection = (
    section: FiveSSectionKey,
    updater: (tasks: FiveSState[FiveSSectionKey]) => FiveSState[FiveSSectionKey],
    successMessage?: string,
  ) => {
    onChange({ ...state, [section]: updater(state[section]) }, successMessage);
  };

  const sectionTitle = (section: FiveSSectionKey) =>
    SECTION_META.find((item) => item.key === section)?.title;

  const addTask = (section: FiveSSectionKey, activityId: string, defaults: FiveSTaskDraft) => {
    const activity = plannerState.activities.find((item) => item.id === activityId);
    if (!activity) return;

    updateSection(
      section,
      (tasks) => [
        ...tasks,
        createFiveSTask(activity.name, { ...defaults, sourceActivityId: activity.id }),
      ],
      STRINGS.feedback.taskAdded(sectionTitle(section) ?? ""),
    );
  };

  const addFreeTextTask = (section: FiveSSectionKey, title: string, defaults: FiveSTaskDraft) => {
    if (!title.trim()) return;
    updateSection(
      section,
      (tasks) => [...tasks, createFiveSTask(title, defaults)],
      STRINGS.feedback.taskAdded(sectionTitle(section) ?? ""),
    );
  };

  const toggleTask = (section: FiveSSectionKey, taskId: string, completed: boolean) => {
    updateSection(section, (tasks) =>
      tasks.map((task) => (task.id === taskId ? updateFiveSTask(task, { completed }) : task)),
    );
  };

  const updateTask = (section: FiveSSectionKey, taskId: string, patch: Partial<FiveSTask>) => {
    updateSection(
      section,
      (tasks) => tasks.map((task) => (task.id === taskId ? updateFiveSTask(task, patch) : task)),
      STRINGS.feedback.taskUpdated,
    );
  };

  const deleteTask = (section: FiveSSectionKey, taskId: string) => {
    onChange(
      { ...state, [section]: state[section].filter((task) => task.id !== taskId) },
      STRINGS.feedback.taskDeleted,
      { undo: true },
    );
  };

  const handleDrop = (targetSection: FiveSSectionKey) => {
    if (!dragging) return;
    if (dragging.section === targetSection) {
      setDragging(null);
      return;
    }

    onChange(
      moveFiveSTask(state, dragging.section, targetSection, dragging.taskId),
      STRINGS.feedback.taskMoved(
        SECTION_META.find((section) => section.key === targetSection)?.title ?? "",
      ),
    );
    setDragging(null);
  };

  const moveTask = (from: FiveSSectionKey, taskId: string, to: FiveSSectionKey) => {
    if (from === to) return;
    onChange(
      moveFiveSTask(state, from, to, taskId),
      STRINGS.feedback.taskMoved(sectionTitle(to) ?? ""),
    );
  };

  const summary = summarizeFiveS(state);
  const report = fiveSReport(state);
  const maxTrend = Math.max(1, ...report.completionTrend.map((week) => week.completed));
  // Provenance labels: a linked task shows where it came from; the link
  // is reference only (sync rules in docs/FIVE_S.md).
  const sourceLabels = new Map<string, string>();
  for (const tasks of Object.values(state)) {
    for (const task of tasks) {
      const activity = plannerState.activities.find((item) => item.id === task.sourceActivityId);
      if (!activity) continue;
      const subtask = activity.subtasks.find((item) => item.id === task.sourceSubtaskId);
      sourceLabels.set(
        task.id,
        subtask
          ? STRINGS.fiveS.sourceSubtask(subtask.title)
          : STRINGS.fiveS.sourceActivity(activity.name),
      );
    }
  }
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
    <div className="space-y-4 sm:space-y-6">
      <div
        className="relative overflow-hidden rounded-3xl border border-border/80 p-4 shadow-[var(--shadow-soft)] sm:p-6"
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
              {STRINGS.fiveSExtra.eyebrow}
            </div>
            <h2 className="mt-3 text-2xl font-semibold">{STRINGS.fiveSExtra.title}</h2>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
              {STRINGS.fiveSExtra.description}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <SummaryPill
              icon={<FolderKanban className="h-3.5 w-3.5" />}
              label={STRINGS.fiveSExtra.totalTasks}
              value={allTasks.length}
            />
            <SummaryPill
              icon={<Target className="h-3.5 w-3.5" />}
              label={STRINGS.fiveSExtra.completed}
              value={completedTasks}
            />
            <SummaryPill
              icon={<BarChart3 className="h-3.5 w-3.5" />}
              label={STRINGS.fiveSExtra.completionPercent}
              value={completionPercentage}
            />
            <Button
              variant="outline"
              size="sm"
              className="min-h-10 cursor-pointer"
              onClick={onExport}
            >
              <Download className="h-3.5 w-3.5" />
              {STRINGS.fiveSExtra.exportJson}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-[1.35fr_0.95fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Workflow className="h-4 w-4 text-primary" />
              {STRINGS.fiveSExtra.flowTitle}
            </CardTitle>
            <CardDescription>{STRINGS.fiveSExtra.flowDescription}</CardDescription>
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
                          {STRINGS.fiveSExtra.sectionComplete(completed, tasks.length)}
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
              {STRINGS.fiveSExtra.summaryTitle}
            </CardTitle>
            <CardDescription>{STRINGS.fiveSExtra.summaryDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <KpiCard
                label={STRINGS.fiveSExtra.totalTasksShort}
                value={allTasks.length}
                icon={<FolderKanban className="h-4 w-4" />}
              />
              <KpiCard
                label={STRINGS.fiveSExtra.completed}
                value={completedTasks}
                icon={<Target className="h-4 w-4" />}
              />
              <KpiCard
                label={STRINGS.fiveSExtra.completion}
                value={`${completionPercentage}%`}
                icon={<BarChart3 className="h-4 w-4" />}
              />
            </div>

            <div role="img" aria-label={STRINGS.fiveSExtra.chartLabel}>
              <ul className="sr-only">
                {chartData.map((row) => (
                  <li key={row.section}>
                    {STRINGS.fiveSExtra.chartRow(row.section, row.completed, row.pending)}
                  </li>
                ))}
              </ul>
              <ChartContainer config={CHART_CONFIG} className="h-[240px] w-full" aria-hidden="true">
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
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Board directly under flow/summary, as in the reference layout;
          relationship + report cards follow it. Columns size to their
          own content (items-start) and long lists scroll internally,
          so one long section cannot stretch the whole row. */}
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-5">
        {SECTION_META.map((section) => (
          <SectionCard
            key={section.key}
            section={section}
            tasks={state[section.key]}
            roles={plannerState.roles}
            activityOptions={activityOptions}
            sourceLabels={sourceLabels}
            onAdd={(activityId, defaults) => addTask(section.key, activityId, defaults)}
            onAddFreeText={(title, defaults) => addFreeTextTask(section.key, title, defaults)}
            onToggle={(taskId, completed) => toggleTask(section.key, taskId, completed)}
            onUpdate={(taskId, patch) => updateTask(section.key, taskId, patch)}
            onDelete={(taskId) => deleteTask(section.key, taskId)}
            onDragStart={(taskId) => setDragging({ taskId, section: section.key })}
            onDragEnd={() => setDragging(null)}
            isDropTargetEnabled={dragging !== null && dragging.section !== section.key}
            onDropTask={() => handleDrop(section.key)}
            onMove={(taskId, to) => moveTask(section.key, taskId, to)}
          />
        ))}
      </div>

      <ImprovementsPanel state={plannerState} update={updatePlanner} />

      <div className="rounded-2xl border border-border bg-muted/20 p-4">
        <p className="text-sm font-semibold">{STRINGS.fiveS.relationshipTitle}</p>
        <p className="mt-1 text-xs text-muted-foreground">{STRINGS.fiveS.relationship}</p>
        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{STRINGS.fiveS.report.sectionProgressTitle}</span>
            <span>
              {STRINGS.fiveS.report.overallProgress(
                summary.completed,
                summary.total,
                summary.percentage,
              )}
            </span>
          </div>
          <Progress
            value={summary.percentage}
            className="h-2"
            aria-label={STRINGS.fiveSExtra.progressLabel(
              STRINGS.fiveS.report.sectionProgressTitle,
              summary.percentage,
            )}
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.fiveS.report.overdueTitle}</CardTitle>
            <CardDescription>
              {report.overdue.length === 0
                ? STRINGS.fiveS.report.overdueNone
                : STRINGS.fiveS.report.overdueSummary(report.overdue.length)}
              {report.dueTodayCount > 0 &&
                ` · ${STRINGS.fiveS.report.dueTodaySummary(report.dueTodayCount)}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            {report.overdue.slice(0, FIVE_S_REPORT.overdueListLimit).map((entry) => (
              <p key={entry.taskId} className="font-medium text-destructive">
                {STRINGS.fiveS.report.overdueRow(
                  entry.title,
                  STRINGS.fiveS.sections[entry.section],
                  entry.daysOverdue,
                )}
              </p>
            ))}
            {report.overdue.length > FIVE_S_REPORT.overdueListLimit && (
              <p className="text-muted-foreground">
                {STRINGS.fiveS.report.moreOverdue(
                  report.overdue.length - FIVE_S_REPORT.overdueListLimit,
                )}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.fiveS.report.priorityTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {report.priorityDistribution.map((entry) => (
              <div key={entry.priority} className="space-y-1">
                <p>
                  {STRINGS.fiveS.report.priorityRow(
                    STRINGS.fiveS.priorities[entry.priority],
                    entry.open,
                    entry.completed,
                    entry.total,
                  )}
                </p>
                <Progress
                  value={summary.total ? (entry.total / summary.total) * 100 : 0}
                  className="h-1.5"
                  aria-label={STRINGS.fiveSExtra.progressLabel(
                    STRINGS.fiveS.priorities[entry.priority],
                    summary.total ? Math.round((entry.total / summary.total) * 100) : 0,
                  )}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.fiveS.report.trendTitle}</CardTitle>
            <CardDescription>
              {STRINGS.fiveS.report.trendDescription(FIVE_S_REPORT.trendWeeks)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            {report.completionTrend.every((week) => week.completed === 0) ? (
              <p className="text-muted-foreground">{STRINGS.fiveS.report.trendEmpty}</p>
            ) : (
              report.completionTrend.map((week) => (
                <div key={week.weekStart} className="flex items-center gap-2">
                  <span className="w-20 shrink-0 text-muted-foreground">{week.weekStart}</span>
                  <div
                    className="h-2 rounded bg-[--success]"
                    style={{
                      width: `${(week.completed / maxTrend) * 100}%`,
                      minWidth: week.completed ? 4 : 0,
                    }}
                    title={STRINGS.fiveS.report.trendWeek(
                      week.weekStart,
                      week.completed,
                      week.cumulative,
                    )}
                  />
                  <span>{week.completed}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
