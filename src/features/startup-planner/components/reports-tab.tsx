import { Suspense, lazy, useState } from "react";
import {
  Activity as ActivityIcon,
  AlertTriangle,
  BarChart3,
  Boxes,
  CheckCircle2,
  FolderKanban,
  GitBranch,
  HeartPulse,
  Scale,
  ShieldAlert,
  UserRoundCog,
  Users2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { HANDOFF_WEIGHTS } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { fiveSReport, summarizeFiveS } from "../5sService";
import {
  actualVsExpected,
  handoffSummary,
  operationalHealth,
  roleLoad,
  wasteFrequency,
} from "../analytics";
import { summarizeBottlenecks, type BottleneckFinding } from "../bottleneck";
import { WASTE_LABELS, warningStyles } from "../constants";
import { metricTotalsByPeriod } from "../domain";
import type { FiveSState } from "../five-s-types";
import { formatMoney, round2 } from "../helpers";
import type { Activity, AppState, ImprovementAction } from "../types";
import { ImprovementDialog } from "./improvements-panel";
import { improvementFromBottleneck, improvementFromPerformance } from "../improvements";
import { IntelligenceReports } from "./intelligence-reports";
import { EmptyState, KpiCard } from "./shared";

// Lazy so the map code stays out of the initial bundle; it lives at
// the top of Reports, under the summary indicators (Abdullah's
// 2026-12-16 correction superseding M10 placement item A.9).
const FlowMap = lazy(() => import("./flow-map").then((module) => ({ default: module.FlowMap })));

function FiveSCompletionCard({
  fiveSState,
  fiveSUnavailable = false,
}: {
  fiveSState: FiveSState;
  fiveSUnavailable?: boolean;
}) {
  const summary = summarizeFiveS(fiveSState);
  const report = fiveSReport(fiveSState);
  const trendTotal = report.completionTrend.reduce((sum, week) => sum + week.completed, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FolderKanban className="h-4 w-4 text-primary" />
          {STRINGS.reports.fiveSCardTitle}
        </CardTitle>
        <CardDescription>
          {STRINGS.reports.fiveSCardDescription}{" "}
          {STRINGS.reports.fiveSOf(summary.completed, summary.total)} ({summary.percentage}%).
        </CardDescription>
        {fiveSUnavailable && (
          <p className="text-xs text-destructive">{STRINGS.reports.fiveSUnavailable}</p>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1 text-xs">
          <p className={report.overdue.length > 0 ? "font-medium text-destructive" : undefined}>
            {STRINGS.fiveS.report.overdueTitle}:{" "}
            {report.overdue.length === 0
              ? STRINGS.fiveS.report.overdueNone
              : STRINGS.fiveS.report.overdueSummary(report.overdue.length)}
            {report.dueTodayCount > 0 &&
              ` · ${STRINGS.fiveS.report.dueTodaySummary(report.dueTodayCount)}`}
          </p>
          <p>
            {STRINGS.fiveS.report.priorityTitle}:{" "}
            {report.priorityDistribution
              .map((entry) =>
                STRINGS.fiveS.report.priorityRow(
                  STRINGS.fiveS.priorities[entry.priority],
                  entry.open,
                  entry.completed,
                  entry.total,
                ),
              )
              .join(" · ")}
          </p>
          <p>
            {STRINGS.fiveS.report.trendTitle}:{" "}
            {trendTotal === 0
              ? STRINGS.fiveS.report.trendEmpty
              : report.completionTrend
                  .map((week) => `${week.weekStart}: ${week.completed}`)
                  .join(" · ")}
          </p>
        </div>
        {summary.sections.map((section) => (
          <div key={section.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{STRINGS.fiveS.sections[section.key]}</span>
              <span className="text-muted-foreground">
                {section.completed}/{section.total} · {section.percentage}%
              </span>
            </div>
            <Progress
              value={section.percentage}
              className="h-1.5"
              aria-label={STRINGS.reportsExtra.progressLabel(
                STRINGS.fiveS.sections[section.key],
                section.percentage,
              )}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function findingReason(finding: BottleneckFinding, highTimeFactor: number): string {
  switch (finding.rule) {
    case "critical-status":
      return STRINGS.bottleneck.reasons["critical-status"];
    case "low-efficiency":
      return STRINGS.bottleneck.reasons["low-efficiency"](
        finding.metricValue ?? 0,
        finding.threshold ?? 0,
      );
    case "missing-accountable":
      return STRINGS.bottleneck.reasons["missing-accountable"];
    case "high-execution-time": {
      const baseline =
        finding.baseline === "user-absolute"
          ? STRINGS.bottleneck.baselines["user-absolute"]
          : finding.baseline === "lane-median"
            ? STRINGS.bottleneck.baselines["lane-median"](
                finding.baselineValue ?? 0,
                highTimeFactor,
              )
            : STRINGS.bottleneck.baselines.expected(finding.baselineValue ?? 0, highTimeFactor);
      return STRINGS.bottleneck.reasons["high-execution-time"](
        finding.metricValue ?? 0,
        round2(finding.threshold ?? 0),
        baseline,
      );
    }
  }
}

function FindingCard({
  finding,
  activity,
  highTimeFactor,
  onCreateImprovement,
}: {
  finding: BottleneckFinding;
  activity: Activity;
  highTimeFactor: number;
  onCreateImprovement: (finding: BottleneckFinding, activity: Activity) => void;
}) {
  return (
    <div className="rounded-lg border border-border border-l-4 border-l-destructive p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{activity.name}</span>
        <span className="flex gap-1.5">
          <Badge variant="outline" className="text-[10px]">
            {STRINGS.bottleneck.severity[finding.severity]}
          </Badge>
          {/* This activity's own efficiency — never an average (B-12). */}
          <Badge variant="outline" className="text-[10px]">
            {STRINGS.bottleneck.efficiencyBadge(activity.metrics.efficiency)}
          </Badge>
        </span>
      </div>
      <p className="mt-1.5 text-xs">{findingReason(finding, highTimeFactor)}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {STRINGS.bottleneck.investigations[finding.rule]}
      </p>
      <Button
        size="sm"
        variant="outline"
        className="mt-2 min-h-10 cursor-pointer"
        onClick={() => onCreateImprovement(finding, activity)}
      >
        {STRINGS.improvements.createFromBottleneck}
      </Button>
    </div>
  );
}

export function ReportsTab({
  state,
  fiveSState,
  fiveSUnavailable = false,
  onGoToPlanner,
  onEdit,
  update,
}: {
  state: AppState;
  update: (patch: Partial<AppState>, successMessage?: string) => boolean;
  fiveSState: FiveSState;
  fiveSUnavailable?: boolean;
  onGoToPlanner?: () => void;
  onEdit: (a: Activity) => void;
}) {
  const fiveSSummary = summarizeFiveS(fiveSState);
  const currency = state.settings.currency;
  const bottlenecks = summarizeBottlenecks(state);
  const health = operationalHealth(state);
  const handoff = handoffSummary(state);
  const comparisons = actualVsExpected(state);
  const wastes = wasteFrequency(state);
  const load = roleLoad(state);
  const periodTotals = metricTotalsByPeriod(state.activities);
  const singlePeriod = periodTotals.length === 1 ? periodTotals[0] : null;
  const activityById = new Map(state.activities.map((activity) => [activity.id, activity]));
  const manualRiskActivities = state.activities.filter((activity) => activity.warning !== "green");
  const [improvementDraft, setImprovementDraft] = useState<ImprovementAction | null>(null);

  const hasIntelligenceData =
    state.tasks.length > 0 ||
    state.executions.length > 0 ||
    state.improvements.length > 0 ||
    state.roadmapInitiatives.length > 0;
  if (state.activities.length === 0) {
    if (fiveSSummary.total === 0 && !hasIntelligenceData) {
      return (
        <EmptyState
          icon={<BarChart3 className="h-8 w-8" />}
          title={STRINGS.reportsExtra.noDataTitle}
          description={STRINGS.reportsExtra.emptyDescription}
          action={
            onGoToPlanner ? (
              <Button onClick={onGoToPlanner} className="min-h-11 cursor-pointer">
                {STRINGS.reportsExtra.goToPlanner}
              </Button>
            ) : undefined
          }
        />
      );
    }
    return (
      <div className="space-y-4 sm:space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label={STRINGS.reports.fiveSCompletion}
            value={`${fiveSSummary.percentage}%`}
            icon={<FolderKanban className="h-4 w-4" />}
          />
        </div>
        <FiveSCompletionCard fiveSState={fiveSState} fiveSUnavailable={fiveSUnavailable} />
        <IntelligenceReports state={state} fiveSState={fiveSState} />
        <EmptyState
          icon={<BarChart3 className="h-8 w-8" />}
          title={STRINGS.reportsExtra.noActivitiesTitle}
          description={STRINGS.reportsExtra.emptyDescription}
          action={
            onGoToPlanner ? (
              <Button onClick={onGoToPlanner} className="min-h-11 cursor-pointer">
                {STRINGS.reportsExtra.goToPlanner}
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <h2 className="sr-only">{STRINGS.nav.reports}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label={STRINGS.reportsExtra.activities}
          value={state.activities.length}
          icon={<Boxes className="h-4 w-4" />}
        />
        <KpiCard
          label={
            singlePeriod
              ? STRINGS.reports.timePerRunLabel(STRINGS.metrics.periodShort[singlePeriod.period])
              : STRINGS.reports.totalTimeLabel
          }
          value={singlePeriod ? `${singlePeriod.timePerRun}h` : STRINGS.reports.mixedPeriods}
          icon={<ActivityIcon className="h-4 w-4" />}
        />
        <KpiCard
          label={
            singlePeriod
              ? STRINGS.reports.costPerRunLabel(STRINGS.metrics.periodShort[singlePeriod.period])
              : STRINGS.reports.totalCostLabel
          }
          value={
            singlePeriod
              ? formatMoney(singlePeriod.costPerRun, currency)
              : STRINGS.reports.mixedPeriods
          }
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <KpiCard
          label={STRINGS.reports.bottlenecksKpi}
          value={bottlenecks.detectedActivityIds.length}
          icon={<AlertTriangle className="h-4 w-4" />}
          accent={bottlenecks.detectedActivityIds.length > 0 ? "destructive" : undefined}
        />
        <KpiCard
          label={STRINGS.reports.handoffKpi}
          value={handoff.averageScore === null ? "—" : `${handoff.averageScore}%`}
          icon={<Users2 className="h-4 w-4" />}
        />
        <KpiCard
          label={STRINGS.reports.fiveSCompletion}
          value={`${fiveSSummary.percentage}%`}
          icon={<FolderKanban className="h-4 w-4" />}
        />
      </div>

      {/* Flow Map at the top of Reports, directly under the summary
          indicators — its original page (Abdullah's correction). */}
      <section className="rounded-3xl border border-border/80 bg-card p-4 shadow-[var(--shadow-soft)] sm:p-6">
        <div className="mb-4">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <GitBranch aria-hidden="true" className="h-4 w-4 text-primary" />
            {STRINGS.flow.title}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{STRINGS.flow.description}</p>
        </div>
        <Suspense
          fallback={
            <div
              role="status"
              className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-8 text-sm text-muted-foreground"
            >
              {STRINGS.common.loading(STRINGS.flow.title)}
            </div>
          }
        >
          <FlowMap state={state} onOpenActivity={onEdit} />
        </Suspense>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HeartPulse className="h-4 w-4 text-primary" />
            {STRINGS.reports.healthTitle}
          </CardTitle>
          <CardDescription>{STRINGS.reports.healthDescription}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
          <p>
            {STRINGS.reports.healthManual(
              health.manualRisk.healthy,
              health.manualRisk.atRisk,
              health.manualRisk.critical,
            )}
          </p>
          <p>
            {STRINGS.reports.healthDetected(
              health.detectedBottleneckActivities,
              health.highSeverityFindings,
            )}
          </p>
          <p>{STRINGS.reports.healthMissingAccountable(health.missingAccountable)}</p>
          {health.averageHandoffScore !== null && (
            <p>{STRINGS.reports.healthHandoff(health.averageHandoffScore)}</p>
          )}
          {health.topWaste && (
            <p>
              {STRINGS.reports.healthTopWaste(
                WASTE_LABELS[health.topWaste.waste],
                health.topWaste.count,
                health.topWaste.percentOfActivities,
              )}
            </p>
          )}
          {health.mostLoadedRoleId && (
            <p>
              {STRINGS.reports.healthMostLoaded(
                state.roles.find((role) => role.id === health.mostLoadedRoleId)?.name ?? "",
                load[0]?.activities ?? 0,
              )}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              {STRINGS.bottleneck.detectedTitle}
            </CardTitle>
            <CardDescription>{STRINGS.bottleneck.detectedDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {bottlenecks.detected.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[--success]/10 text-[--success]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium">{STRINGS.bottleneck.noneDetected}</p>
              </div>
            ) : (
              bottlenecks.detected.map((finding) => {
                const activity = activityById.get(finding.activityId);
                return activity ? (
                  <FindingCard
                    key={`${finding.activityId}-${finding.rule}-${finding.baseline ?? ""}`}
                    finding={finding}
                    activity={activity}
                    highTimeFactor={state.settings.bottleneck.highTimeFactor}
                    onCreateImprovement={(item, source) =>
                      setImprovementDraft(
                        improvementFromBottleneck(
                          source,
                          {
                            title: STRINGS.improvements.defaultTitles.bottleneck(source.name),
                            problem: findingReason(item, state.settings.bottleneck.highTimeFactor),
                          },
                          new Date().toISOString(),
                        ),
                      )
                    }
                  />
                ) : null;
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-primary" />
              {STRINGS.reports.riskSummaryTitle} — {STRINGS.bottleneck.manualTitle}
            </CardTitle>
            <CardDescription>{STRINGS.bottleneck.manualDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm">
              {STRINGS.reports.healthManual(
                health.manualRisk.healthy,
                health.manualRisk.atRisk,
                health.manualRisk.critical,
              )}
            </p>
            {manualRiskActivities.length === 0 ? (
              <p className="text-sm text-muted-foreground">{STRINGS.bottleneck.noneManual}</p>
            ) : (
              manualRiskActivities.map((activity) => (
                <div
                  key={activity.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <span className="text-sm font-medium">{activity.name}</span>
                  <span className="flex gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {warningStyles[activity.warning].label}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {STRINGS.bottleneck.efficiencyBadge(activity.metrics.efficiency)}
                    </Badge>
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="h-4 w-4 text-primary" />
              {STRINGS.reports.actualVsExpectedTitle}
            </CardTitle>
            <CardDescription>{STRINGS.reports.actualVsExpectedDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {comparisons.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {STRINGS.reports.actualVsExpectedEmpty}
              </p>
            ) : (
              comparisons.map((row) => (
                <div
                  key={row.activityId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <span className="text-sm font-medium">
                    {activityById.get(row.activityId)?.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {STRINGS.reports.actualVsExpectedRow(
                      row.actualTime,
                      row.expectedTime,
                      round2(row.varianceHours),
                      row.variancePercent,
                    )}
                  </span>
                  {row.varianceHours > 0 && activityById.get(row.activityId) && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-10 cursor-pointer"
                      onClick={() => {
                        const source = activityById.get(row.activityId)!;
                        setImprovementDraft(
                          improvementFromPerformance(
                            source,
                            {
                              title: STRINGS.improvements.defaultTitles.performance(source.name),
                              problem: STRINGS.improvements.performanceProblem(
                                row.actualTime,
                                row.expectedTime,
                              ),
                            },
                            new Date().toISOString(),
                          ),
                        );
                      }}
                    >
                      {STRINGS.improvements.createFromPerformance}
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-primary" />
              {STRINGS.reports.metricTotalsTitle}
            </CardTitle>
            <CardDescription>{STRINGS.reports.metricTotalsDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {periodTotals.map((totals) => (
              <div key={totals.period} className="rounded-lg border border-border p-3 text-sm">
                <p>
                  {STRINGS.reports.metricTotalsRow(
                    STRINGS.metrics.periods[totals.period],
                    totals.activities,
                    totals.timePerRun,
                    formatMoney(totals.costPerRun, currency),
                  )}
                </p>
                {totals.periodTimeLoad !== null && totals.periodCostLoad !== null && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {STRINGS.reports.metricPeriodLoad(
                      totals.periodTimeLoad,
                      formatMoney(totals.periodCostLoad, currency),
                      totals.frequencyTracked,
                      totals.activities,
                    )}
                  </p>
                )}
              </div>
            ))}
            {!singlePeriod && (
              <p className="text-xs text-muted-foreground">{STRINGS.reports.mixedPeriodsHelp}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users2 className="h-4 w-4 text-primary" />
              {STRINGS.handoff.title}
            </CardTitle>
            <CardDescription>
              {STRINGS.handoff.description}{" "}
              {handoff.averageScore !== null && STRINGS.handoff.average(handoff.averageScore)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              {STRINGS.handoff.formula}
            </p>
            {handoff.scores.map((entry) => {
              const missing = (
                Object.keys(HANDOFF_WEIGHTS) as (keyof typeof HANDOFF_WEIGHTS)[]
              ).filter((criterion) => entry.earned[criterion] < HANDOFF_WEIGHTS[criterion]);
              return (
                <div key={entry.activityId} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{activityById.get(entry.activityId)?.name}</span>
                    <span className="font-medium">{entry.score}%</span>
                  </div>
                  <Progress
                    value={entry.score}
                    className="h-1.5"
                    aria-label={STRINGS.reportsExtra.progressLabel(
                      activityById.get(entry.activityId)?.name ?? STRINGS.handoff.title,
                      entry.score,
                    )}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {missing.length === 0
                      ? STRINGS.handoff.complete
                      : STRINGS.handoff.missing(
                          missing
                            .map((criterion) => STRINGS.handoff.criteria[criterion])
                            .join(", "),
                        )}
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <div className="space-y-4 sm:space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserRoundCog className="h-4 w-4 text-primary" />
                {STRINGS.reports.roleLoadTitle}
              </CardTitle>
              <CardDescription>{STRINGS.reports.roleLoadDescription}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {load.every((entry) => entry.activities === 0) ? (
                <p className="text-sm text-muted-foreground">{STRINGS.reports.roleLoadEmpty}</p>
              ) : (
                load
                  .filter((entry) => entry.activities > 0 || entry.subtasksOwned > 0)
                  .map((entry) => (
                    <div key={entry.roleId} className="rounded-lg border border-border p-3">
                      <p className="text-sm font-medium">
                        {state.roles.find((role) => role.id === entry.roleId)?.name}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {STRINGS.reports.roleLoadRow(
                          entry.activities,
                          entry.accountable,
                          entry.responsible,
                          entry.openSubtasksOwned,
                        )}
                      </p>
                    </div>
                  ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <X className="h-4 w-4" />
                {STRINGS.reports.wasteTitle}
              </CardTitle>
              <CardDescription>{STRINGS.reports.wasteDescription}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {wastes.map((entry) => (
                <div key={entry.waste} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{WASTE_LABELS[entry.waste]}</span>
                    <span className="text-muted-foreground">
                      {STRINGS.reports.wasteRow(entry.count, entry.percentOfActivities)}
                    </span>
                  </div>
                  <Progress
                    value={entry.percentOfActivities}
                    className="h-1.5"
                    aria-label={STRINGS.reportsExtra.progressLabel(
                      WASTE_LABELS[entry.waste],
                      entry.percentOfActivities,
                    )}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <FiveSCompletionCard fiveSState={fiveSState} fiveSUnavailable={fiveSUnavailable} />
        </div>
      </div>
      <IntelligenceReports state={state} fiveSState={fiveSState} />
      <ImprovementDialog
        state={state}
        draft={improvementDraft}
        isNew
        onClose={() => setImprovementDraft(null)}
        onSave={(action) => {
          update({ improvements: [...state.improvements, action] }, STRINGS.improvements.created);
          setImprovementDraft(null);
        }}
      />
    </div>
  );
}
