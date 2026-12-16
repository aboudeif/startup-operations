import { useState } from "react";
import {
  Activity as ActivityIcon,
  AlertTriangle,
  BarChart3,
  ClipboardList,
  GitBranch,
  HeartPulse,
  History,
  Map,
  SearchCheck,
  TrendingUp,
  UserRoundCog,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ANALYTICS } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import type { FiveSState } from "../five-s-types";
import { formatMoney } from "../helpers";
import {
  ALL_TIME,
  activityHealthReport,
  bottleneckAnalytics,
  executionAnalytics,
  executionTrend,
  historicalComparison,
  improvementAnalytics,
  operationalHealthScore,
  periodEndingToday,
  processEfficiency,
  roadmapAnalytics,
  roleWorkloadReport,
  rootCauseReport,
  taskAnalytics,
  type ReportPeriod,
} from "../intelligence";
import { todayIso } from "../tasks";
import type { AppState } from "../types";

const T = STRINGS.intelligence;

/**
 * Operational intelligence reports (M20): startup overview, activity
 * health, task, execution/cost/handoff, process efficiency, role
 * workload, bottleneck, 5S/improvement, root-cause, roadmap,
 * trend, and historical-comparison reports. Local rules only; every
 * metric states its formula and record count, and unavailable data
 * is shown as unavailable — never invented.
 */
