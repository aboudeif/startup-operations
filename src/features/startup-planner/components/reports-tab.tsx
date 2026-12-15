import { Fragment, useMemo } from "react";
import {
  Activity as ActivityIcon,
  AlertTriangle,
  BarChart3,
  Boxes,
  CheckCircle2,
  FolderKanban,
  GitBranch,
  UserRoundCog,
  Users2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { BOTTLENECK_THRESHOLDS } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { summarizeFiveS } from "../5sService";
import { WASTE_LABELS } from "../constants";
import type { FiveSState } from "../five-s-types";
import { metricTotalsByPeriod } from "../domain";
import { formatMoney } from "../helpers";
import type { AppState, WasteKey } from "../types";
import { FlowMap } from "./flow-map";
import { EmptyState, KpiCard } from "./shared";

function FiveSCompletionCard({
  fiveSState,
  fiveSUnavailable = false,
}: {
  fiveSState: FiveSState;
  fiveSUnavailable?: boolean;
}) {
  const summary = summarizeFiveS(fiveSState);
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
        {summary.sections.map((section) => (
          <div key={section.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{STRINGS.fiveS.sections[section.key]}</span>
              <span className="text-muted-foreground">
                {section.completed}/{section.total} · {section.percentage}%
              </span>
            </div>
            <Progress value={section.percentage} className="h-1.5" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function ReportsTab({
  state,
  fiveSState,
  fiveSUnavailable = false,
}: {
  state: AppState;
  fiveSState: FiveSState;
  fiveSUnavailable?: boolean;
}) {
  const fiveSSummary = summarizeFiveS(fiveSState);
  const avgTime = useMemo(() => {
    const values = state.activities.map((activity) => activity.metrics.time);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  }, [state.activities]);

  const bottlenecks = state.activities.filter(
    (activity) =>
      activity.warning === "red" ||
      activity.metrics.efficiency < BOTTLENECK_THRESHOLDS.lowEfficiencyPercent ||
      activity.metrics.time > avgTime * BOTTLENECK_THRESHOLDS.highTimeFactor,
  );

  const unownedActivities = state.activities.filter(
    (activity) => !activity.roles.some((assignment) => assignment.responsibility === "accountable"),
  );

  const wasteCount: Record<WasteKey, number> = {
    transport: 0,
    inventory: 0,
    motion: 0,
    waiting: 0,
    overproduction: 0,
    overprocessing: 0,
    defects: 0,
  };
  state.activities.forEach((activity) =>
    activity.wastes.forEach((waste) => (wasteCount[waste] += 1)),
  );

  // Totals never mix measurement periods (M2): group first, then only
  // show a single headline total when every activity shares one period.
  const periodTotals = metricTotalsByPeriod(state.activities);
  const singlePeriod = periodTotals.length === 1 ? periodTotals[0] : null;
  const currency = state.settings.currency;
  const avgEff = state.activities.length
    ? Math.round(
        state.activities.reduce((sum, activity) => sum + activity.metrics.efficiency, 0) /
          state.activities.length,
      )
    : 0;
  const allSubtasks = state.activities.flatMap((activity) => activity.subtasks);
  const completedSubtasks = allSubtasks.filter((subtask) => subtask.status === "done").length;
  const handoffCoverage = state.activities.length
    ? Math.round(
        (state.activities.filter(
          (activity) =>
            activity.roles.some((assignment) => assignment.responsibility === "accountable") &&
            activity.subtasks.length > 0,
        ).length /
          state.activities.length) *
          100,
      )
    : 0;

  if (state.activities.length === 0) {
    if (fiveSSummary.total === 0) {
      return (
        <EmptyState
          icon={<BarChart3 className="h-8 w-8" />}
          title="No data to analyze yet"
          description="Add startup activities in the Planner tab to see bottlenecks, handoff gaps, and role coverage."
        />
      );
    }
    return (
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label={STRINGS.reports.fiveSCompletion}
            value={`${fiveSSummary.percentage}%`}
            icon={<FolderKanban className="h-4 w-4" />}
          />
        </div>
        <FiveSCompletionCard fiveSState={fiveSState} fiveSUnavailable={fiveSUnavailable} />
        <EmptyState
          icon={<BarChart3 className="h-8 w-8" />}
          title="No planner activities yet"
          description="Add startup activities in the Planner tab to see bottlenecks, handoff gaps, and role coverage."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
        <KpiCard
          label="Activities"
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
          label="Bottlenecks"
          value={bottlenecks.length}
          icon={<AlertTriangle className="h-4 w-4" />}
          accent={bottlenecks.length > 0 ? "destructive" : undefined}
        />
        <KpiCard
          label={STRINGS.reports.fiveSCompletion}
          value={`${fiveSSummary.percentage}%`}
          icon={<FolderKanban className="h-4 w-4" />}
        />
      </div>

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

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              Bottlenecks
            </CardTitle>
            <CardDescription>
              Activities that are slow, inefficient, critical, or missing a clear accountable owner.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {bottlenecks.length === 0 && unownedActivities.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[--success]/10 text-[--success]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium">No urgent execution gaps</p>
                <p className="text-xs text-muted-foreground">
                  Your operating map looks healthy and documented.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {[
                  ...new Map(
                    [...bottlenecks, ...unownedActivities].map((activity) => [
                      activity.id,
                      activity,
                    ]),
                  ).values(),
                ].map((activity) => (
                  <div
                    key={activity.id}
                    className="rounded-lg border border-border border-l-4 border-l-destructive p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">{activity.name}</span>
                      <Badge variant="outline" className="text-[10px]">
                        Avg eff: {avgEff}%
                      </Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                      {activity.warning === "red" && <span>Critical status</span>}
                      {activity.metrics.efficiency < BOTTLENECK_THRESHOLDS.lowEfficiencyPercent && (
                        <span>Low efficiency</span>
                      )}
                      {activity.metrics.time > avgTime * BOTTLENECK_THRESHOLDS.highTimeFactor && (
                        <span>High cycle time</span>
                      )}
                      {!activity.roles.some(
                        (assignment) => assignment.responsibility === "accountable",
                      ) && <span>No accountable owner</span>}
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
              {(Object.keys(wasteCount) as WasteKey[]).map((waste) => {
                const max = Math.max(1, ...Object.values(wasteCount));
                const pct = (wasteCount[waste] / max) * 100;
                return (
                  <div key={waste} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{WASTE_LABELS[waste]}</span>
                      <span className="text-muted-foreground">{wasteCount[waste]}</span>
                    </div>
                    <Progress value={pct} className="h-1.5" />
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users2 className="h-4 w-4 text-primary" />
              Handoff Readiness
            </CardTitle>
            <CardDescription>
              How much of the startup can someone else pick up with context.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span>Documented activities</span>
                <span className="font-medium">{handoffCoverage}%</span>
              </div>
              <Progress value={handoffCoverage} />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span>Subtasks completed</span>
                <span className="font-medium">
                  {completedSubtasks}/{allSubtasks.length || 0}
                </span>
              </div>
              <Progress
                value={allSubtasks.length ? (completedSubtasks / allSubtasks.length) * 100 : 0}
              />
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              Activities count as handoff-ready when they have an accountable owner and at least one
              documented subtask.
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              {unownedActivities.length} activities still need a clear accountable owner.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRoundCog className="h-4 w-4 text-primary" />
              Role Load
            </CardTitle>
            <CardDescription>See how startup work is distributed across roles.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {state.roles.map((role) => {
              const assigned = state.activities.filter((activity) =>
                activity.roles.some((assignment) => assignment.roleId === role.id),
              );
              const accountable = assigned.filter((activity) =>
                activity.roles.some(
                  (assignment) =>
                    assignment.roleId === role.id && assignment.responsibility === "accountable",
                ),
              );
              const completion = assigned
                .flatMap((activity) => activity.subtasks)
                .filter((subtask) => subtask.status === "done").length;
              const total = assigned.flatMap((activity) => activity.subtasks).length;
              return (
                <Fragment key={role.id}>
                  {assigned.length > 0 && (
                    <div className="rounded-lg border border-border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium">{role.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {role.summary || "No summary yet."}
                          </p>
                        </div>
                        <Badge variant="secondary" className="border-0 bg-primary/8 text-primary">
                          {assigned.length} activities
                        </Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                        <span>{accountable.length} accountable</span>
                        <span>{total} subtasks</span>
                        <span>{completion} done</span>
                      </div>
                    </div>
                  )}
                </Fragment>
              );
            })}
          </CardContent>
        </Card>

        <FiveSCompletionCard fiveSState={fiveSState} fiveSUnavailable={fiveSUnavailable} />

        <Card className="xl:col-span-2">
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
    </div>
  );
}