export function IntelligenceReports({
  state,
  fiveSState,
}: {
  state: AppState;
  fiveSState: FiveSState;
}) {
  const today = todayIso();
  const [periodDays, setPeriodDays] = useState<number | null>(null);
  const period: ReportPeriod =
    periodDays === null ? ALL_TIME : periodEndingToday(today, periodDays);
  const currency = state.settings.currency;
  const pct = (value: number | null) => (value === null ? T.unavailable : `${value}%`);
  const signed = (value: number | null, suffix = "") =>
    value === null ? T.unavailable : `${value >= 0 ? "+" : ""}${value}${suffix}`;

  const health = operationalHealthScore(state, fiveSState, today);
  const activities = activityHealthReport(state);
  const tasks = taskAnalytics(state, period, today);
  const executions = executionAnalytics(state, period);
  const efficiency = processEfficiency(state);
  const roles = roleWorkloadReport(state, today).filter(
    (entry) => entry.activities > 0 || entry.openTasks > 0 || entry.executions > 0,
  );
  const bottlenecks = bottleneckAnalytics(state);
  const improvements = improvementAnalytics(state, period, today);
  const rootCauses = rootCauseReport(state);
  const roadmap = roadmapAnalytics(state, today);
  const trend = executionTrend(state, today);
  const historical = historicalComparison(state, period, today);
  const activityName = (id: string) =>
    state.activities.find((activity) => activity.id === id)?.name ?? "";
  const roleName = (id: string) => state.roles.find((role) => role.id === id)?.name ?? "";
  const pva = executions.plannedVsActual;

  return (
    <section aria-label={T.title} className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <BarChart3 aria-hidden="true" className="h-5 w-5 text-primary" />
            {T.title}
          </h3>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{T.description}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {period.start && period.end ? T.periodNote(period.start, period.end) : T.periodAllNote}{" "}
            {T.sourceNote}
          </p>
        </div>
        <div className="space-y-1">
          <label htmlFor="report-period" className="text-xs font-medium">
            {T.periodLabel}
          </label>
          <select
            id="report-period"
            className="min-h-11 rounded-md border border-border bg-background px-2 text-sm cursor-pointer"
            value={periodDays === null ? "all" : String(periodDays)}
            onChange={(event) =>
              setPeriodDays(event.target.value === "all" ? null : Number(event.target.value))
            }
          >
            <option value="all">{T.periodAll}</option>
            {ANALYTICS.periodPresetsDays.map((days) => (
              <option key={days} value={days}>
                {T.periodDays(days)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <ReportCard
          icon={<HeartPulse aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.overviewTitle}
          description={STRINGS.dashboard.healthFormula}
        >
          <p className="text-3xl font-semibold tracking-tight">
            {health.score === null ? T.unavailable : `${health.score}%`}
          </p>
          {health.score !== null && (
            <Progress
              value={health.score}
              className="h-2"
              aria-label={`${STRINGS.dashboard.healthScore}: ${health.score}%`}
            />
          )}
          <ul className="space-y-1 text-xs text-muted-foreground">
            {health.components.map((component) => (
              <li key={component.key}>
                {T.componentRow(
                  T.healthComponents[component.key],
                  pct(component.value),
                  component.weight,
                  component.basedOn,
                )}
              </li>
            ))}
          </ul>
        </ReportCard>

        <ReportCard
          icon={<ClipboardList aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.taskTitle}
          description={T.taskDescription}
        >
          <p className="text-sm">
            {T.taskRow(
              tasks.total,
              tasks.open,
              tasks.overdue,
              tasks.blocked,
              pct(tasks.completionRate),
              tasks.onTimeRate === null
                ? T.unavailable
                : `${tasks.onTimeRate}% (${T.basedOn(tasks.onTimeBasedOn)})`,
              tasks.cycleTimeDays.average === null
                ? T.unavailable
                : `${tasks.cycleTimeDays.average}d avg / ${tasks.cycleTimeDays.median}d median (${T.basedOn(tasks.cycleTimeDays.basedOn)})`,
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {T.taskPeriodRow(tasks.createdInPeriod, tasks.completedInPeriod)}
          </p>
        </ReportCard>

        <ReportCard
          icon={<TrendingUp aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.executionTitle}
          description={T.executionDescription}
        >
          <p className="text-sm">
            {T.executionRow(
              executions.inPeriod,
              pct(executions.successRate),
              executions.cycleTimeMinutes.average === null
                ? T.unavailable
                : `${executions.cycleTimeMinutes.average} min avg / ${executions.cycleTimeMinutes.median} min median (${T.basedOn(executions.cycleTimeMinutes.basedOn)})`,
              formatMoney(executions.totalCost, currency),
              executions.averageCost === null
                ? T.unavailable
                : formatMoney(executions.averageCost, currency),
            )}
          </p>
          <p className="text-sm">
            {pva.pairedExecutions === 0
              ? T.plannedVsActualEmpty
              : T.plannedVsActualRow(
                  pva.pairedExecutions,
                  String(pva.plannedHours),
                  String(pva.actualHours),
                  signed(pva.variancePercent, "%"),
                  formatMoney(pva.plannedCost ?? 0, currency),
                  formatMoney(pva.actualCost ?? 0, currency),
                  signed(pva.costVariancePercent, "%"),
                )}
          </p>
          <p className="text-xs text-muted-foreground">
            {T.handoffRow(
              executions.handoffs.total,
              executions.handoffs.perExecution === null
                ? T.unavailable
                : String(executions.handoffs.perExecution),
              executions.blockersRecorded,
            )}
            {executions.handoffs.byTargetRoleId.length > 0 &&
              ` · ${executions.handoffs.byTargetRoleId
                .map((entry) => `${roleName(entry.roleId)}: ${entry.count}`)
                .join(" · ")}`}
          </p>
          <p className="text-sm">
            {T.efficiencyRow(
              pct(efficiency.averageEfficiency),
              pct(efficiency.frequencyWeightedEfficiency),
              efficiency.frequencyTracked,
              efficiency.activities,
            )}
          </p>
        </ReportCard>

        <ReportCard
          icon={<AlertTriangle aria-hidden="true" className="h-4 w-4 text-destructive" />}
          title={T.bottleneckTitle}
          description={STRINGS.bottleneck.detectedDescription}
        >
          <p className="text-sm">
            {T.bottleneckRow(
              bottlenecks.findings,
              bottlenecks.activitiesAffected,
              bottlenecks.highSeverity,
              STRINGS.reports.healthManual(
                bottlenecks.manualRisk.healthy,
                bottlenecks.manualRisk.atRisk,
                bottlenecks.manualRisk.critical,
              ),
            )}
          </p>
          {bottlenecks.byRule.length > 0 && (
            <p className="flex flex-wrap gap-1.5">
              {bottlenecks.byRule.map((entry) => (
                <Badge key={entry.rule} variant="outline" className="text-[10px]">
                  {STRINGS.bottleneck.ruleLabels[entry.rule]}: {entry.count}
                </Badge>
              ))}
            </p>
          )}
        </ReportCard>
      </div>

      <ReportCard
        icon={<ActivityIcon aria-hidden="true" className="h-4 w-4 text-primary" />}
        title={T.activityTitle}
        description={T.activityDescription}
      >
        {activities.length === 0 ? (
          <p className="text-sm text-muted-foreground">{T.unavailable}</p>
        ) : (
          <ul className="space-y-2">
            {activities.map((entry) => (
              <li key={entry.activityId} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium">{activityName(entry.activityId)}</span>
                  <span className="font-medium">{entry.score}%</span>
                </div>
                <Progress
                  value={entry.score}
                  className="h-1.5"
                  aria-label={`${activityName(entry.activityId)}: ${entry.score}%`}
                />
                <p className="text-[11px] text-muted-foreground">
                  {T.activityRow(
                    entry.score,
                    entry.components.riskStatus,
                    entry.components.efficiency,
                    entry.components.handoffReadiness,
                    entry.components.subtaskCompletion === null
                      ? T.unavailable
                      : `${entry.components.subtaskCompletion}%`,
                    entry.bottleneckFindings,
                    entry.openTasks,
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </ReportCard>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <ReportCard
          icon={<UserRoundCog aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.roleTitle}
          description={T.roleDescription}
        >
          {roles.length === 0 ? (
            <p className="text-sm text-muted-foreground">{STRINGS.reports.roleLoadEmpty}</p>
          ) : (
            <ul className="space-y-2">
              {roles.map((entry) => (
                <li key={entry.roleId} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium">{roleName(entry.roleId)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {T.roleRow(
                      entry.activities,
                      entry.accountable,
                      entry.responsible,
                      entry.openSubtasksOwned,
                      entry.openTasks,
                      entry.overdueTasks,
                      pct(entry.openTaskSharePercent),
                      entry.executions,
                      entry.openImprovementsOwned,
                      entry.holders,
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </ReportCard>

        <ReportCard
          icon={<Wrench aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.improvementTitle}
          description={T.improvementDescription}
        >
          <p className="text-sm">
            {T.improvementRow(
              improvements.total,
              improvements.open,
              improvements.done,
              improvements.overdue,
              pct(improvements.completionRate),
              improvements.daysToComplete.average === null
                ? T.unavailable
                : `${improvements.daysToComplete.average}d (${T.basedOn(improvements.daysToComplete.basedOn)})`,
            )}
          </p>
          <p className="text-sm">
            {improvements.measuredEffect.basedOn === 0
              ? T.measuredEffectEmpty
              : T.measuredEffectRow(
                  improvements.measuredEffect.basedOn,
                  signed(improvements.measuredEffect.averageTimeDeltaHours),
                  signed(improvements.measuredEffect.averageCostDelta),
                  signed(improvements.measuredEffect.averageEfficiencyDelta),
                )}
          </p>
          <p className="text-sm">
            {T.roadmapRow(
              roadmap.initiatives,
              roadmap.milestones,
              pct(roadmap.averageInitiativeProgress),
              roadmap.delayed.length,
              roadmap.blocked.length,
              roadmap.outcomes.total === 0
                ? T.unavailable
                : `${roadmap.outcomes.total} (${pct(roadmap.outcomes.averageProgress)})`,
            )}
          </p>
        </ReportCard>
      </div>

      <ReportCard
        icon={<SearchCheck aria-hidden="true" className="h-4 w-4 text-primary" />}
        title={T.rootCauseTitle}
        description={T.rootCauseDescription}
      >
        {rootCauses.groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">{T.rootCauseEmpty}</p>
        ) : (
          <ul className="space-y-3">
            {rootCauses.groups.map((group) => (
              <li key={group.cause} className="rounded-lg border border-border p-3">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {group.cause}
                  {group.recurring && (
                    <Badge variant="outline" className="text-[10px]">
                      {group.count}×
                    </Badge>
                  )}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {T.rootCauseRow(
                    group.count,
                    group.recurring,
                    group.open,
                    group.done,
                    group.activityNames.join(", "),
                    group.firstSeen,
                    group.lastSeen,
                  )}
                  {group.ownerRoleIds.length > 0 &&
                    ` · ${group.ownerRoleIds.map(roleName).filter(Boolean).join(", ")}`}
                </p>
                <ul className="mt-2 space-y-1 text-xs">
                  {group.problems.map((problem) => (
                    <li key={problem.actionId}>
                      <span className="font-medium">{problem.title}</span>
                      {problem.problem ? ` — ${problem.problem}` : ""} ({problem.status})
                    </li>
                  ))}
                </ul>
                {group.correctiveActions.length > 0 && (
                  <p className="mt-2 text-xs">
                    <span className="font-medium">{T.correctiveLabel}: </span>
                    {group.correctiveActions
                      .map((action) => `${action.proposedAction} (${action.status})`)
                      .join(" · ")}
                  </p>
                )}
                {group.measuredEffect.basedOn > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {T.measuredEffectRow(
                      group.measuredEffect.basedOn,
                      signed(group.measuredEffect.averageTimeDeltaHours),
                      signed(group.measuredEffect.averageCostDelta),
                      signed(group.measuredEffect.averageEfficiencyDelta),
                    )}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {rootCauses.total > 0 && (
          <p className="text-xs text-muted-foreground">
            {T.rootCauseUnrecorded(rootCauses.unrecorded, rootCauses.total)}
          </p>
        )}
      </ReportCard>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <ReportCard
          icon={<GitBranch aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.trendTitle}
          description={T.trendDescription}
        >
          <ul className="space-y-1 text-sm">
            {trend.map((bucket) => (
              <li key={bucket.month}>
                {T.trendRow(
                  bucket.month,
                  bucket.tasksCompleted,
                  bucket.executions,
                  bucket.improvementsCompleted,
                  formatMoney(bucket.executionCost, currency),
                )}
              </li>
            ))}
          </ul>
        </ReportCard>

        <ReportCard
          icon={<History aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.historicalTitle}
          description={T.historicalDescription}
        >
          {historical === null ? (
            <p className="text-sm text-muted-foreground">{T.historicalDescription}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {historical.rows.map((row) => (
                <li key={row.key}>
                  {T.historicalRow(
                    T.historicalLabels[row.key],
                    row.current === null ? T.unavailable : String(row.current),
                    row.previous === null ? T.unavailable : String(row.previous),
                    signed(row.delta),
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Map aria-hidden="true" className="h-3.5 w-3.5" />
            {T.roadmapRow(
              roadmap.initiatives,
              roadmap.milestones,
              pct(roadmap.averageInitiativeProgress),
              roadmap.delayed.length,
              roadmap.blocked.length,
              roadmap.outcomes.total === 0
                ? T.unavailable
                : `${roadmap.outcomes.total} (${pct(roadmap.outcomes.averageProgress)})`,
            )}
          </p>
        </ReportCard>
      </div>
    </section>
  );
}

function ReportCard({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">{children}</CardContent>
    </Card>
  );
}
